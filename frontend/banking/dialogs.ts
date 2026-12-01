import {controllerMethods} from '../controllerMethods';
import type {VaultState} from './vault';

type Password = string | null;
type ResolvePassword = (value: Password) => void;
interface UnlockResult extends VaultState {
    reactive_sync?: {ok: boolean; skipped_passive_mode?: boolean; nothing_due?: boolean};
}
interface DialogHost {
    ensureModalsExist(): void; getVaultToken(): Password; setVaultToken(value: string): void;
    vaultStatus: VaultState; renderVaultStatusBar(): void; loadConnections(): Promise<void>;
    _pwResolve: ResolvePassword | null; _confirmResolve: ((value: boolean) => void) | null;
    _vaultUnlockToastShown: boolean; showToast(message: string, type: string): void;
    setButtonsState?(state: string): void; _startSyncPollingTracker?(): void;
}
export const bankDialogs = controllerMethods<DialogHost>()({
    _pwForSync: false,
    _pwWaiters: [] as ResolvePassword[],
    promptMasterPassword(title: string | null = null, message: string | null = null, options: boolean | {forcePrompt?:boolean; forSync?:boolean} = {}) {
        this.ensureModalsExist();
        const forcePrompt = typeof options === 'boolean' ? options : !!options.forcePrompt;
        const forSync = typeof options === 'object' && options !== null ? !!options.forSync : false;
        const token = this.getVaultToken();

        // Si non forcé et déjà déverrouillé sur ce navigateur :
        if (!forcePrompt && this.vaultStatus?.is_unlocked && token) {
            return Promise.resolve("__USE_VAULT_TOKEN__");
        }

        const isServerUnlockedWithoutToken = !!((this.vaultStatus?.server_unlocked || this.vaultStatus?.is_unlocked) && !token);
        const defaultTitle = isServerUnlockedWithoutToken
            ? (window.i18n ? window.i18n.t('bank_sync_auth_device_title') || 'Autoriser cet appareil' : 'Autoriser cet appareil')
            : (window.i18n ? window.i18n.t('bank_sync_vault_unlock_modal_title') || window.i18n.t('bank_sync_master_pw_modal_title') || 'Déverrouillage sécurisé' : 'Déverrouillage sécurisé');
        const defaultMessage = window.i18n ? window.i18n.t('bank_sync_vault_unlock_modal_msg') || window.i18n.t('bank_sync_master_pw_modal_msg') || 'Entrez votre mot de passe maître pour déverrouiller le coffre en mémoire :' : 'Entrez votre mot de passe maître pour déverrouiller le coffre en mémoire :';
        const effectiveTitle = title || defaultTitle;
        const effectiveMessage = message || defaultMessage;

        // Une seule demande à la fois : un second appel attend la même saisie au lieu de remplacer la
        // première (sinon l'appelant initial, par exemple « Relever en ligne », n'aurait jamais de réponse).
        if (this._pwResolve) {
            this._pwForSync = this._pwForSync || forSync;
            return new Promise<Password>((resolve) => { this._pwWaiters.push(resolve); });
        }

        return new Promise<Password>((resolve) => {
            this._pwWaiters = [];
            this._pwResolve = (val) => {
                const waiters = this._pwWaiters || [];
                this._pwWaiters = [];
                resolve(val);
                waiters.forEach(w => w(val));
            };
            this._pwForSync = forSync;
            const modal = document.getElementById('masterPasswordModal');
            if (modal && window.i18n && typeof window.i18n.translateDOM === 'function') {
                window.i18n.translateDOM(modal);
            }
            const titleEl = document.getElementById('masterPwModalTitle');
            const msgEl = document.getElementById('masterPwModalMsg');
            const input = document.querySelector<HTMLInputElement>('#masterPwModalInput');
            const errEl = document.getElementById('masterPwModalError');
            const noticeEl = document.getElementById('masterPwModalNotice');

            if (titleEl) titleEl.innerText = effectiveTitle;
            if (msgEl) msgEl.innerText = effectiveMessage;
            if (input) {
                input.value = '';
                if (window.i18n) {
                    input.placeholder = window.i18n.t('bank_sync_master_pw_modal_placeholder');
                }
            }
            if (errEl) errEl.style.display = 'none';
            if (noticeEl) noticeEl.style.display = isServerUnlockedWithoutToken ? 'block' : 'none';

            if (modal) {
                modal.style.display = 'flex';
                setTimeout(() => input && input.focus(), 50);
            } else {
                this._pwForSync = false;
                const done = this._pwResolve;
                this._pwResolve = null;
                done(null);
            }
        });
    },

    async _submitMasterPw() {
        const input = document.querySelector<HTMLInputElement>('#masterPwModalInput');
        if (!input) return;
        const val = input.value;
        const errEl = document.getElementById('masterPwModalError');
        if (!errEl) return;
        if (!val) {
            errEl.innerText = window.i18n ? window.i18n.t('bank_sync_master_pw_required') : 'Veuillez saisir votre mot de passe maître.';
            errEl.style.display = 'block';
            return;
        }

        const rememberCheck = document.querySelector<HTMLInputElement>('#masterPwRememberCheck');
        const rememberDaysSel = document.querySelector<HTMLSelectElement>('#masterPwRememberDays');
        const shouldRemember = rememberCheck ? rememberCheck.checked : true;
        const days = shouldRemember ? (rememberDaysSel ? parseInt(rememberDaysSel.value) : 7) : 1;

        const unlockPayload = {
            master_password: val,
            remember_days: days,
            ...(this._pwForSync && {skip_reactive_sync:true})
        };

        try {
            const res = await API.post<UnlockResult>('/api/bank-sync/vault/unlock', unlockPayload);
            if (res.vault_token) {
                if (shouldRemember) {
                    this.setVaultToken(res.vault_token);
                }
                this.vaultStatus = res;
                this.renderVaultStatusBar();
                await this.loadConnections();

                // Si l'ouverture venait de "Relevé en ligne", ne pas déclencher le relevé passif ici :
                // triggerBackgroundSyncNow() prend immédiatement le relais avec le forçage manuel.
                if (!this._pwForSync && res.reactive_sync) {
                    if (res.reactive_sync.ok && !res.reactive_sync.skipped_passive_mode && !res.reactive_sync.nothing_due) {
                        const startedMsg = window.i18n ? window.i18n.t('bank_sync_bg_started', 'Coffre déverrouillé : relevé bancaire en cours en arrière-plan...') : 'Coffre déverrouillé : relevé bancaire en cours en arrière-plan...';
                        this.showToast(startedMsg, 'info');
                        this._vaultUnlockToastShown = true;
                        if (window.app && typeof window.app.setFastNotificationsPolling === 'function') {
                            window.app.setFastNotificationsPolling(true);
                        }
                        if (typeof this.setButtonsState === 'function') {
                            this.setButtonsState('syncing');
                        }
                        if (typeof this._startSyncPollingTracker === 'function') {
                            this._startSyncPollingTracker();
                        }
                    }
                }
            }
        } catch (unlockErr) {
            console.warn('[BankSync] Erreur validation mot de passe maître:', unlockErr);
            errEl.innerText = (unlockErr !== null && typeof unlockErr === 'object' && 'detail' in unlockErr && String(unlockErr.detail))
                || (unlockErr instanceof Error && unlockErr.message) || 'Mot de passe maître incorrect.';
            errEl.style.display = 'block';
            return;
        }

        this._pwForSync = false;
        document.getElementById('masterPasswordModal')!.style.display = 'none';
        if (this._pwResolve) {
            this._pwResolve(val);
            this._pwResolve = null;
        }
    },

    _cancelMasterPw() {
        this._pwForSync = false;
        document.getElementById('masterPasswordModal')!.style.display = 'none';
        if (this._pwResolve) {
            this._pwResolve(null);
            this._pwResolve = null;
        }
    },

    // ── CONFIRM ACTION (Custom in-app modal) ────────────────────────
    confirmAction(title: string | null = null, message: string | null = null) {
        const effectiveTitle = title || (window.i18n ? window.i18n.t('bank_sync_delete_title') : 'Confirmer');
        const effectiveMessage = message || (window.i18n ? window.i18n.t('bank_sync_delete_msg') : 'Êtes-vous sûr ?');
        return new Promise<boolean>((resolve) => {
            this._confirmResolve = resolve;
            const modal = document.getElementById('confirmDeleteModal')!;
            document.getElementById('confirmDeleteTitle')!.innerText = effectiveTitle;
            document.getElementById('confirmDeleteMsg')!.innerText = effectiveMessage;
            modal.style.display = 'flex';
        });
    },

    finishConfirmation(confirmed: boolean) {
        document.getElementById('confirmDeleteModal')!.style.display = 'none';
        this._confirmResolve?.(confirmed);
        this._confirmResolve = null;
    },
    _submitConfirm() { this.finishConfirmation(true); },
    _cancelConfirm() { this.finishConfirmation(false); },
});
