import {ledgerControls} from './ledgerControls';
import {filterTransactions} from './filterTransactions';
import {transactionBudgetMaps} from './historyFilterChoices';
import {transactionTotals} from './TransactionTotals';
import {reconciliationActions} from './reconciliation';
import {mountOperationAutomations} from '../main';
import type {VirtualTable} from './VirtualTable';
import type {LedgerTransaction} from './TransactionRow';
interface Account {id:number; name:string; type?:string}
interface Drilldown {
    backToView?:string; budgetEnvelopeName?:string; category?:string; monthKey?:string;
    type?:string; accountId?:number; year?:number | string; search?:string;
}
type Highlight = Parameters<VirtualTable<LedgerTransaction>['reveal']>[1];

export const allOperations = {
    ...ledgerControls('history'),
    accountNames: {} as Record<number,string>,
    categoryToBudgetMap: {} as Record<string,string>,
    isDrillDown: false,
    backToView: null as string | null,
    _pendingHighlightTxId: null as number | null,
    _pendingHighlightCssClass: null as Highlight | null,
    _closeAutomations: null as (()=>void) | null,
    _automationRequest: undefined as symbol | undefined,
    transactions: [] as LedgerTransaction[],
    accounts: {} as Record<number,Account>,
    pendingFilter: null as Drilldown | null,  // {category, monthKey} set by AnalyticsView before navigation
    _vt: null as VirtualTable<LedgerTransaction> | null,

    budgetsMap: {}, // added for column matching

    async init() {
        this.applyColSettings();
        // Lazily create VirtualTable
        if (!this._vt) {
            this._vt = window.app.mountLedgerTable('all_operations', this);
        }
        if (window.BankSyncView && typeof window.BankSyncView.ensureSyncButtonsVisibility === 'function') {
            window.BankSyncView.ensureSyncButtonsVisibility();
        }

        // SWR : Rendu instantané si des transactions sont déjà en mémoire de session
        if (this.transactions && this.transactions.length > 0) {
            const accList = this.accounts ? Object.values(this.accounts) : (window.app?.accounts || []);
            this.populateFilterDropdowns(accList, this.transactions);
            this.renderTable(false);
            this.updateMonthNavButtons();
        }

        await this.loadData();
    },

    populateFilterDropdowns(accs: Account[], transactions: LedgerTransaction[]) {
        if (!document.getElementById('historyFilterBar')) return;
        window.app.mountedScreen?.updateHistoryFilters?.(accs || [], transactions || [], window.i18n.lang || 'fr');

        // Populate category multi-select (including uncategorized option if present)
        if (transactions && transactions.length > 0) {
            const hasUncategorized = transactions.some(t => !t.category);
            const categories = [...new Set(transactions.map(t => t.category).filter((c): c is string => !!c))].sort();
            const uncatLabel = (window.i18n && window.i18n.t('uncategorized')) || 'Sans catégorie';
            if (hasUncategorized && !categories.includes(uncatLabel)) {
                categories.unshift(uncatLabel);
            }
            window.app.mountedScreen?.updateCategories?.(categories);
        } else {
            window.app.mountedScreen?.updateCategories?.([]);
        }
    },

    async loadData() {
        try {
            // PERF: Fetch budgets, accounts, and transactions in parallel
            const [budgets, accs, allTx] = await Promise.all([
                API.get<Parameters<typeof transactionBudgetMaps>[0]>('/api/budgets/').catch(e => { console.error('Erreur de chargement des enveloppes', e); return []; }),
                API.get<Account[]>('/api/accounts/'),
                API.get<LedgerTransaction[]>('/api/transactions/?limit=10000')
            ]);

            // Process budgets map
            Object.assign(this, transactionBudgetMaps(budgets));

            // Process accounts
            this.accounts = {};
            this.accountNames = {};
            accs.forEach(a => { this.accounts[a.id] = a; this.accountNames[a.id] = a.name; });

            // Sort by operation date descending (newest first)
            this.transactions = allTx.sort((a, b) => Date.parse(b.date_operation) - Date.parse(a.date_operation));

            // Populate filter dropdowns
            this.populateFilterDropdowns(accs, this.transactions);

            // Apply pending filter from AnalyticsView / OverviewView drilldown
            if (this.pendingFilter) {
                const pf = this.pendingFilter;
                this.pendingFilter = null;

                if (pf.backToView) {
                    this.isDrillDown = true;
                    this.backToView = pf.backToView;
                } else {
                    this.isDrillDown = false;
                    this.backToView = null;
                }

                // Set category filter or budget envelope categories
                if (pf.budgetEnvelopeName) {
                    const budgetCategories = Object.keys(this.categoryToBudgetMap || {}).filter(
                        cat => this.categoryToBudgetMap[cat] === pf.budgetEnvelopeName
                    );
                    if (budgetCategories.length > 0) {
                        window.app.mountedScreen?.setCategories?.(budgetCategories);
                    } else {
                        window.app.mountedScreen?.setCategories?.([pf.budgetEnvelopeName]);
                    }
                } else if (pf.category) {
                    window.app.mountedScreen?.setCategories?.([pf.category]);
                }
                // Set month filter
                if (pf.monthKey) {
                    const monthInput = document.querySelector<HTMLSelectElement>('#historyMonthFilter');
                    if (monthInput) monthInput.value = pf.monthKey;
                }
                // Set type filter
                if (pf.type) {
                    const typeInput = document.querySelector<HTMLSelectElement>('#historyTypeFilter');
                    if (typeInput) typeInput.value = pf.type;
                }
                // Set account filter
                if (pf.accountId) {
                    const accInput = document.querySelector<HTMLSelectElement>('#historyAccountFilter');
                    if (accInput) accInput.value = pf.accountId.toString();
                }
                // Set year or text in search
                if (pf.year) {
                    const searchInput = document.querySelector<HTMLInputElement>('#historySearch');
                    if (searchInput) searchInput.value = String(pf.year);
                }
                if (pf.search) {
                    const searchInput = document.querySelector<HTMLInputElement>('#historySearch');
                    if (searchInput) searchInput.value = pf.search;
                }
            } else {
                this.isDrillDown = false;
                this.backToView = null;
            }

            const backBtn = document.getElementById('btnHistoryBackToAnalytics');
            if (backBtn) {
                const hasBack = !!this.isDrillDown;
                backBtn.classList.toggle('visible', hasBack);
                backBtn.style.display = hasBack ? 'inline-flex' : 'none';
            }

            // Check if we need to highlight a specific transaction (e.g. autopilot or overdraft locate)
            if (this._pendingHighlightTxId) {
                const txId = this._pendingHighlightTxId;
                const cssClass = this._pendingHighlightCssClass || 'highlight-flash';
                this._pendingHighlightTxId = null;
                this._pendingHighlightCssClass = null;

                const targetTx = (this.transactions || []).find(t => String(t.id) === String(txId));
                if (targetTx) {
                    const monthSelect = document.querySelector<HTMLSelectElement>('#historyMonthFilter');
                    const accSelect = document.querySelector<HTMLSelectElement>('#historyAccountFilter');
                    const searchInput = document.querySelector<HTMLInputElement>('#historySearch');
                    const typeSelect = document.querySelector<HTMLSelectElement>('#historyTypeFilter');
                    const attachFilter = document.querySelector<HTMLInputElement>('#historyAttachmentFilter');
                    const unrecFilter = document.querySelector<HTMLInputElement>('#historyUnreconciledFilter');

                    if (searchInput && searchInput.value) {
                        searchInput.value = '';
                    }
                    if (typeSelect && typeSelect.value) {
                        typeSelect.value = '';
                    }
                    if (attachFilter && attachFilter.checked && !targetTx.attachments) {
                        attachFilter.checked = false;
                    }
                    if (unrecFilter && unrecFilter.checked && targetTx.reconciliation_date) {
                        unrecFilter.checked = false;
                    }
                    window.app.mountedScreen?.setCategories?.([]);
                    if (monthSelect && targetTx.date_operation) {
                        const targetMonth = targetTx.date_operation.substring(0, 7);
                        if (monthSelect.value && monthSelect.value !== targetMonth) {
                            monthSelect.value = targetMonth;
                        }
                    }
                    if (accSelect && accSelect.value) {
                        const selAcc = parseInt(accSelect.value);
                        if (targetTx.from_account_id !== selAcc && targetTx.to_account_id !== selAcc) {
                            accSelect.value = '';
                        }
                    }
                }

                if (targetTx) {
                    this.renderTable(false);
                    this.updateMonthNavButtons();
                    // Let VirtualTable finish initial render and geometry calculation
                    setTimeout(() => this.scrollToAndHighlight(txId, cssClass), 150);
                } else {
                    this.renderTable(false);
                    this.updateMonthNavButtons();
                    if (typeof showToast === 'function') {
                        const notFoundMsg = (window.i18n && window.i18n.t('autopilot_target_not_found')) || 'Opération introuvable ou supprimée de la base de données.';
                        showToast(`⚠️ ${notFoundMsg}`, 'warning');
                    }
                }
            } else {
                this.renderTable();
                this.updateMonthNavButtons();
            }
        } catch (e) {
            console.error("Erreur de chargement des opérations", e);
            const tbody = document.getElementById('allOperationsBody');
            if (tbody) {
                const msg = (window.i18n && (window.i18n.t('error_loading') || window.i18n.t('msg_error_generic'))) || 'Erreur de chargement';
                this._vt?.setError(msg);
            }
        }
    },

    applyFilters() {
        this.renderTable(false); // false means don't auto-scroll
    },

    navigateMonthFilter(direction:number) {
        const select = document.querySelector<HTMLSelectElement>('#historyMonthFilter');
        if (!select) return;

        if (!select.value) return;

        const newIndex = select.selectedIndex - direction;

        if (newIndex >= 1 && newIndex < select.options.length) {
            select.selectedIndex = newIndex;
            this.applyFilters();
            this.updateMonthNavButtons();
        }
    },

    updateMonthNavButtons() {
        const select = document.querySelector<HTMLSelectElement>('#historyMonthFilter');
        const prevBtn = document.getElementById('historyMonthPrevBtn');
        const nextBtn = document.getElementById('historyMonthNextBtn');
        if (!select || !prevBtn || !nextBtn) return;

        const val = select.value;
        if (!val) {
            prevBtn.style.display = 'none';
            nextBtn.style.display = 'none';
            return;
        }

        const idx = select.selectedIndex;
        // ◀ (previous month / older) is shown if we can go older (index can increase)
        const showPrev = idx < select.options.length - 1;
        // ▶ (next month / newer) is shown if we can go newer (index can decrease)
        const showNext = idx > 1;

        prevBtn.style.display = showPrev ? 'inline-block' : 'none';
        nextBtn.style.display = showNext ? 'inline-block' : 'none';
    },

    renderTable(autoScroll = true) {
        const tbody = document.getElementById('allOperationsBody');
        if (!tbody) return;

        // Read filters
        const searchInput = document.querySelector<HTMLInputElement>('#historySearch');
        const typeFilter = document.querySelector<HTMLSelectElement>('#historyTypeFilter');
        const accFilter = document.querySelector<HTMLSelectElement>('#historyAccountFilter');

        const q = searchInput ? window.cleanStringForSearch(searchInput.value) : '';
        const tType = typeFilter ? typeFilter.value : '';
        const tAcc = accFilter ? accFilter.value : '';
        const selectedCats = window.app.mountedScreen?.selectedCategories?.() || [];

        // Month filter (YYYY-MM)
        const monthInput = document.querySelector<HTMLSelectElement>('#historyMonthFilter');
        const tMonth = monthInput ? monthInput.value : '';

        const attachFilter = document.querySelector<HTMLInputElement>('#historyAttachmentFilter');
        const tAttach = attachFilter ? attachFilter.checked : false;

        const unrecFilter = document.querySelector<HTMLInputElement>('#historyUnreconciledFilter');
        const unrecChecked = unrecFilter ? unrecFilter.checked : false;

        window.app.mountedScreen?.updateFilterCount?.(tType, tAcc, tMonth, selectedCats.length, unrecChecked,
            tAttach && window.app.config.enable_attachments === 'true');
        let filtered = filterTransactions(this.transactions, {
            view: 'history', query: q, type: tType, categories: selectedCats, withAttachments: tAttach,
            accounts: this.accountNames || {}, budgets: this.budgetsMap || {}, match: window.permissiveMatch,
            account: tAcc ? Number(tAcc) : null, uncategorized: window.i18n.t('uncategorized'),
        });
        if (unrecChecked && window.app.nextPayDate) {
            const nextPayDate = new Date(window.app.nextPayDate);
            const accId = tAcc ? parseInt(tAcc) : null;
            filtered = filtered.filter(tx => {
                if (tx.reconciliation_date) return false;
                const txDate = new Date(tx.date_operation);
                if (txDate > nextPayDate) return false;
                if (accId) {
                    // Pour le compte filtré : sorties nettes (dépenses ou virements émis vers un autre compte)
                    if (tx.from_account_id === accId && tx.to_account_id !== accId) return true;
                    return false;
                }
                // Vue globale tous comptes : dépenses uniquement (sorties du patrimoine)
                if (!tx.from_account_id || tx.to_account_id) return false;
                return true;
            });
        }
        if (tMonth) {
            filtered = filtered.filter(tx => tx.date_operation && tx.date_operation.startsWith(tMonth));
        }

        const today = new Date();
        today.setHours(0,0,0,0);

        window.app.mountedScreen?.updateTotals?.(transactionTotals(filtered, tAcc ? Number(tAcc) : null));

        const index = filtered.findIndex(tx => {
            const date = new Date(tx.date_operation);
            date.setHours(0, 0, 0, 0);
            return date <= today;
        });
        const anchors = index < 0 ? {} : { [filtered[index].id]: 'current-date-row' };
        this._vt?.setData(filtered, { anchors, scrollToIndex: autoScroll ? index : undefined });

        // Fix sticky table headers position
        this._initStickyObserver();
    },

    async toggleSkip(id:number) {
        try {
            const res = await API.post<{action_id:number}>(`/api/transactions/${id}/toggle_skip`);
            await Promise.all([window.app.refreshSidebar(), this.loadData()]);
            showUndoToast(window.i18n.t('toast_tx_updated') || "Opération modifiée", res.action_id, () => this.loadData());
        } catch (e) {
            console.error(e);
            showToast("Erreur lors de la modification", "error");
        }
    },

    async delete(id:number) {
        if (await showInlineConfirm(window.i18n.t('title_confirmation'), window.i18n.t('confirm_delete_operation'))) {
            try {
                const res = await API.del<{action_id:number}>(`/api/transactions/${id}`);
                // PERF: Refresh sidebar and reload data in parallel
                await Promise.all([window.app.refreshSidebar(), this.loadData()]);
                showUndoToast(window.i18n.t('toast_tx_deleted') || "Opération supprimée", res.action_id, () => this.loadData());
            } catch (e) {
                console.error(e);
            }
        }
    },

    scrollToAndHighlight(txId:number, cssClass:Highlight = 'highlight-flash') {
        if (this._vt && !this._vt.reveal(txId, cssClass)) {
            showToast('⚠️ ' + window.i18n.t('autopilot_target_not_found'), 'warning');
        }
    },

    highlightRow(txId:number, cssClass:Highlight = 'highlight-flash') {
        this.scrollToAndHighlight(txId, cssClass);
    },


    async toggleReconciliation(id:number) {
        await reconciliationActions.toggle(id, {
            refreshView: () => this.loadData()
        });
    },

    async openAutomationsModal() {
        this._closeAutomations?.();
        const request = Symbol();
        this._automationRequest = request;
        let cfg = {};
        try {
            cfg = await API.get('/api/config/');
        } catch (err) {
            console.error('[AllOperations] Erreur chargement config automatismes:', err);
            cfg = window.app?.config || {};
        }

        if (this._automationRequest !== request) return;
        const host = document.createElement('div');
        document.body.appendChild(host);
        const close = () => {
            if (!host.isConnected) return;
            screen.unmount();
            host.remove();
            this._closeAutomations = null;
        };
        const screen = mountOperationAutomations(host, {
            config: cfg,
            t: key => window.i18n.t(key),
            history: () => API.get('/api/transactions/autopilot/history?limit=5'),
            close,
            save: async payload => {
                try {
                    await API.post('/api/config/', payload);
                    if (window.app?.config) Object.assign(window.app.config, payload);
                    showToast(window.i18n.t('op_auto_save_success'), 'success');
                    return true;
                } catch (err) {
                    console.error('[AllOperations] Erreur sauvegarde config automatismes:', err);
                    showToast(window.i18n.t('op_auto_save_error'), 'error');
                    return false;
                }
            },
        });
        this._closeAutomations = close;
    },
};
