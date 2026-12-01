window.TimelineView = {
    _vt: null,
    currentPeriodIndex: parseInt(ProfileStorage.get('timeline_period_index')) || 0,
    _isFullLoaded: false,
    
    transactions: [],
    budgetsMap: {}, // id -> name, for budget column display
    categoryToBudgetMap: {},
    categories: [],
    _stats: null,

    _applyPendingFilter() {
        if (this.pendingFilter) {
            const pf = this.pendingFilter;
            this.pendingFilter = null;
            if (pf.unreconciledBeforeDate) {
                const check = document.getElementById('timelineUnreconciledFilter');
                if (check) check.checked = true;
            }
        }
    },

    _ensureVT() {
        if (!this._vt) {
            this._vt = window.app.mountLedgerTable('timeline', this);
        }
        return this._vt;
    },

    async init() {
        this.applyColSettings();
        if (window.MobileHeader) window.MobileHeader.bindFilterCount('timelineFilterBar');
        
        const cfg = window.app && window.app.config ? window.app.config : {};
        const isOrgMode = cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true;
        
        const periodSelect = document.getElementById('timelineReconciledPeriod');
        const dateRange = document.getElementById('timelineDateRange');
        
        if (isOrgMode) {
            if (periodSelect) periodSelect.style.display = 'none';
            if (dateRange) dateRange.style.display = 'flex';
            
            const savedStart = ProfileStorage.get('timeline_start_date');
            const savedEnd = ProfileStorage.get('timeline_end_date');
            const startInput = document.getElementById('timelineStartDate');
            const endInput = document.getElementById('timelineEndDate');
            
            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            const pad = (n) => n < 10 ? '0'+n : n;
            const fmtStart = `${startOfMonth.getFullYear()}-${pad(startOfMonth.getMonth()+1)}-${pad(startOfMonth.getDate())}`;
            
            if (startInput) startInput.value = savedStart || fmtStart;
            if (endInput) endInput.value = savedEnd || '';
        } else {
            if (periodSelect) periodSelect.style.display = '';
            if (dateRange) dateRange.style.display = 'none';
            
            const savedPeriod = ProfileStorage.get('timeline_period_filter');
            if (periodSelect) {
                periodSelect.value = savedPeriod || 'current';
            }
            if (!periodSelect || periodSelect.value === 'current') {
                this.currentPeriodIndex = 0;
                ProfileStorage.set('timeline_period_index', 0);
            }
        }

        if (window.BankSyncView && typeof window.BankSyncView.ensureSyncButtonsVisibility === 'function') {
            window.BankSyncView.ensureSyncButtonsVisibility();
        }

        // SWR : Rendu instantané si des transactions sont déjà en mémoire de session
        let didSWR = false;
        if (this.transactions && this.transactions.length > 0) {
            this._applyPendingFilter();
            this._ensureVT();
            if (this.categories && this.categories.length > 0) {
                const catContainer = document.getElementById('timelineCategoryFilter');
                if (catContainer && !catContainer.querySelector('.multi-select-trigger')) {
                    window.MultiSelect.create('timelineCategoryFilter', {
                        allLabel: window.i18n.t('filter_all_categories'),
                        searchPlaceholder: window.i18n.t('ph_search') || 'Search...',
                        onChange: () => window.TimelineView.applyFilters()
                    });
                }
                window.MultiSelect.populate('timelineCategoryFilter', this.categories);
            }
            if (this._stats) {
                this.renderPaycheckWidget(this._stats);
            }
            this.renderTable(true);
            didSWR = true;
        }

        await this.loadData(false, didSWR);
    },

    // Mobile: the period bar is collapsed behind the "Période" button in the header.
    toggleMobilePeriod() {
        const open = ProfileStorage.get('timeline_mobile_period_open') !== '1';
        ProfileStorage.set('timeline_mobile_period_open', open ? '1' : '0');
        window.app.mountedScreen?.setPeriodOpen?.(open);
    },

    renderPaycheckWidget(stats) {
        const app = window.app;
        const screen = app.mountedScreen;
        if (!screen?.updatePeriod) return;
        if (String(app.config?.enable_org_mode) === 'true' || !stats.next_pay_date) {
            screen.updatePeriod(null);
            return;
        }
        const max = this._maxPeriodIndex();
        if (this.currentPeriodIndex > max) {
            this.currentPeriodIndex = 0;
            ProfileStorage.set('timeline_period_index', 0);
        }
        const index = this.currentPeriodIndex;
        screen.updatePeriod(window.OmniBankReact.payPeriodData({
            history: index > 0, skipped: app.isPayValidated || stats.is_pay_validated,
            nextDate: app.nextPayDate || stats.next_pay_date, nextAmount: app.nextPayAmount ?? stats.next_pay_amount,
            validatedDate: app.validatedPayDate, logicalPeriod: stats.logical_period,
            bounds: this._periodBounds(index), historicalPay: app.payHistory?.[index - 1],
            previous: index < max, next: index > 0,
        }));
    },

    savePeriod() {
        const cfg = window.app && window.app.config ? window.app.config : {};
        const isOrgMode = cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true;
        
        if (isOrgMode) {
            const startInput = document.getElementById('timelineStartDate');
            const endInput = document.getElementById('timelineEndDate');
            if (startInput) ProfileStorage.set('timeline_start_date', startInput.value);
            if (endInput) ProfileStorage.set('timeline_end_date', endInput.value);
        } else {
            const select = document.getElementById('timelineReconciledPeriod');
            if (select) {
                ProfileStorage.set('timeline_period_filter', select.value);
                if (select.value === 'current') {
                    this.currentPeriodIndex = 0;
                }
            }
        }
        ProfileStorage.set('timeline_period_index', this.currentPeriodIndex);
    },

    // La période du Journal est celle du serveur, comme le Cockpit et les Budgets : du jour de paie à la veille de
    // la suivante (index 0 = en cours). Après une clôture manuelle, la période en cours part du lendemain de la
    // clôture : null, et l'ancien calcul s'applique.
    _periodBounds(index) {
        const app = window.app || {};
        const sp = (app.payPeriods || [])[index];
        if (!sp || (index === 0 && app.isPayValidated && app.validatedPayDate)) return null;
        const pay = index > 0 ? (app.payHistory || []).find(h => String(h.date || '').slice(0, 10) === sp.start) || null : null;
        return { start: sp.start, end: sp.end, pay };
    },

    _maxPeriodIndex() {
        const app = window.app || {};
        if (app.payPeriods && app.payPeriods.length) return app.payPeriods.length - 1;
        return app.payHistory ? app.payHistory.length : 0;
    },

    navigatePeriod(direction) {
        if (direction === 'current') {
            this.currentPeriodIndex = 0;
        } else if (direction === 'prev') {
            if (this.currentPeriodIndex < this._maxPeriodIndex()) {
                this.currentPeriodIndex++;
            }
        } else if (direction === 'next') {
            if (this.currentPeriodIndex > 0) {
                this.currentPeriodIndex--;
            }
        }
        this.savePeriod();
        this.renderPaycheckWidget({
            next_pay_date: window.app.nextPayDate,
            next_pay_amount: window.app.nextPayAmount,
            is_pay_validated: window.app.isPayValidated
        });
        this.applyFilters();
    },

    getColSettings() {
        return window.OmniBankReact.transactionColumnSettings(window.app.config || {}, ProfileStorage.get('timeline_cols'));
    },

    applyColSettings() {
        window.app.mountedScreen?.updateColumns?.(this.getColSettings());
    },

    async loadData(forceFull = false, preserveScroll = false) {
        try {
            // Determine if windowed query (timeline_window=true: unreconciled + last 120 days) is sufficient
            const cfg = window.app && window.app.config ? window.app.config : {};
            const isOrgMode = cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true;
            const periodSelect = document.getElementById('timelineReconciledPeriod');
            const periodVal = periodSelect ? periodSelect.value : (ProfileStorage.get('timeline_period_filter') || 'current');

            const canUseWindow = !forceFull && !isOrgMode && periodVal !== 'all' && (this.currentPeriodIndex || 0) <= 1;
            const txUrl = canUseWindow 
                ? '/api/transactions/?timeline_window=true&limit=2000'
                : '/api/transactions/?limit=10000';
            this._isFullLoaded = !canUseWindow;

            // PERF: Fetch transactions, budgets, dashboard stats, and categories in parallel
            // Pending bank sync is kicked off concurrently without blocking the main table render
            const pendingSyncPromise = (window.BankSyncView && typeof window.BankSyncView.loadPendingSync === 'function') 
                ? window.BankSyncView.loadPendingSync().catch(e => { console.warn('Failed to load pending bank sync', e); return null; })
                : Promise.resolve(null);

            const [allTransactions, budgets, stats, categoriesList] = await Promise.all([
                API.get(txUrl),
                API.get('/api/budgets/').catch(e => { console.error('Failed to load budgets', e); return []; }),
                API.get('/api/stats/dashboard').catch(e => { console.error('Failed to load paycheck stats', e); return null; }),
                API.get('/api/categories/').catch(e => { return []; })
            ]);
            
            // Keep all transactions, filtering will be done in renderTable
            this.transactions = allTransactions;

            // Populate category multi-select (combining configured categories and loaded transactions)
            const categories = [...new Set([
                ...(categoriesList || []).map(c => typeof c === 'string' ? c : c.name),
                ...this.transactions.map(t => t.category)
            ].filter(Boolean))].sort();
            this.categories = categories;

            const catContainer = document.getElementById('timelineCategoryFilter');
            if (catContainer && !catContainer.querySelector('.multi-select-trigger')) {
                window.MultiSelect.create('timelineCategoryFilter', {
                    allLabel: window.i18n.t('filter_all_categories'),
                    searchPlaceholder: window.i18n.t('ph_search') || 'Search...',
                    onChange: () => window.TimelineView.applyFilters()
                });
            }
            window.MultiSelect.populate('timelineCategoryFilter', categories);

            this._applyPendingFilter();

            // Process budgets map for the budget column
            this.budgetsMap = {};
            this.categoryToBudgetMap = {};
            budgets.forEach(b => {
                this.budgetsMap[b.id] = b.name;
                if (!b.is_project && b.categories) {
                    b.categories.forEach(cat => { this.categoryToBudgetMap[cat] = b.name; });
                }
            });

            // Render paycheck widget from dashboard stats
            if (stats) {
                this._stats = stats;
                this.renderPaycheckWidget(stats);
            }

            this.renderTable(!preserveScroll);

            // When pending bank sync completes in background, refresh the ghost box and mobile pending badge
            pendingSyncPromise.then(() => {
                const ghostContainer = document.getElementById('timelineGhostBox');
                if (ghostContainer && window.BankSyncView && typeof window.BankSyncView.renderGhostBox === 'function') {
                    window.BankSyncView.renderGhostBox(ghostContainer);
                }
            });

            if (this._pendingHighlightTxId) {
                const txId = this._pendingHighlightTxId;
                this._pendingHighlightTxId = null;
                // Use rAF to ensure DOM is painted before highlight
                requestAnimationFrame(() => this.highlightRow(txId));
            }
        } catch (e) {
            console.error("Failed to load timeline", e);
            const tbody = document.getElementById('timelineBody');
            if (tbody) {
                const msg = (window.i18n && (window.i18n.t('error_loading') || window.i18n.t('msg_error_generic'))) || 'Erreur de chargement';
                this._ensureVT().setError(msg);
            }
        }
    },

    async applyFilters() {
        const periodSelect = document.getElementById('timelineReconciledPeriod');
        const periodVal = periodSelect ? periodSelect.value : 'current';
        const cfg = window.app && window.app.config ? window.app.config : {};
        const isOrgMode = cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true;

        if (!this._isFullLoaded && (isOrgMode || periodVal === 'all' || (this.currentPeriodIndex || 0) > 1)) {
            await this.loadData(true);
            return;
        }
        this.renderTable(false); // false means don't auto-scroll
    },

    renderTable(autoScroll = true) {
        const tbody = document.getElementById('timelineBody');
        if (!tbody) return;
        
        // Read filters
        const searchInput = document.getElementById('timelineSearch');
        const typeFilter = document.getElementById('timelineTypeFilter');
        const attachFilter = document.getElementById('timelineAttachmentFilter');
        
        const q = searchInput ? window.cleanStringForSearch(searchInput.value) : '';
        const tType = typeFilter ? typeFilter.value : '';
        const selectedCats = window.MultiSelect.getSelected('timelineCategoryFilter');
        const tAttach = attachFilter ? attachFilter.checked : false;

        // Rendu du bloc d'opérations fantômes bancaires en attente
        if (window.BankSyncView && typeof window.BankSyncView.renderGhostBox === 'function') {
            const ghostContainer = document.getElementById('timelineGhostBox');
            if (ghostContainer) {
                window.BankSyncView.renderGhostBox(ghostContainer);
            }
        }

        const accountNames = q ? Object.fromEntries((window.app.accounts || []).map(a => [a.id, a.name])) : {};
        let filtered = window.OmniBankReact.filterTransactions(this.transactions, {
            view: 'timeline', query: q, type: tType, categories: selectedCats, withAttachments: tAttach,
            accounts: accountNames, budgets: this.budgetsMap || {}, match: window.permissiveMatch,
        });

        const unrecFilter = document.getElementById('timelineUnreconciledFilter');
        const unrecChecked = unrecFilter ? unrecFilter.checked : false;
        
        const cfg = window.app && window.app.config ? window.app.config : {};
        const isOrgMode = cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true;
        
        let startDateStr = '';
        let endDateStr = '';

        if (isOrgMode) {
            const startInput = document.getElementById('timelineStartDate');
            const endInput = document.getElementById('timelineEndDate');
            startDateStr = startInput ? startInput.value : '';
            endDateStr = endInput ? endInput.value : '';
        } else {
            const periodFilter = document.getElementById('timelineReconciledPeriod');
            const periodValue = periodFilter ? periodFilter.value : 'current';
            
            let baseStartDateStr = '';

            const isHistory = this.currentPeriodIndex > 0;
            const bounds = this._periodBounds(this.currentPeriodIndex);
            if (bounds) {
                baseStartDateStr = bounds.start;
                if (isHistory) endDateStr = bounds.end;
            } else if (isHistory) {
                const hIndex = this.currentPeriodIndex - 1;
                const historyItem = window.app.payHistory[hIndex];
                endDateStr = historyItem.date;
                
                if (historyItem.validated_pay_date) {
                    const d = new Date(historyItem.validated_pay_date);
                    d.setDate(d.getDate() + 1);
                    baseStartDateStr = d.toISOString().split('T')[0];
                } else if (historyItem.logical_period) {
                    const parts = historyItem.logical_period.split('-');
                    const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, 1);
                    baseStartDateStr = d.toISOString().split('T')[0];
                }
            } else {
                if (window.app.isPayValidated && window.app.validatedPayDate) {
                    const d = new Date(window.app.validatedPayDate);
                    d.setDate(d.getDate() + 1);
                    baseStartDateStr = d.toISOString().split('T')[0];
                } else if (window.app.payHistory && window.app.payHistory.length > 0) {
                    const detectedHistory = window.app.payHistory.filter(h => !h.is_override && !h.is_placeholder);
                    const sortedHistory = [...detectedHistory].sort((a, b) => new Date(b.date) - new Date(a.date));
                    if (sortedHistory.length > 0) {
                        const d = new Date(sortedHistory[0].date);
                        d.setDate(d.getDate() + 1);
                        baseStartDateStr = d.toISOString().split('T')[0];
                    }
                }
                
                if (!baseStartDateStr) {
                    if (window.app.validatedPayDate) {
                        const d = new Date(window.app.validatedPayDate);
                        d.setDate(d.getDate() + 1);
                        baseStartDateStr = d.toISOString().split('T')[0];
                    } else if (window.app.payPeriod) {
                        const parts = window.app.payPeriod.split('-');
                        if (parts.length === 2) {
                            baseStartDateStr = `${parts[0]}-${parts[1]}-01`;
                        }
                    }
                }
            }
            
            if (!baseStartDateStr) {
                const now = new Date();
                const pad = (n) => n < 10 ? '0'+n : n;
                baseStartDateStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-01`;
            }
            
            if (periodValue !== 'all') {
                const baseDateObj = new Date(baseStartDateStr);
                if (periodValue === 'plus_5') {
                    baseDateObj.setDate(baseDateObj.getDate() - 5);
                } else if (periodValue === 'plus_15') {
                    baseDateObj.setDate(baseDateObj.getDate() - 15);
                } else if (periodValue === 'plus_30') {
                    baseDateObj.setDate(baseDateObj.getDate() - 30);
                }
                const pad = (n) => n < 10 ? '0'+n : n;
                startDateStr = `${baseDateObj.getFullYear()}-${pad(baseDateObj.getMonth()+1)}-${pad(baseDateObj.getDate())}`;
            }
        }
        
        if (!isOrgMode) {
            let oldest = '';
            if (startDateStr && !this.currentPeriodIndex && window.app.nextPayDate) {
                const limit = new Date(startDateStr);
                const payDate = new Date(window.app.nextPayDate);
                const earliest = filtered.reduce((min, tx) => {
                    if (tx.reconciliation_date) return min;
                    const date = new Date(tx.date_operation);
                    return date < min && date <= payDate ? date : min;
                }, limit);
                if (earliest < limit) {
                    const pad = n => String(n).padStart(2, '0');
                    oldest = `${earliest.getFullYear()}-${pad(earliest.getMonth()+1)}-${pad(earliest.getDate())}`;
                }
            }
            window.app.mountedScreen?.updatePeriodWindow?.(startDateStr, oldest);
        }

        if (unrecChecked && !isOrgMode && window.app.nextPayDate) {
            const nextPayDate = new Date(window.app.nextPayDate);
            filtered = filtered.filter(tx => {
                if (tx.reconciliation_date) return false;
                const txDate = new Date(tx.date_operation);
                if (txDate > nextPayDate) return false;
                if (!tx.from_account_id || tx.to_account_id) return false; // Basic proxy for expense
                return true;
            });
        }

        // Split into unreconciled and reconciled (skipped operations are resolved and belong to past/reconciled section)
        let unreconciled = filtered.filter(tx => !tx.reconciliation_date && !tx.is_skipped);
        let reconciled = filtered.filter(tx => tx.reconciliation_date || tx.is_skipped);
        
        // Hide unreconciled transactions strictly AFTER next pay date
        if (!isOrgMode && window.app.nextPayDate) {
            if (this.currentPeriodIndex > 0) {
                unreconciled = []; // Hide all unreconciled if viewing history
            } else {
                const nextPayDate = new Date(window.app.nextPayDate);
                const current = this._periodBounds(0);
                unreconciled = unreconciled.filter(tx => {
                    if (current) return String(tx.date_operation || '').slice(0, 10) <= current.end;
                    const txDate = new Date(tx.date_operation);
                    return txDate <= nextPayDate;
                });
            }
        }
        
        // Filter reconciled transactions based on start and end dates
        reconciled = reconciled.filter(tx => {
            if (!startDateStr && !endDateStr) return true;
            
            // Lexicographical comparison works for YYYY-MM-DD format
            const txDateStr = tx.date_operation ? tx.date_operation.substring(0, 10) : '';
            if (!txDateStr) return true;
            
            if (startDateStr && txDateStr < startDateStr) return false;
            if (endDateStr && txDateStr > endDateStr) return false;
            
            return true;
        });

        // Sort Unreconciled: furthest future to closest (descending date)
        unreconciled.sort((a, b) => new Date(b.date_operation) - new Date(a.date_operation));

        // Sort Reconciled: most recent to oldest (descending date)
        reconciled.sort((a, b) => new Date(b.date_operation) - new Date(a.date_operation));

        const rows = [...unreconciled, ...reconciled];
        const anchors = {};
        if (unreconciled.length) anchors[unreconciled.at(-1).id] = 'oldest-unreconciled';
        if (reconciled.length) anchors[reconciled[0].id] = 'first-reconciled';
        this._ensureVT().setData(rows, { anchors, scrollToIndex: autoScroll ? Math.max(0, unreconciled.length - 1) : undefined });

        // Fix sticky headers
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
        const header = document.getElementById('timelineHeader');
        const table = document.querySelector('.data-table');
        if (!header || !table) return;

        // Set initial value
        const update = () => {
            // Lire le `top` CSS réel (négatif) pour compenser correctement (desktop: -32px, mobile: -12px)
            const topOffset = parseFloat(getComputedStyle(header).top) || 0;
            const offset = header.offsetHeight + topOffset;
            table.style.setProperty('--sticky-top', Math.max(0, Math.floor(offset) - 2) + 'px');
        };
        update();

        // Watch for header size changes (filter wrapping, viewport resize)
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
        // PERF: UI Optimiste — feedback visuel immédiat avant la réponse API
        const row = document.querySelector(`tr[data-tx-id="${id}"]`);
        if (row) row.style.opacity = '0.5';
        try {
            const res = await API.post(`/api/transactions/${id}/toggle_skip`);
            if (row) row.style.opacity = '';
            this._pendingHighlightTxId = id;
            showUndoToast(window.i18n.t('toast_tx_updated') || "Opération modifiée", res.action_id, () => this.loadData());
            // PERF: Refresh en arrière-plan, non-bloquant
            Promise.all([window.app.refreshSidebar(), this.loadData()]).catch(e => console.error('[Timeline] Erreur refresh arrière-plan:', e));
        } catch (e) {
            if (row) row.style.opacity = '';
            console.error(e);
            showToast("Erreur lors de la modification", "error");
        }
    },

    async toggleReconciliation(id) {
        this._pendingHighlightTxId = id;
        await window.ReconciliationActions.toggle(id, {
            rowSelector: `tr[data-tx-id="${id}"]`,
            refreshView: () => this.loadData()
        });
    },

    async delete(id) {
        if (await showInlineConfirm(window.i18n.t('title_confirmation'), window.i18n.t('confirm_delete_operation'))) {
            // PERF: UI Optimiste — masquer la ligne immédiatement
            const row = document.querySelector(`tr[data-tx-id="${id}"]`);
            if (row) {
                row.style.transition = 'opacity 0.2s, transform 0.2s';
                row.style.opacity = '0';
                row.style.transform = 'translateX(-20px)';
            }
            try {
                const res = await API.del(`/api/transactions/${id}`);
                showUndoToast(window.i18n.t('toast_tx_deleted') || "Opération supprimée", res.action_id, () => this.loadData());
                // PERF: Refresh en arrière-plan, non-bloquant
                Promise.all([window.app.refreshSidebar(), this.loadData()]).catch(e => console.error('[Timeline] Erreur refresh arrière-plan:', e));
            } catch (e) {
                // Rollback: restaurer la ligne
                if (row) { row.style.opacity = ''; row.style.transform = ''; }
                console.error(e);
            }
        }
    },

    
    showAddRow() {
        if (window.FormView) window.FormView.open();
    },

    scrollToAndHighlight(txId) {
        // Legacy entry point — just delegates
        this.highlightRow(txId);
    },

    highlightRow(txId) {
        this._vt?.reveal(txId, 'timeline');
    },

    async _openAttachment(attachments) {
        // Plusieurs fichiers : le trombone ouvre le premier, la fiche de l'opération les liste tous
        await API.openFile(attachments.split(',')[0]);
    },

    openAutomationsModal() {
        if (window.AllOperationsView && typeof window.AllOperationsView.openAutomationsModal === 'function') {
            window.AllOperationsView.openAutomationsModal();
        }
    }
};
