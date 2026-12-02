import {accountMapping} from '../accounts/accountMapping';
import {controllerMethods} from '../controllerMethods';
interface Account {id: number; type: string; is_closed?: boolean}
interface Connection {id: number; label?: string; backend: string; is_active?: boolean; account_mapping?: Record<string,number | string> | string}
interface WizardHost {
    entryMode: string; overlay: HTMLElement | null; createdAccounts: Account[]; _mainAccountId: number | null;
    _refreshAccountStep():void;
    _t(key: string, fallback: string): string; dismiss(): void;
}
// static/js/views/setup_wizard_bank.js — Assistant de démarrage : connexion bancaire guidée.
// Coffre-fort et identifiants, puis comptes détectés à créer ou associer, dans l'assistant ; le premier relevé
// part à la fin, une fois l'Auto-Pilote et l'IA réglés, pour que ses opérations soient traitées avec ces réglages.
// Réutilise les fenêtres de la synchronisation bancaire (BankSyncView) plutôt que d'en dupliquer le parcours.

export const wizardBank = controllerMethods<WizardHost>()({
    _bankConns: [] as Connection[],
    _bankLoaded: false,
    _runFirstStatement: false,

    _bankAccountIds: null as Set<string> | null,  // comptes existants : une association vers un compte supprimé ne compte pas

    _linkedCount(conn: Connection) {
        const m = accountMapping(conn.account_mapping);
        const ids = this._bankAccountIds;
        return Object.values(m || {}).filter(id => id && (!ids || ids.has(String(id)))).length;
    },

    _hasLinkedBank() {
        return this._bankConns.some(c => c.is_active !== false && this._linkedCount(c) > 0);
    },

    async _loadBankState() {
        try {
            const [conns, accounts] = await Promise.all([API.get<Connection[]>('/api/bank-sync/connections'), API.get<Account[]>('/api/accounts/')]);
            this._bankConns = conns || [];
            this._bankAccountIds = new Set((accounts || []).map(a => String(a.id)));
        } catch (e) {
            this._bankConns = [];
        }
        this._bankLoaded = true;
    },

    async _refreshBankPanel() {
        await this._loadBankState();
        this._refreshAccountStep();
    },

    async _prepareBankViews() {
        const bs = window.BankSyncView;
        if (!bs) return null;
        bs.ensureModalsExist();
        // Les fenêtres de la synchronisation ont le même z-index que l'assistant : placées après lui, elles passent devant
        const modals = document.getElementById('bankSyncGlobalModalsContainer');
        if (modals) document.body.appendChild(modals);
        await Promise.all([bs.loadBackends(), bs.loadConnections(), bs.loadLocalAccounts(), bs.loadVaultStatus()]);
        return bs;
    },

    async _openBankConnect() {
        const bs = await this._prepareBankViews();
        if (!bs) return;
        bs.openAddModal();
        bs.chooseAddMethod('online');
    },

    async _openBankMapping(connId: number) {
        const bs = await this._prepareBankViews();
        if (bs) bs.openMappingModal(connId, true);
    },

    // Appelé par BankSyncView après chaque changement de connexion ou d'association
    async _onBankChanged() {
        if (!this.overlay || this.entryMode !== 'sync') return;
        try {
            const accounts = await API.get<Account[]>('/api/accounts/');
            this.createdAccounts = (accounts || []).filter(a => !a.is_closed);
        } catch (e) { /* non bloquant */ }
        // Après « Vider la base », l'assistant revient sans recharger la page : l'ancien compte principal n'existe plus
        const mainStillThere = this.createdAccounts.some(a => a.id === this._mainAccountId);
        if (!mainStillThere && this.createdAccounts.length) {
            const main = this.createdAccounts.find(a => a.type === 'Compte courant') || this.createdAccounts[0];
            try {
                await API.post(`/api/stats/main_account/${main.id}`);
                this._mainAccountId = main.id;
            } catch (e) { /* non bloquant */ }
        }
        await this._refreshBankPanel();
    },

    _launchWithFirstStatement() {
        this._runFirstStatement = true;
        this.dismiss();
    },

    // Après la fermeture : la page Comptes, puis le relevé s'il a été demandé
    _afterSyncDismiss() {
        window.app.loadView('accounts');
        if (!this._runFirstStatement) return;
        this._runFirstStatement = false;
        setTimeout(() => {
            if (window.BankSyncView && typeof window.BankSyncView.triggerBackgroundSyncNow === 'function') {
                window.BankSyncView.triggerBackgroundSyncNow();
            }
        }, 600);
    }
});
