import {renderVault,renderSync} from './VaultControls';
// static/js/views/bank_sync_vault.js — Gestion du coffre-fort & relevé automatique
// Enrichit window.BankSyncView via Object.assign()

import {controllerMethods} from '../controllerMethods';
export interface VaultState {is_unlocked: boolean; remaining_days: number; remaining_seconds: number; server_unlocked?: boolean; vault_token?: string}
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
        const autoSyncBoxes = document.querySelectorAll<HTMLElement>('#bankSyncAutoSyncCompact, #apAutoSyncCompact, .bank-sync-auto-sync-widget-slot');
        const headerBtn = document.getElementById('btnHeaderBgSync');

        const hasConnections = this.connections && this.connections.length > 0;

        const apBankGroup = document.getElementById('apBankSyncGroup');

        if (headerBtn) {
            headerBtn.style.display = hasConnections ? 'inline-flex' : 'none';
        }
        if (apBankGroup) {
            apBankGroup.style.display = hasConnections ? 'inline-flex' : 'none';
        }

        const isServerUnlocked = !!(this.vaultStatus?.server_unlocked || this.vaultStatus?.is_unlocked);
        const isAutoSyncEnabled = !!this.autoSyncSettings?.enabled;
        const interval = this.autoSyncSettings?.interval_hours || 24;
        this.updateVaultCountdownDisplay();
        if (isServerUnlocked) this.startVaultCountdown(); else this.stopVaultCountdown();

        autoSyncBoxes.forEach((autoSyncBox) => {
            if (!hasConnections) {
                renderSync(autoSyncBox,null);
                autoSyncBox.style.display = 'none';
                return;
            }
            autoSyncBox.style.display = 'inline-flex';

            const isAutopilot = autoSyncBox.id === 'apAutoSyncCompact' || !!autoSyncBox.closest('#apBankSyncGroup') || !!autoSyncBox.closest('.autopilot-toolbar-group');
            const isAutopilotMasterEnabled = !!(window.AutopilotView && window.AutopilotView._status && window.AutopilotView._status.is_enabled);
            const isEffectiveAutoSyncActive = isAutopilot ? (isAutoSyncEnabled && isAutopilotMasterEnabled) : isAutoSyncEnabled;

            const warning = isEffectiveAutoSyncActive && !isServerUnlocked;
            const active = warning || (isAutoSyncEnabled && isServerUnlocked);
            renderSync(autoSyncBox,{
                active,warning,interval,t:key => window.i18n.t(key),toggle:value => this.toggleAutoSync(value),
                change:value => this.changeAutoSyncInterval(value),unlock:() => this.unlockVaultManually(),
            });

            const state = warning ? 'locked-warning' : active ? 'active' : 'disabled';
            autoSyncBox.classList.add('bank-sync-auto-sync-widget');
            for (const variant of ['locked-warning','active','disabled']) {
                autoSyncBox.classList.toggle('is-'+variant,state === variant);
            }
            Object.assign(autoSyncBox.style,{
                display:'inline-flex',height:isAutopilot ? '40px' : '36px',alignItems:'center',gap:'8px',padding:'0 12px',
                background:warning ? 'rgba(245,158,11,0.12)' : active ? 'rgba(16,185,129,0.08)' : 'var(--bg-card)',
                border:warning ? '1.5px dashed #f59e0b' : active ? '1px solid rgba(16,185,129,0.4)' : '1px solid var(--border-color)',
                borderRadius:'9px',fontSize:'12px',fontWeight:'600',color:warning ? '#f59e0b' : active ? 'var(--text-main)' : 'var(--text-muted)',
                boxSizing:'border-box',boxShadow:warning ? '0 0 12px rgba(245,158,11,0.15)' : '0 1px 3px rgba(0,0,0,0.08)',transition:'all 0.25s ease',
            });
            const tooltip = warning ? 'warning' : active ? 'active' : isServerUnlocked ? 'enable' : 'enable_locked';
            autoSyncBox.title = window.i18n.t('bank_sync_auto_sync_'+tooltip+'_tooltip').replace('{interval}',String(interval));
        });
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

    async loadAutoSyncSettings() {
        try {
            const data = await API.get<SyncSettings>('/api/bank-sync/settings/auto-sync');
            this.autoSyncSettings = data || { enabled: false, interval_hours: 24 };
            this.renderVaultStatusBar();
        } catch (e) {
            console.warn('[BankSync] Erreur settings auto-sync:', e);
        }
    },

    async toggleAutoSync(enabled: boolean) {
        this.autoSyncSettings.enabled = enabled;
        this.renderVaultStatusBar();
        try {
            await API.post('/api/bank-sync/settings/auto-sync', {
                enabled: enabled,
                interval_hours: this.autoSyncSettings.interval_hours
            });
            if (enabled && !this.vaultStatus?.is_unlocked) {
                this.showToast(window.i18n ? window.i18n.t('bank_sync_toast_auto_sync_enabled_warn') : 'Relevé auto activé. Note : le coffre doit être déverrouillé pour fonctionner.', 'warning');
            } else {
                this.showToast(enabled ? (window.i18n ? window.i18n.t('bank_sync_toast_auto_sync_enabled') : 'Relevé automatique activé !') : (window.i18n ? window.i18n.t('bank_sync_toast_auto_sync_disabled') : 'Relevé automatique désactivé.'), 'info');
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
        } catch (err) {
            this.showToast('Erreur : ' + errorMessage(err), 'error');
        }
    },

    async changeAutoSyncInterval(interval: number | string) {
        this.autoSyncSettings.interval_hours = parseInt(String(interval)) || 24;
        this.renderVaultStatusBar();
        try {
            await API.post('/api/bank-sync/settings/auto-sync', {
                enabled: this.autoSyncSettings.enabled,
                interval_hours: this.autoSyncSettings.interval_hours
            });
            const toastMsg = window.i18n ? window.i18n.tp('bank_sync_toast_interval_changed', { interval }) || `Fréquence ajustée : ${interval} heures.` : `Fréquence ajustée : ${interval} heures.`;
            this.showToast(toastMsg, 'info');
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
        } catch (err) {
            this.showToast('Erreur : ' + errorMessage(err), 'error');
        }
    },
});
