// static/js/views/bank_sync.js — Synchronisation Bancaire Universelle (Woob)
// Conforme aux règles OmniBank : 100% Modales In-App, Toasts, Délai Anti-Spam, Session RAM Sécurisée, Relevé Auto en Arrière-Plan & IA Conditionnelle

import {controllerMethods} from '../controllerMethods';
import {ensureBankModals} from './bankModals';
import {bankActions, mountBankSync} from '../main';
import type {ConnectionsProps} from './BankSyncScreen';

type Identifier = string | number;
type BankReference = Identifier | {id: Identifier; backend?: string};
interface Match {csv_id: Identifier; db_id: Identifier}
interface BankModules {
    _ghostCategoryCache: Record<string, unknown>; _ghostCategorizing: boolean;
    connectionProps(): ConnectionsProps; renderVaultStatusBar(): void; renderConnectionsList(): void;
    loadConnections(): Promise<void>; loadBackends(): Promise<void>; loadLocalAccounts(): Promise<void>;
    loadVaultStatus(): Promise<void>; loadAutoSyncSettings(): Promise<void>; loadPendingSync(force?: boolean): Promise<void>;
    triggerBackgroundSyncNow(): void;
}
function readMatches(key: string): Match[] {
    try {
        const raw: unknown = JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key) || '[]');
        return Array.isArray(raw) ? raw.filter(row => row && 'csv_id' in Object(row) && 'db_id' in Object(row)) : [];
    } catch { return []; }
}
function saveMatches(key: string, list: Match[]) {
    localStorage.setItem(key, JSON.stringify(list));
    try { sessionStorage.removeItem(key); } catch {}
}
export const bankSync = controllerMethods<BankModules>()({
    screen: null as ReturnType<typeof mountBankSync> | null,
    connections: [],
    _connectionsLoaded: false,
    _connectionsPromise: null,
    backends: [],
    localAccounts: [],
    selectedBackend: null,
    activeSessionId: null,
    eventSource: null,

    // Délai anti-spam recommandé entre deux requêtes vers la même banque (5 minutes)
    COOLDOWN_MS: 5 * 60 * 1000,

    // État de la prévisualisation / revue des opérations
    previewData: null,
    currentAccountIndex: 0,
    currentFilter: 'all',
    activeConnId: null as number | null,

    // Correspondances en attente pour pointage rapide depuis Dashboard & Historique
    pendingMatches: {},
    pendingDiscrepancies: {},
    totalDiscrepancies: 0,
    ghostTransactions: [],
    _ghostCategorized: false,
    vaultStatus: { is_unlocked: false, remaining_days: 0, remaining_seconds: 0 },
    autoSyncSettings: { enabled: false, interval_hours: 24 },

    // Handlers de promesse pour les dialogues modaux personnalisés
    _pwResolve: null,
    _pwReject: null,
    _confirmResolve: null,

    isAIEnabled() {
        return Boolean(window.app && window.app.config && (window.app.config.enable_ai === 'true' || window.app.config.enable_ai === true));
    },

    getActiveProfileId() {
        if (window.ProfileStorage && typeof window.ProfileStorage.getActiveProfileId === 'function') {
            return window.ProfileStorage.getActiveProfileId();
        }
        if (window.app && window.app.activeProfileId) {
            return window.app.activeProfileId;
        }
        return 'default';
    },

    _getPreviewCacheKey(connId: Identifier) {
        const pid = this.getActiveProfileId();
        return `omnibank_${pid}_sync_preview_${connId}`;
    },

    _getRejectedMatchesKey(connId: Identifier) {
        const pid = this.getActiveProfileId();
        return `omnibank_${pid}_sync_rejected_${connId}`;
    },

    _getForcedMatchesKey(connId: Identifier) {
        const pid = this.getActiveProfileId();
        return `omnibank_${pid}_sync_forced_${connId}`;
    },

    // ── GESTION DU CACHE DU DERNIER APERÇU ──────────────────────────
    saveCachedPreview(connId: Identifier, previewData: unknown) {
        try {
            const pid = this.getActiveProfileId();
            const entry = {
                profileId: pid,
                timestamp: Date.now(),
                data: previewData
            };
            const key = this._getPreviewCacheKey(connId);
            localStorage.setItem(key, JSON.stringify(entry));
            try { sessionStorage.removeItem(key); } catch (_) {}
        } catch (e) {
            console.warn('[BankSync] Impossible de cacher l\'aperçu:', e);
        }
    },

    getCachedPreview(connId: Identifier) {
        try {
            const pid = this.getActiveProfileId();
            const key = this._getPreviewCacheKey(connId);
            let raw = localStorage.getItem(key);
            if (!raw) {
                raw = sessionStorage.getItem(key);
            }
            if (!raw) return null;
            const entry = JSON.parse(raw);
            if (entry && entry.profileId && entry.profileId !== pid) {
                localStorage.removeItem(key);
                try { sessionStorage.removeItem(key); } catch (_) {}
                return null;
            }
            return entry;
        } catch (e) {
            return null;
        }
    },

    // ── GESTION DES DÉROGATIONS DE RAPPROCHEMENT (REJECTED & FORCED MATCHES) ──
    getRejectedMatches(connId: Identifier) {
        return readMatches(this._getRejectedMatchesKey(connId));
    },

    addRejectedMatch(connId: Identifier, csvId: Identifier, dbId: Identifier) {
        if (!connId || !csvId || !dbId) return;
        const list = this.getRejectedMatches(connId);
        if (!list.some(r => r.csv_id === csvId && r.db_id === dbId)) {
            list.push({ csv_id: csvId, db_id: dbId });
        }
        const key = this._getRejectedMatchesKey(connId);
        saveMatches(key, list);
    },

    getForceMatches(connId: Identifier) {
        return readMatches(this._getForcedMatchesKey(connId));
    },

    addForceMatch(connId: Identifier, csvId: Identifier, dbId: Identifier) {
        if (!connId || !csvId || !dbId) return;
        let list = this.getForceMatches(connId);
        list = list.filter(f => f.csv_id !== csvId);
        list.push({ csv_id: csvId, db_id: dbId });
        const key = this._getForcedMatchesKey(connId);
        saveMatches(key, list);
    },

    removeForceMatch(connId: Identifier, csvId: Identifier) {
        if (!connId || !csvId) return;
        let list = this.getForceMatches(connId);
        list = list.filter(f => f.csv_id !== csvId);
        const key = this._getForcedMatchesKey(connId);
        saveMatches(key, list);
    },

    clearMatchOverrides(connId: Identifier) {
        if (!connId) return;
        const rejKey = this._getRejectedMatchesKey(connId);
        const forceKey = this._getForcedMatchesKey(connId);
        [rejKey, forceKey, `omnibank_sync_rejected_${connId}`, `omnibank_sync_forced_${connId}`].forEach(k => {
            localStorage.removeItem(k);
            try { sessionStorage.removeItem(k); } catch (_) {}
        });
    },

    clearCachedPreview(connId: Identifier) {
        if (!connId) return;
        const prevKey = this._getPreviewCacheKey(connId);
        [prevKey, `omnibank_sync_preview_${connId}`].forEach(k => {
            localStorage.removeItem(k);
            try { sessionStorage.removeItem(k); } catch (_) {}
        });
    },

    async clearAllCaches() {
        // 1. Vider tous les caches localStorage et sessionStorage (previews + overrides) pour ce profil et legacy
        const pid = this.getActiveProfileId();
        const shouldRemoveKey = (k: string) => {
            if (!k) return false;
            return k.startsWith(`omnibank_${pid}_sync_`) ||
                k.startsWith('omnibank_sync_preview_') ||
                k.startsWith('omnibank_sync_rejected_') ||
                k.startsWith('omnibank_sync_forced_');
        };

        for (const storage of [localStorage, sessionStorage]) {
            for (let i = storage.length - 1; i >= 0; i--) {
                const key = storage.key(i);
                if (key && shouldRemoveKey(key)) storage.removeItem(key);
            }
        }

        // 2. Purger le sas d'attente côté serveur
        try {
            await API.post('/api/bank-sync/purge-pending');
        } catch (e) {
            console.warn('[BankSync] Erreur purge sas backend:', e);
        }

        // 3. Rafraîchir l'UI
        this._ghostCategoryCache = {};
        this._ghostCategorizing = false;
        this.showToast(window.i18n ? window.i18n.t('bank_sync_cache_purged') || 'Sas de synchronisation vidé.' : 'Sas de synchronisation vidé.', 'success');
        await this.loadPendingSync();
        if (window.OverviewView && window.OverviewView.init) window.OverviewView.init();
    },

    // ── CACHE DES COMPTES DISTANTS À ASSOCIER (MAPPING INSTANTANÉ) ────
    _getRemoteAccountsCacheKey(conn: BankReference) {
        if (!conn) return null;
        const connId = typeof conn === 'object' ? conn.id : conn;
        const backend = typeof conn === 'object' ? (conn.backend || 'unknown') : 'generic';
        const profileId = this.getActiveProfileId();
        return `omnibank_remote_accounts_${profileId}_${backend}_${connId}`;
    },

    saveCachedRemoteAccounts(conn: BankReference, accounts: unknown[]) {
        try {
            const key = this._getRemoteAccountsCacheKey(conn);
            if (!key) return;
            const backend = typeof conn === 'object' ? conn.backend : null;
            const entry = {
                timestamp: Date.now(),
                backend: backend,
                accounts: accounts
            };
            localStorage.setItem(key, JSON.stringify(entry));
        } catch (e) {
            console.warn('[BankSync] Impossible de cacher les comptes distants:', e);
        }
    },

    getCachedRemoteAccounts(conn: BankReference) {
        try {
            const key = this._getRemoteAccountsCacheKey(conn);
            if (!key) return null;
            const raw = localStorage.getItem(key);
            if (!raw) return null;
            const entry = JSON.parse(raw);
            if (typeof conn === 'object' && conn.backend && entry.backend && entry.backend !== conn.backend) {
                // Incohérence de backend détectée : purge immédiate du cache corrompu
                localStorage.removeItem(key);
                return null;
            }
            return entry.accounts || null;
        } catch (e) {
            return null;
        }
    },

    clearCachedRemoteAccounts(conn: BankReference) {
        try {
            const key = this._getRemoteAccountsCacheKey(conn);
            if (key) localStorage.removeItem(key);
            const connId = typeof conn === 'object' ? conn.id : conn;
            if (connId) {
                const pid = this.getActiveProfileId();
                localStorage.removeItem(`omnibank_remote_accounts_${pid}_${connId}`);
                localStorage.removeItem(this._getPreviewCacheKey(connId));
                localStorage.removeItem(`omnibank_sync_preview_${connId}`);
                try { sessionStorage.removeItem(this._getPreviewCacheKey(connId)); } catch (_) {}
                try { sessionStorage.removeItem(`omnibank_sync_preview_${connId}`); } catch (_) {}
            }
        } catch (_) {}
    },

    mount(main: HTMLElement) {
        this.ensureModalsExist();
        this.screen = mountBankSync(main, this.connectionProps(), () => this.triggerBackgroundSyncNow());
        this.init();
        return {
            refresh: () => this.loadConnections(),
            unmount: () => { this.screen?.unmount(); this.screen = null; },
        };
    },

    async init() {
        // SWR : Rendu instantané si des connexions bancaires sont déjà en mémoire (0 ms)
        if (this.connections && this.connections.length > 0) {
            if (typeof this.renderVaultStatusBar === 'function') this.renderVaultStatusBar();
            if (typeof this.renderConnectionsList === 'function') this.renderConnectionsList();
        }

        await Promise.all([
            this.loadConnections(),
            this.loadBackends(),
            this.loadLocalAccounts(),
            this.loadVaultStatus(),
            this.loadAutoSyncSettings(),
            this.loadPendingSync(true)
        ]);
    },

    // ── TOAST NOTIFICATIONS (Custom in-app) ──────────────────────────
    showToast(message: string, type = 'info') {
        if (typeof window.showToast === 'function') {
            window.showToast(message, type);
            return;
        }
        let container = document.getElementById('bankSyncToastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'bankSyncToastContainer';
            container.style.cssText = 'position: fixed; bottom: 24px; right: 24px; z-index: 9999; display: flex; flex-direction: column; gap: 10px; pointer-events: none;';
            document.body.appendChild(container);
        }
        const toast = document.createElement('div');
        toast.style.pointerEvents = 'auto';

        const bg = type === 'success' ? '#10b981' : (type === 'error' ? '#ef4444' : '#6366f1');
        const icon = type === 'success' ? '✔' : (type === 'error' ? '⚠️' : 'ℹ️');

        toast.style.cssText = `
            background: var(--bg-card);
            border-left: 4px solid ${bg};
            border-top: 1px solid var(--border-color);
            border-right: 1px solid var(--border-color);
            border-bottom: 1px solid var(--border-color);
            color: var(--text-main);
            padding: 12px 18px;
            border-radius: 10px;
            box-shadow: 0 10px 25px rgba(0,0,0,0.3);
            font-size: 13px;
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 260px;
            max-width: 400px;
            animation: slideIn 0.3s ease;
        `;
        toast.innerHTML = `<span style="font-weight:700; color:${bg};">${icon}</span> <span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.4s ease';
            setTimeout(() => toast.remove(), 400);
        }, 3500);
    },

    ensureModalsExist() {
        ensureBankModals(bankActions, this.isAIEnabled());
    },
});
