import {bankVaultPrompt} from './BankSecurityDialogs';
import {bankConfirmation} from './BankDeleteDialog';
import {controllerMethods} from '../controllerMethods';
import type {VaultState} from './vault';
import {helloEnable} from './windowsHello';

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
/** Téléphone de l'accès Wi-Fi (HTTP) : le mot de passe maître et les identifiants se tapent sur le PC. Prévient et renvoie true. */
export function secretsNeedThePc(vault: VaultState | null | undefined) {
    if (!vault?.secrets_on_pc_only) return false;
    void showInlineMessage(window.i18n.t('phone_secrets_on_pc_title'), window.i18n.t('phone_secrets_on_pc_body'));
    return true;
}

/** Téléphone en HTTP sur un serveur (Docker…) : le mot de passe ou les identifiants passeraient en clair, sauf VPN.
 *  Demande confirmation ; renvoie true quand la saisie peut continuer. */
export async function secretsOverHttpConfirmed(vault: VaultState | null | undefined) {
    if (!vault?.secrets_over_http) return true;
    return showInlineConfirm(window.i18n.t('phone_secrets_over_http_title'), window.i18n.t('phone_secrets_over_http_body'),
        window.i18n.t('btn_continue'));
}

export const bankDialogs = controllerMethods<DialogHost>()({
    _pwForSync: false,
    _pwWaiters: [] as ResolvePassword[],
    promptMasterPassword(title: string | null = null, message: string | null = null, options: boolean | {forcePrompt?:boolean; forSync?:boolean; httpConfirmed?:boolean; serverVault?:boolean} = {}): Promise<Password> {
        this.ensureModalsExist();
        const forcePrompt = typeof options === 'boolean' ? options : !!options.forcePrompt;
        const forSync = typeof options === 'object' && options !== null ? !!options.forSync : false;
        const token = this.getVaultToken();

        // Si non forcé et déjà déverrouillé sur ce navigateur :
        if (!forcePrompt && this.vaultStatus?.is_unlocked && token) {
            return Promise.resolve("__USE_VAULT_TOKEN__");
        }
        // Téléphone de l'accès Wi-Fi, relevé demandé : le coffre ouvert sur le PC suffit, sans mot de passe ni jeton.
        const serverVault = typeof options === 'object' && options !== null && !!options.serverVault;
        if (serverVault && this.vaultStatus?.secrets_on_pc_only && this.vaultStatus.server_unlocked) {
            return Promise.resolve<Password>('__USE_VAULT_TOKEN__');
        }
        if (secretsNeedThePc(this.vaultStatus)) return Promise.resolve<Password>(null);
        const httpConfirmed = typeof options === 'object' && options !== null && !!options.httpConfirmed;
        if (this.vaultStatus?.secrets_over_http && !httpConfirmed && !this._pwResolve) {
            return secretsOverHttpConfirmed(this.vaultStatus).then(ok => ok
                ? this.promptMasterPassword(title, message, {forcePrompt, forSync, httpConfirmed: true})
                : null);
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
            const show=bankVaultPrompt.current;
            if (show) show({title:effectiveTitle,message:effectiveMessage,serverUnlocked:isServerUnlockedWithoutToken});
            else this._cancelMasterPw();
        });
    },

    async _submitMasterPw(val:string, shouldRemember:boolean, rememberDays:number, enableHello=false) {
        const resolve=this._pwResolve;
        if (!resolve) return;
        const days=shouldRemember ? rememberDays : 1;
        const unlockPayload = {
            master_password: val,
            remember_days: days,
            ...(this._pwForSync && {skip_reactive_sync:true})
        };

        try {
            const res = await API.post<UnlockResult>('/api/bank-sync/vault/unlock', unlockPayload);
            if (this._pwResolve!==resolve) return;
            if (res.vault_token) {
                if (shouldRemember) {
                    this.setVaultToken(res.vault_token);
                }
                this.vaultStatus = res;
                this.renderVaultStatusBar();
                await this.loadConnections();
                if (this._pwResolve!==resolve) return;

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
            const message=(unlockErr !== null && typeof unlockErr === 'object' && 'detail' in unlockErr && String(unlockErr.detail))
                || (unlockErr instanceof Error && unlockErr.message) || 'Mot de passe maître incorrect.';
            const status=unlockErr !== null && typeof unlockErr === 'object' && 'status' in unlockErr ? unlockErr.status : undefined;
            throw Object.assign(new Error(message), {status});
        }

        if (this._pwResolve!==resolve) return;
        this._pwForSync=false;
        this._pwResolve=null;
        bankVaultPrompt.current?.(null);
        resolve(val);
        if (enableHello) void this._enableWindowsHello(val);
    },

    // Après un déverrouillage réussi : la fenêtre Windows Hello confirme, puis le mot de passe est rangé pour la fois suivante.
    async _enableWindowsHello(password:string) {
        try {
            await helloEnable(password);
            this.showToast(window.i18n.t('bank_vault_hello_enabled_toast'), 'success');
        } catch (err) {
            console.warn('[WindowsHello] Activation impossible :', err);
            this.showToast(window.i18n.t('bank_vault_hello_enable_failed'), 'warning');
        }
    },

    _cancelMasterPw() {
        this._pwForSync=false;
        const resolve=this._pwResolve;
        this._pwResolve=null;
        bankVaultPrompt.current?.(null);
        resolve?.(null);
    },

    // ── CONFIRM ACTION (Custom in-app modal) ────────────────────────
    confirmAction(title: string | null = null, message: string | null = null) {
        const effectiveTitle = title || (window.i18n ? window.i18n.t('bank_sync_delete_title') : 'Confirmer');
        const effectiveMessage = message || (window.i18n ? window.i18n.t('bank_sync_delete_msg') : 'Êtes-vous sûr ?');
        this._confirmResolve?.(false);
        const show = bankConfirmation.current;
        if (!show) return Promise.resolve(false);
        return new Promise<boolean>((resolve) => {
            this._confirmResolve = resolve;
            show({title:effectiveTitle,message:effectiveMessage});
        });
    },

    finishConfirmation(confirmed: boolean) {
        bankConfirmation.current?.(null);
        const resolve=this._confirmResolve;
        this._confirmResolve=null;
        resolve?.(confirmed);
    },
    _submitConfirm() { this.finishConfirmation(true); },
    _cancelConfirm() { this.finishConfirmation(false); },
});
