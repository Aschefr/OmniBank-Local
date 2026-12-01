import {accountMapping} from './accountMapping';
import {accountColors, accountGroup, type AccountDialogProps} from './AccountDialog';
import type {AccountsProps} from './AccountsScreen';
import {mountAccounts} from '../main';
import {requiredElement} from '../layout/requiredElement';

type Account = AccountDialogProps['account'] & {id: number; is_closed: boolean; initial_balance: number; loan_end_date?: string};
interface Connection {account_mapping?: unknown; backend: string; label?: string}
type Feed = {type: 'manual'} | {type: 'online'; conn: Connection; label: string} | {type: 'file'; section: string};

export const accountsController = {
    screen: null as ReturnType<typeof mountAccounts> | null,
    dialog: undefined as AccountsProps['dialog'],
    menuActions: undefined as AccountsProps['menuActions'],
    _globalListenersAttached: false,
    accounts: [] as Account[],
    mainAccountId: null as number | null,
    bankConnections: [] as Connection[],
    fileAccountMapping: {} as ReturnType<typeof accountMapping>,
    _menuAccId: null as number | null,

    mount(container: HTMLElement) {
        window.BankSyncView?.ensureModalsExist();
        this.screen = mountAccounts(container, this.screenProps());
        this.init();
        return {
            refresh: () => this.loadData(),
            unmount: () => {
                this._closeMenu();
                this.dialog = undefined;
                this.screen?.unmount();
                this.screen = null;
            },
        };
    },

    screenProps(): AccountsProps {
        return {
            accounts: this.accounts.map(account => {
                const feed = this._getAccountFeedSource(account.id);
                return { ...account, group: accountGroup(account.type), balance: this._currentBalance(account),
                    estimatedInterest: this._estimatedInterest(account), source: feed.type, sourceText: this._feedSourceText(feed) };
            }),
            connections: window.BankSyncView?.connectionProps(),
            menuActions: this.menuActions, dialog: this.dialog, mainId: this.mainAccountId, base: this._baseCurrency(), hasConnections: !!window.BankSyncView?.connections?.length,
            t: key => window.i18n.t(key), money: formatCurrency, rate: rate => this._formatRate(rate),
            add: () => this.openCreateModal(), sync: () => this.syncOnlineAccount(),
            importFile: id => window.ImportWizard?.open(id), link: () => window.BankSyncView?.openAddModal(),
            transactions: id => this.viewHistory(id), edit: id => this.edit(id), menu: (id, btn) => this.toggleMenu(id, btn),
        };
    },

    /** Get next color from palette based on existing accounts */
    _nextColor() {
        const usedColors = this.accounts.map(a => a.color).filter(Boolean);
        for (const c of accountColors) {
            if (!usedColors.includes(c)) return c;
        }
        // All used — cycle
        return accountColors[this.accounts.length % accountColors.length];
    },

    async init() {
        await this.loadData();

        if (!this._globalListenersAttached) {
            this._globalListenersAttached = true;
            document.addEventListener('click', (e) => {
                if (this._menuAccId !== null && e.target instanceof Element && !e.target.closest('.acc-menu') && !e.target.closest('.acc-more-btn')) {
                    this._closeMenu();
                }
            });
            document.addEventListener('keydown', (e) => {
                if (e.key !== 'Escape') return;
                if (this._menuAccId !== null) { this._closeMenu(true); return; }
                if (document.querySelector<HTMLInputElement>('#accInterestModal')) { this._closeEditModal(); return; }
                if (document.querySelector<HTMLInputElement>('#accEditModal')) this._closeEditModal();
            });
            window.addEventListener('resize', () => this._closeMenu());
            document.addEventListener('scroll', (e) => {
                if (this._menuAccId !== null && !(e.target instanceof Element && e.target.closest('.acc-menu'))) this._closeMenu();
            }, true);
        }
    },

    async loadData() {
        try {
            const [accs, mainAcc, configs, conns] = await Promise.all([
                API.get<Account[]>('/api/accounts/'),
                API.get<{id:number}>('/api/stats/main_account').catch(() => null),
                (window.app && window.app.config) ? window.app.config : API.get<Record<string,unknown>>('/api/config/').catch((): Record<string,unknown> => ({})),
                API.get<Connection[]>('/api/bank-sync/connections').catch(() => [])
            ]);

            this.accounts = accs || [];
            this.mainAccountId = mainAcc?.id || null;
            this.bankConnections = conns || [];
            this.fileAccountMapping = accountMapping(configs.file_account_mapping);

            this.renderTable();
            this._updateLinkButton();

            if (window.BankSyncView && typeof window.BankSyncView.init === 'function') {
                window.BankSyncView.init()
                    .then(() => this._updateLinkButton())
                    .catch(e => console.warn('[BankSync] Erreur init:', e));
            }
        } catch (e) {
            console.error("Erreur de chargement des comptes", e);
        }
    },

    /** « Lier des comptes » appears in the section header only when a connection exists; the empty state carries its own button. */
    _updateLinkButton() {
        const btn = document.getElementById('accLinkBankBtn');
        if (!btn) return;
        const conns = (window.BankSyncView && Array.isArray(window.BankSyncView.connections) && window.BankSyncView.connections.length)
            ? window.BankSyncView.connections
            : this.bankConnections;
        btn.style.display = (conns && conns.length > 0) ? 'inline-flex' : 'none';
    },

    _getAccountFeedSource(accountId: number): Feed {
        // 1. Vérifier si associé à une connexion Woob en ligne
        if (this.bankConnections && this.bankConnections.length > 0) {
            for (const conn of this.bankConnections) {
                if (!conn.account_mapping) continue;
                for (const localId of Object.values(accountMapping(conn.account_mapping))) {
                    if (parseInt(String(localId), 10) === accountId) {
                        return {
                            type: 'online',
                            conn: conn,
                            label: conn.label || conn.backend
                        };
                    }
                }
            }
        }

        // 2. Vérifier si associé à une section/onglet de relevé (fichier)
        if (this.fileAccountMapping) {
            for (const [sectionTitle, targetId] of Object.entries(this.fileAccountMapping)) {
                if (parseInt(String(targetId), 10) === accountId) {
                    return {
                        type: 'file',
                        section: sectionTitle
                    };
                }
            }
        }

        // 3. Sinon : Manuel
        return {
            type: 'manual'
        };
    },

    _feedSourceText(feedSource: Feed) {
        if (feedSource.type === 'online') {
            return (window.i18n.t('acc_source_online') || 'En ligne : {bank}').replace('{bank}', feedSource.label);
        }
        if (feedSource.type === 'file') {
            return (window.i18n.t('acc_source_file') || 'Relevé : "{section}"').replace('{section}', feedSource.section);
        }
        return window.i18n.t('acc_source_manual') || 'Saisie manuelle';
    },

    openImportForAccount(accId: number) {
        if (window.ImportWizard && typeof window.ImportWizard.open === 'function') {
            window.ImportWizard.open(accId);
        }
    },

    async syncOnlineAccount() {
        if (window.BankSyncView && typeof window.BankSyncView.triggerBackgroundSyncNow === 'function') {
            await window.BankSyncView.triggerBackgroundSyncNow();
        }
    },

    _baseCurrency() {
        return window.appBaseCurrency || 'EUR';
    },

    _currentBalance(acc: Account) {
        return acc.current_balance !== undefined && acc.current_balance !== null ? acc.current_balance : (acc.initial_balance || 0);
    },

    _formatRate(rate: number) {
        const locale = window.i18n && window.i18n.currentLang === 'en' ? 'en-US' : 'fr-FR';
        return `${Number(rate).toLocaleString(locale, { maximumFractionDigits: 3 })} %`;
    },

    /** Interest estimated until Dec 31 for a savings account (same formula as before). */
    _estimatedInterest(acc: Account) {
        const today = new Date();
        const monthsLeft = Math.max(1, 12 - today.getMonth());
        const bal = Math.max(0, this._currentBalance(acc));
        return Math.round(bal * (Number(acc.interest_rate) / 100) * (monthsLeft / 12) * 100) / 100;
    },

    renderTable() {
        this.screen?.update(this.screenProps());
    },

    toggleMenu(id: number, trigger: HTMLButtonElement) {
        if (this._menuAccId === id) return this._closeMenu(true);
        this._closeMenu();
        const account = this.accounts.find(a => a.id === id);
        if (!account) return;
        this._menuAccId = id;
        trigger.setAttribute('aria-expanded', 'true');
        trigger.classList.add('is-open');
        this.menuActions = {
            id, trigger, close: restore => this._closeMenu(restore),
            main: () => this.setMainAccount(id),
            interest: () => this.openInterestModal(id, this._estimatedInterest(account)),
            color: color => this.saveColor(id, color),
            toggle: () => this.toggleClose(id), remove: () => this.delete(id),
        };
        this.renderTable();
    },

    _closeMenu(restoreFocus = false) {
        if (!this.menuActions) return;
        const trigger = this.menuActions.trigger;
        this.menuActions = undefined;
        this._menuAccId = null;
        this.renderTable();
        trigger.setAttribute('aria-expanded', 'false');
        trigger.classList.remove('is-open');
        if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
    },

    async saveColor(accId: number, color: string) {
        const acc = this.accounts.find(a => a.id === accId);
        if (!acc) return;
        try {
            await API.put(`/api/accounts/${accId}`, {
                name: acc.name,
                type: acc.type,
                initial_balance: acc.initial_balance,
                is_closed: acc.is_closed,
                color: color,
                currency: acc.currency || 'EUR',
                interest_rate: acc.interest_rate,
                borrowed_amount: acc.borrowed_amount,
                monthly_payment: acc.monthly_payment,
                loan_insurance: acc.loan_insurance,
                loan_end_date: acc.loan_end_date
            });
            await this.loadData();
            window.app.refreshSidebar();
        } catch (e) {
            console.error(e);
        }
    },

    async delete(id: number) {
        if (await showInlineConfirm(window.i18n.t('title_confirmation'), window.i18n.t('confirm_delete_account'))) {
            try {
                const res = await API.del<{action_id: number}>(`/api/accounts/${id}`);
                await this.loadData();
                window.app.refreshSidebar();
                showUndoToast(window.i18n.t('toast_acc_deleted') || 'Compte supprimé', res.action_id, () => this.loadData().then(() => window.app.refreshSidebar()));
            } catch (e) {
                console.error(e);
                showInlineMessage(window.i18n.t('title_error'), window.i18n.t('acc_delete_error'));
            }
        }
    },

    async toggleClose(id: number) {
        const acc = this.accounts.find(a => a.id === id);
        if (!acc) return;

        const action = acc.is_closed ? window.i18n.t('acc_reopen_action') : window.i18n.t('acc_close_action');
        if (await showInlineConfirm(window.i18n.t('title_confirmation'), window.i18n.tp('acc_confirm_toggle', {action}))) {
            try {
                const res = await API.put<{action_id: number}>(`/api/accounts/${id}`, {
                    name: acc.name,
                    type: acc.type,
                    initial_balance: acc.initial_balance,
                    is_closed: !acc.is_closed,
                    color: acc.color,
                    currency: acc.currency || 'EUR',
                    interest_rate: acc.interest_rate,
                    borrowed_amount: acc.borrowed_amount,
                    monthly_payment: acc.monthly_payment,
                    loan_insurance: acc.loan_insurance,
                    loan_end_date: acc.loan_end_date
                });
                await this.loadData();
                window.app.refreshSidebar();
                showUndoToast(window.i18n.t('toast_acc_updated') || 'Statut du compte modifié', res.action_id, () => this.loadData().then(() => window.app.refreshSidebar()));
            } catch (e) {
                console.error(e);
                showInlineMessage(window.i18n.t('title_error'), window.i18n.t('acc_toggle_error'));
            }
        }
    },

    async edit(id: number) {
        const acc = this.accounts.find(a => a.id === id);
        if (!acc) return;
        this._showEditModal(acc);
    },

    /** New account: same window as editing, without the balance realignment box. */
    openCreateModal() {
        this._closeMenu();
        this._showEditModal(null);
    },

    _showEditModal(acc: Account | null) {
        this.dialog = {
            mode: 'edit',
            account: acc || { name: '', type: 'Compte courant', color: this._nextColor(), currency: this._baseCurrency(), initial_balance: '' },
            t: key => window.i18n.t(key), money: formatCurrency,
            close: () => this._closeEditModal(),
            realign: () => { if (acc) this._realignInitialBalance(acc.id); },
            save: () => acc ? this._saveEdit(acc.id) : this._saveNew(),
        };
        this.renderTable();
    },

    _realignInitialBalance(accId: number) {
        const acc = this.accounts.find(a => a.id === accId);
        if (!acc) return;
        const targetInput = document.querySelector<HTMLInputElement>('#accEditTargetBal');
        const rawStr = (targetInput ? targetInput.value : '').replace(/\s/g, '').replace(',', '.');
        const targetVal = parseFloat(rawStr);
        if (isNaN(targetVal)) {
            if (typeof showToast === 'function') {
                const errMsg = (window.i18n && window.i18n.t('toast_invalid_amount') && window.i18n.t('toast_invalid_amount') !== 'toast_invalid_amount')
                    ? window.i18n.t('toast_invalid_amount')
                    : (window.i18n ? window.i18n.t('msg_invalid_amount') || 'Veuillez saisir un montant valide.' : 'Veuillez saisir un montant valide.');
                showToast(errMsg, 'warning');
            }
            if (targetInput) targetInput.focus();
            return;
        }

        const curBal = this._currentBalance(acc);
        const netFlow = curBal - (acc.initial_balance || 0);
        const calculatedInitial = parseFloat((targetVal - netFlow).toFixed(2));

        const initInput = document.querySelector<HTMLInputElement>('#accEditBalance');
        if (initInput) {
            initInput.value = String(calculatedInitial);
            initInput.style.borderColor = 'var(--accent)';
            setTimeout(() => { initInput.style.borderColor = 'var(--border-color)'; }, 1500);
        }

        if (typeof showToast === 'function') {
            const fmtInit = typeof formatCurrency === 'function' ? formatCurrency(calculatedInitial, acc.currency) : `${calculatedInitial} €`;
            const fmtCur = typeof formatCurrency === 'function' ? formatCurrency(targetVal, acc.currency) : `${targetVal} €`;
            const msg = (window.i18n.t('acc_realign_success') || 'Solde initial ajusté à {initial} pour un solde actuel de {current}')
                .replace('{initial}', fmtInit)
                .replace('{current}', fmtCur);
            showToast(msg, 'success');
        }
    },

    _closeEditModal() {
        this.dialog = undefined;
        this.renderTable();
    },

    /** Reads the shared fields of the account window; returns null (after a message) when invalid. */
    async _readEditForm(isNew = false) {
        const name = requiredElement<HTMLInputElement>('#accEditName').value.trim();
        if (!name) { await showInlineMessage(window.i18n.t('title_info'), window.i18n.t('acc_name_required')); return null; }

        const typeSelect = requiredElement<HTMLSelectElement>('#accEditType').value;
        const typeCustom = requiredElement<HTMLInputElement>('#accEditTypeCustom').value.trim();
        const type = typeSelect === '__other__' ? (typeCustom || window.i18n.t('default_account_type')) : typeSelect;

        const currency = requiredElement<HTMLSelectElement>('#accEditCurrency').value;

        const balanceStr = requiredElement<HTMLInputElement>('#accEditBalance').value.trim();
        // Un nouveau compte sans solde saisi part de 0, comme l'ancien formulaire d'ajout
        const balance = (isNew && balanceStr === '') ? 0 : parseFloat(balanceStr.replace(',', '.'));
        if (isNaN(balance)) { await showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_invalid_amount')); return null; }

        const color = requiredElement<HTMLInputElement>('#accEditColor').value || accountColors[0];

        const rateVal = parseFloat(document.querySelector<HTMLInputElement>('#accEditRate')?.value ?? '');
        const monthlyVal = parseFloat(document.querySelector<HTMLInputElement>('#accEditMonthly')?.value ?? '');
        const borrowedVal = parseFloat(document.querySelector<HTMLInputElement>('#accEditBorrowed')?.value ?? '');
        const insuranceVal = parseFloat(document.querySelector<HTMLInputElement>('#accEditInsurance')?.value ?? '');

        return {
            name: name,
            type: type,
            initial_balance: balance,
            color: color,
            currency: currency,
            interest_rate: !isNaN(rateVal) ? rateVal : null,
            monthly_payment: !isNaN(monthlyVal) ? monthlyVal : null,
            borrowed_amount: !isNaN(borrowedVal) ? borrowedVal : null,
            loan_insurance: !isNaN(insuranceVal) ? insuranceVal : null
        };
    },

    async _saveNew() {
        const data = await this._readEditForm(true);
        if (!data) return;
        try {
            const res = await API.post<{action_id: number}>('/api/accounts/', { ...data, is_closed: false });
            this._closeEditModal();
            await this.loadData();
            window.app.refreshSidebar();
            showUndoToast(window.i18n.t('toast_acc_created') || 'Compte créé', res.action_id, () => this.loadData().then(() => window.app.refreshSidebar()));
        } catch (e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('acc_create_error'));
        }
    },

    async _saveEdit(id: number) {
        const acc = this.accounts.find(a => a.id === id);
        if (!acc) return;

        const data = await this._readEditForm();
        if (!data) return;

        try {
            const res = await API.put<{action_id: number}>(`/api/accounts/${id}`, { ...data, is_closed: acc.is_closed });
            this._closeEditModal();
            await this.loadData();
            window.app.refreshSidebar();
            showUndoToast(window.i18n.t('toast_acc_updated') || 'Compte mis à jour', res.action_id, () => this.loadData().then(() => window.app.refreshSidebar()));
        } catch (e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('acc_edit_error'));
        }
    },

    openInterestModal(accId: number, suggestedAmount = 0) {
        const account = this.accounts.find(a => a.id === accId);
        if (!account) return;
        this.dialog = {
            mode: 'interest', account, suggestedAmount, t: key => window.i18n.t(key), money: formatCurrency,
            close: () => this._closeEditModal(), save: () => this.submitInterest(accId),
        };
        this.renderTable();
    },

    async submitInterest(accId: number) {
        const amtInput = document.querySelector<HTMLInputElement>('#accInterestAmount');
        const dateInput = document.querySelector<HTMLInputElement>('#accInterestDate');
        const descInput = document.querySelector<HTMLInputElement>('#accInterestDesc');

        const amount = parseFloat(amtInput?.value ?? '') || 0.0;
        const opDate = dateInput?.value || null;
        const desc = descInput?.value?.trim() || 'Intérêts annuels';

        if (amount <= 0) {
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('acc_interest_modal_invalid_amt'));
            return;
        }

        try {
            await API.post(`/api/accounts/${accId}/apply-interest`, {
                amount: amount,
                date_operation: opDate,
                description: desc,
                category: 'Intérêts'
            });

            this._closeEditModal();

            await this.loadData();
            window.app.refreshSidebar();
            showUndoToast(window.i18n.t('acc_interest_modal_success'));
        } catch (e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_error'), window.i18n.t('acc_interest_modal_error'));
        }
    },

    async setMainAccount(id: number) {
        try {
            await API.post(`/api/stats/main_account/${id}`);
            this.mainAccountId = id;
            this.renderTable();
            window.app.refreshSidebar();
        } catch (e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_error'), window.i18n.t('msg_save_error_generic'));
        }
    },

    viewHistory(accId: number) {
        if (window.AllOperationsView) {
            window.AllOperationsView.pendingFilter = {
                accountId: accId,
                backToView: 'accounts'
            };
        }
        if (window.app && window.app.loadView) {
            window.app.loadView('all_operations');
        }
    }
};
