window.AllOperationsView = {
    transactions: [],
    accounts: {},
    pendingFilter: null,  // {category, monthKey} set by AnalyticsView before navigation
    _vt: null,

    budgetsMap: {}, // added for column matching

    async init() {
        this.applyColSettings();
        if (window.MobileHeader) window.MobileHeader.bindFilterCount('historyFilterBar');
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

    getColSettings() {
        return window.OmniBankReact.transactionColumnSettings(window.app.config || {}, ProfileStorage.get('history_cols'));
    },

    applyColSettings() {
        window.app.mountedScreen?.updateColumns?.(this.getColSettings());
    },

    populateFilterDropdowns(accs, transactions) {
        // Populate account select dropdown
        const accSelect = document.getElementById('historyAccountFilter');
        if (accSelect && accs && accs.length > 0) {
            const currentAccVal = accSelect.value;
            let accHtml = `<option value="" data-i18n="filter_all_accounts">${window.i18n.t('filter_all_accounts') || 'Tous les comptes'}</option>`;
            accs.forEach(a => {
                const icon = a.type && (a.type.toLowerCase().includes('livret') || a.type.toLowerCase().includes('epargne') || a.type.toLowerCase().includes('saving')) ? '🏦 ' :
                            (a.type && (a.type.toLowerCase().includes('prêt') || a.type.toLowerCase().includes('pret') || a.type.toLowerCase().includes('emprunt') || a.type.toLowerCase().includes('loan')) ? '📑 ' : '💳 ');
                accHtml += `<option value="${a.id}">${icon}${window.escapeHtml(a.name)}</option>`;
            });
            accSelect.innerHTML = accHtml;
            if (currentAccVal) {
                accSelect.value = currentAccVal;
            }
        }

        // Populate category multi-select (including uncategorized option if present)
        if (transactions && transactions.length > 0) {
            const hasUncategorized = transactions.some(t => !t.category);
            const categories = [...new Set(transactions.map(t => t.category).filter(Boolean))].sort();
            const uncatLabel = (window.i18n && window.i18n.t('uncategorized')) || 'Sans catégorie';
            if (hasUncategorized && !categories.includes(uncatLabel)) {
                categories.unshift(uncatLabel);
            }
            const catContainer = document.getElementById('historyCategoryFilter');
            if (catContainer && !catContainer.querySelector('.multi-select-trigger')) {
                window.MultiSelect.create('historyCategoryFilter', {
                    allLabel: window.i18n.t('filter_all_categories'),
                    searchPlaceholder: window.i18n.t('ph_search') || 'Search...',
                    onChange: () => window.AllOperationsView.applyFilters()
                });
            }
            window.MultiSelect.populate('historyCategoryFilter', categories);

            // Populate month select dropdown dynamically grouped by year
            const monthSelect = document.getElementById('historyMonthFilter');
            if (monthSelect) {
                const uniqueMonths = [...new Set(
                    transactions
                        .map(tx => tx.date_operation ? tx.date_operation.substring(0, 7) : null)
                        .filter(Boolean)
                )].sort().reverse();
                
                // Group by year
                const grouped = {};
                uniqueMonths.forEach(m => {
                    const year = m.split('-')[0];
                    if (!grouped[year]) {
                        grouped[year] = [];
                    }
                    grouped[year].push(m);
                });
                
                let monthHtml = `<option value="" data-i18n="filter_all_months">${window.i18n.t('filter_all_months') || 'Tous les mois'}</option>`;
                
                // Sort years descending and render grouped options
                const sortedYears = Object.keys(grouped).sort().reverse();
                sortedYears.forEach(year => {
                    monthHtml += `<optgroup label="${year}">`;
                    grouped[year].forEach(m => {
                        const parts = m.split('-');
                        const monthIdx = parseInt(parts[1]) - 1;
                        const dateObj = new Date(year, monthIdx, 1);
                        // Only show month name under the year group header
                        const formattedMonth = dateObj.toLocaleDateString(window.i18n.lang || 'fr', { month: 'long' });
                        monthHtml += `<option value="${m}">${formattedMonth}</option>`;
                    });
                    monthHtml += `</optgroup>`;
                });
                
                const currentVal = monthSelect.value;
                monthSelect.innerHTML = monthHtml;
                if (currentVal && uniqueMonths.includes(currentVal)) {
                    monthSelect.value = currentVal;
                }
            }
        }
    },

    async loadData() {
        try {
            // PERF: Fetch budgets, accounts, and transactions in parallel
            const [budgets, accs, allTx] = await Promise.all([
                API.get('/api/budgets/').catch(e => { console.error('Failed to load budgets', e); return []; }),
                API.get('/api/accounts/'),
                API.get('/api/transactions/?limit=10000')
            ]);

            // Process budgets map
            this.budgetsMap = {};
            this.categoryToBudgetMap = {};
            budgets.forEach(b => {
                this.budgetsMap[b.id] = b.name;
                if (!b.is_project && b.categories) {
                    b.categories.forEach(cat => { this.categoryToBudgetMap[cat] = b.name; });
                }
            });

            // Process accounts
            this.accounts = {};
            this.accountNames = {};
            accs.forEach(a => { this.accounts[a.id] = a; this.accountNames[a.id] = a.name; });

            // Sort by operation date descending (newest first)
            this.transactions = allTx.sort((a, b) => new Date(b.date_operation) - new Date(a.date_operation));
            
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
                        window.MultiSelect.setSelected('historyCategoryFilter', budgetCategories);
                    } else {
                        window.MultiSelect.setSelected('historyCategoryFilter', [pf.budgetEnvelopeName]);
                    }
                } else if (pf.category) {
                    window.MultiSelect.setSelected('historyCategoryFilter', [pf.category]);
                }
                // Set month filter
                if (pf.monthKey) {
                    const monthInput = document.getElementById('historyMonthFilter');
                    if (monthInput) monthInput.value = pf.monthKey;
                }
                // Set type filter
                if (pf.type) {
                    const typeInput = document.getElementById('historyTypeFilter');
                    if (typeInput) typeInput.value = pf.type;
                }
                // Set account filter
                if (pf.accountId) {
                    const accInput = document.getElementById('historyAccountFilter');
                    if (accInput) accInput.value = pf.accountId.toString();
                }
                // Set year or text in search
                if (pf.year) {
                    const searchInput = document.getElementById('historySearch');
                    if (searchInput) searchInput.value = pf.year;
                }
                if (pf.search) {
                    const searchInput = document.getElementById('historySearch');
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
                    const monthSelect = document.getElementById('historyMonthFilter');
                    const accSelect = document.getElementById('historyAccountFilter');
                    const searchInput = document.getElementById('historySearch');
                    const typeSelect = document.getElementById('historyTypeFilter');
                    const attachFilter = document.getElementById('historyAttachmentFilter');
                    const unrecFilter = document.getElementById('historyUnreconciledFilter');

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
                    if (window.MultiSelect && typeof window.MultiSelect.reset === 'function') {
                        window.MultiSelect.reset('historyCategoryFilter');
                    }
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
            console.error("Failed to load operations", e);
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

    navigateMonthFilter(direction) {
        const select = document.getElementById('historyMonthFilter');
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
        const select = document.getElementById('historyMonthFilter');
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
        const searchInput = document.getElementById('historySearch');
        const typeFilter = document.getElementById('historyTypeFilter');
        const accFilter = document.getElementById('historyAccountFilter');
        
        const q = searchInput ? window.cleanStringForSearch(searchInput.value) : '';
        const tType = typeFilter ? typeFilter.value : '';
        const tAcc = accFilter ? accFilter.value : '';
        const selectedCats = window.MultiSelect.getSelected('historyCategoryFilter');

        // Month filter (YYYY-MM)
        const monthInput = document.getElementById('historyMonthFilter');
        const tMonth = monthInput ? monthInput.value : '';
        
        const attachFilter = document.getElementById('historyAttachmentFilter');
        const tAttach = attachFilter ? attachFilter.checked : false;
        
        const unrecFilter = document.getElementById('historyUnreconciledFilter');
        const unrecChecked = unrecFilter ? unrecFilter.checked : false;

        let filtered = window.OmniBankReact.filterTransactions(this.transactions, {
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

        window.app.mountedScreen?.updateTotals?.(window.OmniBankReact.transactionTotals(filtered, tAcc ? Number(tAcc) : null));

        const index = filtered.findIndex(tx => {
            const date = new Date(tx.date_operation);
            date.setHours(0, 0, 0, 0);
            return date <= today;
        });
        const anchors = index < 0 ? {} : { [filtered[index].id]: 'current-date-row' };
        this._vt.setData(filtered, { anchors, scrollToIndex: autoScroll ? index : undefined });

        // Fix sticky table headers position
        this._initStickyObserver();
    },

    _stickyObserver: null,
    _initStickyObserver() {
        if (window.innerWidth <= 1024) {
            if (this._stickyObserver) {
                this._stickyObserver.disconnect();
                this._stickyObserver = null;
            }
            return;
        }
        const header = document.getElementById('historyHeader');
        const table = document.querySelector('.data-table');
        if (!header || !table) return;

        const update = () => {
            // Lire le `top` CSS réel (négatif) pour compenser correctement (desktop: -32px, mobile: -12px)
            const topOffset = parseFloat(getComputedStyle(header).top) || 0;
            const offset = header.offsetHeight + topOffset;
            table.style.setProperty('--sticky-top', Math.max(0, Math.floor(offset) - 2) + 'px');
        };
        update();

        if (this._stickyObserver) this._stickyObserver.disconnect();
        this._stickyObserver = new ResizeObserver(update);
        this._stickyObserver.observe(header);
    },

    edit(id) {
        const tx = this.transactions.find(t => t.id === id);
        if (tx && window.FormView) {
            window.FormView.openEdit(tx);
        }
    },

    duplicate(id) {
        const tx = this.transactions.find(t => t.id === id);
        if (tx && window.FormView) {
            window.FormView.openDuplicate(tx);
        }
    },

    async toggleSkip(id) {
        try {
            const res = await API.post(`/api/transactions/${id}/toggle_skip`);
            await Promise.all([window.app.refreshSidebar(), this.loadData()]);
            showUndoToast(window.i18n.t('toast_tx_updated') || "Opération modifiée", res.action_id, () => this.loadData());
        } catch (e) {
            console.error(e);
            showToast("Erreur lors de la modification", "error");
        }
    },

    async delete(id) {
        if (await showInlineConfirm(window.i18n.t('title_confirmation'), window.i18n.t('confirm_delete_operation'))) {
            try {
                const res = await API.del(`/api/transactions/${id}`);
                // PERF: Refresh sidebar and reload data in parallel
                await Promise.all([window.app.refreshSidebar(), this.loadData()]);
                showUndoToast(window.i18n.t('toast_tx_deleted') || "Opération supprimée", res.action_id, () => this.loadData());
            } catch (e) {
                console.error(e);
            }
        }
    },

    scrollToAndHighlight(txId, cssClass = 'highlight-flash') {
        if (this._vt && !this._vt.reveal(txId, cssClass)) {
            showToast('⚠️ ' + window.i18n.t('autopilot_target_not_found'), 'warning');
        }
    },

    highlightRow(txId, cssClass = 'highlight-flash') {
        this.scrollToAndHighlight(txId, cssClass);
    },

    async _openAttachment(attachments) {
        // Plusieurs fichiers : le trombone ouvre le premier, la fiche de l'opération les liste tous
        await API.openFile(attachments.split(',')[0]);
    },

    async toggleReconciliation(id) {
        await window.ReconciliationActions.toggle(id, {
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
        const screen = window.OmniBankReact.mountOperationAutomations(host, {
            config: cfg,
            t: key => window.i18n.t(key),
            history: () => API.get('/api/transactions/autopilot/history?limit=5'),
            close,
            save: async payload => {
                try {
                    await API.post('/api/config/', payload);
                    if (window.app?.config) Object.assign(window.app.config, payload);
                    window.showToast?.(window.i18n.t('op_auto_save_success'), 'success');
                    return true;
                } catch (err) {
                    console.error('[AllOperations] Erreur sauvegarde config automatismes:', err);
                    window.showToast?.(window.i18n.t('op_auto_save_error'), 'error');
                    return false;
                }
            },
        });
        this._closeAutomations = close;
    },
};
