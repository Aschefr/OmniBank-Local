import {renderVault} from './VaultControls';
import {publishSchedule} from './AutoSyncSchedule';
// static/js/views/bank_sync_vault.js — Gestion du coffre-fort & relevé automatique
// Enrichit window.BankSyncView via Object.assign()

import {controllerMethods} from '../controllerMethods';
import {helloDisable} from './windowsHello';
export interface VaultState {is_unlocked: boolean; remaining_days: number; remaining_seconds: number; server_unlocked?: boolean; vault_token?: string;
    /** Téléphone de l'accès Wi-Fi (HTTP) : mot de passe maître et identifiants se saisissent sur le PC. */
    secrets_on_pc_only?: boolean;
    /** Téléphone en HTTP sur un serveur (Docker…) : avertissement à confirmer avant la saisie. */
    secrets_over_http?: boolean}
interface SyncSettings {enabled:boolean; interval_hours:number}
interface BankHost {
    vaultStatus: VaultState; autoSyncSettings: SyncSettings; connections: unknown[];
    showToast(message:string, type:string): void; loadPendingSync():Promise<void>; loadConnections():Promise<void>;
    promptMasterPassword(title:null, message:null, force:boolean):Promise<string | null>;
    confirmAction(title:string, message:string):Promise<boolean>;
}
export function errorMessage(error:unknown) {
    if (error && typeof error === 'object' && 'detail' in error && error.detail) return String(error.detail);
    return error instanceof Error ? error.message : String(error);
}
export const bankVault = controllerMethods<BankHost>()({
    _vaultCountdownInterval: null as number | null,
    _vaultUnlockToastShown: false,

    // ── GESTION DU TOKEN DE SESSION COFFRE (RAM TTL BACKEND) ────────
    getVaultToken() {
        if (window.ProfileStorage) {
            return window.ProfileStorage.get('vault_token') || null;
        }
        return null;
    },

    setVaultToken(token: string | null) {
        if (window.ProfileStorage) {
            if (token) {
                window.ProfileStorage.set('vault_token', token);
            } else {
                window.ProfileStorage.remove('vault_token');
            }
        }
        // Purger également toute clé globale résiduelle
        try { localStorage.removeItem('omnibank_vault_token'); } catch (_) {}
    },

    clearVaultToken() {
        this.setVaultToken(null);
    },

    // ── GESTION DU COFFRE & DÉVERROUILLAGE SÉCURISÉ ──────────────────
    formatVaultRemaining(sec: number) {
        if (!sec || sec <= 0) return '0s';
        const d = Math.floor(sec / 86400);
        const h = Math.floor((sec % 86400) / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        const dUnit = (window.i18n && window.i18n.lang === 'en') ? 'd' : 'j';
        if (d > 0) return `${d}${dUnit} ${h}h`;
        if (h > 0) return `${h}h ${m}m`;
        if (m > 0) return `${m}m ${s}s`;
        return `${s}s`;
    },

    startVaultCountdown() {
        this.stopVaultCountdown();
        if (!this.vaultStatus?.is_unlocked || !this.vaultStatus?.remaining_seconds) return;

        this._vaultCountdownInterval = window.setInterval(() => {
            if (!this.vaultStatus || !this.vaultStatus.is_unlocked) {
                this.stopVaultCountdown();
                return;
            }
            this.vaultStatus.remaining_seconds = Math.max(0, this.vaultStatus.remaining_seconds - 1);
            if (this.vaultStatus.remaining_seconds <= 0) {
                this.stopVaultCountdown();
                this.loadVaultStatus();
                return;
            }
            this.updateVaultCountdownDisplay();
        }, 1000);
    },

    stopVaultCountdown() {
        if (this._vaultCountdownInterval) {
            clearInterval(this._vaultCountdownInterval);
            this._vaultCountdownInterval = null;
        }
    },

    updateVaultCountdownDisplay() {
        const hasToken = !!this.getVaultToken();
        const mode:'client' | 'server' | 'locked' = this.vaultStatus?.is_unlocked && hasToken ? 'client' :
            this.vaultStatus?.server_unlocked || this.vaultStatus?.is_unlocked ? 'server' : 'locked';
        const props = {
            mode, time:this.formatVaultRemaining(this.vaultStatus?.remaining_seconds || 0),
            t:(key:string) => window.i18n.t(key), activate:() => mode === 'client' ? this.lockVault() : this.unlockVaultManually(),
        };
        const connected = !!this.connections?.length;
        document.querySelectorAll<HTMLElement>('#bankSyncVaultPill, #apVaultPill, .bank-sync-vault-wrapper').forEach(host => {
            host.style.display = connected ? 'inline-flex' : 'none';
            renderVault(host,props,connected);
        });
        const inline = document.getElementById('apVaultStatusInline');
        if (inline) renderVault(inline,{...props,inline:true},connected);
    },

    // En en-tête : une URL finit en clair dans les journaux d'accès du serveur
    _vaultTokenOptions(token: string | null) {
        return token ? { headers: { 'X-OmniBank-Vault-Token': token } } : {};
    },

    async loadVaultStatus() {
        try {
            const token = this.getVaultToken();
            const data = await API.get<VaultState>('/api/bank-sync/vault/status', this._vaultTokenOptions(token));
            this.vaultStatus = data;
            if (data && data.is_unlocked && data.vault_token) {
                this.setVaultToken(data.vault_token);
            } else if (token && (!data || !data.is_unlocked)) {
                this.clearVaultToken();
            }
            this.renderVaultStatusBar();
            return data;
        } catch (e) {
            console.warn('[BankSync] Erreur lecture statut coffre:', e);
            this.clearVaultToken();
            this.vaultStatus = { is_unlocked: false, server_unlocked: false, remaining_days: 0, remaining_seconds: 0 };
            this.renderVaultStatusBar();
            return this.vaultStatus;
        }
    },

    renderVaultStatusBar() {
        const unlocked = !!(this.vaultStatus?.server_unlocked || this.vaultStatus?.is_unlocked);
        publishSchedule({
            connected: !!this.connections?.length, unlocked, enabled: !!this.autoSyncSettings?.enabled,
            masterEnabled: !!window.AutopilotView?._status?.is_enabled,
            interval: this.autoSyncSettings?.interval_hours || 24, actions: this,
        });
        this.updateVaultCountdownDisplay();
        if (unlocked) this.startVaultCountdown(); else this.stopVaultCountdown();
    },

    async unlockVaultManually() {
        this._vaultUnlockToastShown = false;
        const pw = await this.promptMasterPassword(null, null, true);
        if (!pw) return;
        if (!this._vaultUnlockToastShown) {
            this.showToast(window.i18n ? window.i18n.t('bank_sync_toast_vault_unlocked', 'Coffre déverrouillé avec succès !') : 'Coffre déverrouillé avec succès !', 'success');
        }
        this._vaultUnlockToastShown = false;
        await this.loadVaultStatus();
        await this.loadPendingSync();
        await this.loadConnections();
        window.dispatchEvent(new CustomEvent('autopilot_updated'));
    },

    async lockVault() {
        const token = this.getVaultToken();
        try {
            await API.post('/api/bank-sync/vault/lock', undefined, this._vaultTokenOptions(token));
        } catch (_) {}
        this.clearVaultToken();
        this.stopVaultCountdown();
        this.vaultStatus = { is_unlocked: false, remaining_days: 0, remaining_seconds: 0 };
        this.renderVaultStatusBar();
        await this.loadConnections();
        this.showToast(window.i18n ? window.i18n.t('bank_sync_toast_vault_locked') : 'Coffre-fort verrouillé (mémoire purgée).', 'info');
        window.dispatchEvent(new CustomEvent('autopilot_updated'));
    },

    async resetVault() {
        const count = this.connections ? this.connections.length : 0;
        let confirmText = '';
        if (count > 0) {
            confirmText = window.i18n.tp('bank_sync_reset_vault_confirm_conns', { count });
        } else {
            confirmText = window.i18n.t('bank_sync_reset_vault_confirm_empty');
        }

        const confirmed = await this.confirmAction(
            window.i18n.t('bank_sync_reset_vault_title'),
            confirmText
        );
        if (!confirmed) return;

        try {
            await API.post('/api/bank-sync/vault/reset');
            await helloDisable();
            this.clearVaultToken();
            this.clearAllCachedData();
            this.vaultStatus = { is_unlocked: false, remaining_days: 0, remaining_seconds: 0 };
            await this.loadVaultStatus();
            await this.loadConnections();
            this.showToast(window.i18n.t('bank_sync_reset_vault_success'), 'success');
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
        } catch (err) {
            this.showToast('Erreur : ' + errorMessage(err), 'error');
        }
    },

    clearAllCachedData() {
        try {
            Object.keys(localStorage).forEach(k => {
                if (k.startsWith('omnibank_remote_accounts_') || k.startsWith('omnibank_sync_') || k.includes('_sync_preview_') || k.includes('_sync_rejected_') || k.includes('_sync_forced_')) {
                    localStorage.removeItem(k);
                }
            });
            Object.keys(sessionStorage).forEach(k => {
                if (k.startsWith('omnibank_sync_') || k.includes('_sync_preview_') || k.includes('_sync_rejected_') || k.includes('_sync_forced_')) {
                    sessionStorage.removeItem(k);
                }
            });
        } catch (_) {}
    },

    _scheduleWrite: Promise.resolve(),
    _scheduleRequest: 0,

    async loadAutoSyncSettings() {
        const request = ++this._scheduleRequest;
        try {
            await this._scheduleWrite;
            const data = await API.get<SyncSettings>('/api/bank-sync/settings/auto-sync');
            if (request !== this._scheduleRequest) return;
            this.autoSyncSettings = data || {enabled:false, interval_hours:24};
            this.renderVaultStatusBar();
        } catch (e) {
            console.warn('[BankSync] Erreur settings auto-sync:', e);
        }
    },

    saveSchedule(change: Partial<SyncSettings>, notify: () => void) {
        this._scheduleRequest++;
        const write = this._scheduleWrite.then(async () => {
            const settings = {...this.autoSyncSettings, ...change};
            await API.post('/api/bank-sync/settings/auto-sync', settings);
            this._scheduleRequest++;
            this.autoSyncSettings = settings;
            this.renderVaultStatusBar();
            notify();
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
        }).catch(err => this.showToast('Erreur : ' + errorMessage(err), 'error'));
        this._scheduleWrite = write;
        return write;
    },

    async toggleAutoSync(enabled: boolean) {
        await this.saveSchedule({enabled}, () => {
            if (enabled && !this.vaultStatus?.is_unlocked) {
                this.showToast(window.i18n ? window.i18n.t('bank_sync_toast_auto_sync_enabled_warn') : 'Relevé auto activé. Note : le coffre doit être déverrouillé pour fonctionner.', 'warning');
            } else {
                this.showToast(enabled ? (window.i18n ? window.i18n.t('bank_sync_toast_auto_sync_enabled') : 'Relevé automatique activé !') : (window.i18n ? window.i18n.t('bank_sync_toast_auto_sync_disabled') : 'Relevé automatique désactivé.'), 'info');
            }
        });
    },

    async changeAutoSyncInterval(interval: number | string) {
        await this.saveSchedule({interval_hours:parseInt(String(interval)) || 24}, () => {
            const toastMsg = window.i18n ? window.i18n.tp('bank_sync_toast_interval_changed', { interval }) || `Fréquence ajustée : ${interval} heures.` : `Fréquence ajustée : ${interval} heures.`;
            this.showToast(toastMsg, 'info');
        });
    },
});
