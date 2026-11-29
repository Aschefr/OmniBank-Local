window.RecurrenceView = Object.assign(window.RecurrenceView || {}, {
    templates: [],
    transactions: [],
    selectedYear: new Date().getFullYear(),
    modifiedRows: new Set(),
    expandedTemplateIds: new Set(),
    
    render() {
        // Venue d'une autre page (le point du Cockpit) : un bouton Retour, comme l'Historique ouvert depuis la Synthèse
        const backTo = (this._pendingFocus && this._pendingFocus.backToView) || null;
        this.backToView = backTo;
        const durationFilter = this.activeDurationFilter || 'all';
        const periodFilter = this.activePeriodFilter || 'all';
        const viewMode = this.currentViewMode || ProfileStorage.get('recurrences_viewMode') || 'table';
        // The content renderer reads currentViewMode: sync it with the restored value (the button state alone was restored before)
        this.currentViewMode = viewMode;
        
        const durationClass = (f) => durationFilter === f ? 'active' : '';
        const periodClass = (f) => periodFilter === f ? 'active' : '';
        const viewClass = (v) => viewMode === v ? 'active' : '';
        
        // Build dynamic frequency badges from user data
        const availableFreqs = this.getAvailableFrequencies();
        const freqBadgesHtml = availableFreqs.map(freq => {
            const label = window.i18n.t('rec_' + freq.toLowerCase()) || freq;
            return `<button class="btn-filter btn-filter-period ${periodClass(freq.toLowerCase())}" onclick="window.RecurrenceView.setPeriodFilter('${freq.toLowerCase()}')" data-filter-period="${freq.toLowerCase()}">${label}</button>`;
        }).join('\n                    ');
        
        return `
            <style>
                .btn-filter {
                    background: var(--bg-base);
                    color: var(--text-muted);
                    border: 1px solid var(--border-color);
                    padding: 5px 12px;
                    border-radius: 20px;
                    font-size: 12px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .btn-filter:hover {
                    background: var(--bg-input);
                    color: var(--text-main);
                }
                .btn-filter.active {
                    color: #ffffff;
                    box-shadow: 0 2px 4px rgba(51, 102, 255, 0.15);
                }
                .btn-filter-duration.active {
                    background: #8b5cf6;
                    border-color: #8b5cf6;
                }
                .btn-filter-period.active {
                    background: var(--accent);
                    border-color: var(--accent);
                }
                .btn-filter-reset.active {
                    background: var(--accent);
                    border-color: var(--accent);
                }
                .filter-separator {
                    width: 1px;
                    height: 24px;
                    background: var(--border-color);
                    margin: 0 4px;
                }
                .btn-view-toggle {
                    padding: 6px 12px;
                    border-radius: 6px;
                    font-size: 13px;
                    font-weight: 600;
                    cursor: pointer;
                    border: none;
                    background: transparent;
                    color: var(--text-muted);
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    transition: all 0.2s;
                }
                .btn-view-toggle.active {
                    background: var(--bg-surface);
                    color: var(--text-main) !important;
                    box-shadow: var(--shadow-sm);
                }
                /* Gantt chart styles */
                .gantt-row {
                    display: grid;
                    grid-template-columns: 240px 1fr;
                    align-items: center;
                    border-bottom: 1px solid var(--border-color);
                    transition: background-color 0.15s;
                    cursor: pointer;
                }
                .gantt-row:hover {
                    background: rgba(99, 102, 241, 0.03);
                }
                .gantt-desc {
                    padding: 10px 12px;
                    font-weight: 600;
                    font-size: 13px;
                    color: var(--text-main);
                }
                .gantt-bar-container {
                    display: grid;
                    grid-template-columns: repeat(12, 1fr);
                    height: 32px;
                    gap: 0;
                    padding: 0 8px;
                }
                .gantt-segment {
                    height: 100%;
                    position: relative;
                    cursor: pointer;
                    transition: filter 0.15s, transform 0.1s;
                    border-right: 1px solid rgba(255,255,255,0.15);
                }
                .gantt-segment:last-child {
                    border-right: none;
                }
                .gantt-segment:hover {
                    filter: brightness(1.15);
                    z-index: 2;
                }
                .gantt-segment-empty {
                    background: transparent;
                    cursor: default;
                }
                .gantt-segment-empty:hover {
                    filter: none;
                }
                .gantt-segment-pending {
                    background: linear-gradient(135deg, rgba(51, 102, 255, 0.55), rgba(51, 102, 255, 0.35));
                }
                .gantt-segment-autoskip {
                    background: linear-gradient(135deg, rgba(139, 92, 246, 0.60), rgba(139, 92, 246, 0.38));
                }
                .gantt-segment-reconciled {
                    background: linear-gradient(135deg, rgba(54, 179, 126, 0.65), rgba(54, 179, 126, 0.40));
                }
                .gantt-segment-review {
                    background: linear-gradient(135deg, rgba(245, 158, 11, 0.75), rgba(245, 158, 11, 0.45));
                    border: 1px dashed rgba(245, 158, 11, 0.85);
                }
                .gantt-segment-skipped {
                    background: repeating-linear-gradient(
                        -45deg,
                        rgba(100, 116, 139, 0.15),
                        rgba(100, 116, 139, 0.15) 3px,
                        rgba(100, 116, 139, 0.30) 3px,
                        rgba(100, 116, 139, 0.30) 6px
                    );
                }
                .gantt-segment-label {
                    position: absolute;
                    inset: 0;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    font-size: 12px;
                    line-height: 1.15;
                    font-weight: 700;
                    color: #fff;
                    text-shadow: 0 1px 2px rgba(0,0,0,0.3);
                    pointer-events: none;
                }
                .gantt-segment-skipped .gantt-segment-label {
                    color: var(--text-muted);
                    text-shadow: none;
                }
                .gantt-header {
                    display: grid;
                    grid-template-columns: 240px 1fr;
                    border-bottom: 2px solid var(--border-color);
                    background: var(--bg-surface);
                    user-select: none;
                    position: sticky;
                    top: var(--sticky-offset, -32px);
                    z-index: 10;
                }
                #recurrencesTableContainer .data-table th {
                    position: sticky;
                    top: var(--sticky-offset, -32px);
                    z-index: 10;
                    background: var(--bg-surface);
                }
                .gantt-header-months {
                    display: grid;
                    grid-template-columns: repeat(12, 1fr);
                    padding: 0 8px;
                }
                .gantt-header-months > div {
                    text-align: center;
                    font-size: 12px;
                    font-weight: 600;
                    color: var(--text-muted);
                    padding: 10px 0;
                }
                /* Popover for segment confirmation */
                .gantt-popover {
                    position: fixed;
                    z-index: 1000;
                    background: var(--bg-surface);
                    border: 1px solid var(--border-color);
                    border-radius: 10px;
                    padding: 14px 16px;
                    box-shadow: 0 8px 24px rgba(0,0,0,0.18);
                    min-width: 220px;
                    max-width: 300px;
                    animation: popoverIn 0.15s ease-out;
                }
                @keyframes popoverIn {
                    from { opacity: 0; transform: translateY(-6px) scale(0.96); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                .gantt-popover-title {
                    font-size: 13px;
                    font-weight: 700;
                    color: var(--text-main);
                    margin-bottom: 6px;
                }
                .gantt-popover-info {
                    font-size: 12px;
                    color: var(--text-muted);
                    margin-bottom: 10px;
                    line-height: 1.5;
                }
                .gantt-popover-actions {
                    display: flex;
                    gap: 8px;
                    justify-content: flex-end;
                }
                .gantt-popover-actions button {
                    padding: 5px 14px;
                    border-radius: 6px;
                    font-size: 12px;
                    font-weight: 600;
                    cursor: pointer;
                    border: 1px solid var(--border-color);
                    transition: all 0.15s;
                }
                .gantt-popover-confirm {
                    background: var(--accent);
                    color: #fff;
                    border-color: var(--accent) !important;
                }
                .gantt-popover-confirm:hover {
                    filter: brightness(1.1);
                }
                .gantt-popover-cancel {
                    background: var(--bg-base);
                    color: var(--text-muted);
                }
                .gantt-popover-cancel:hover {
                    background: var(--bg-input);
                }
                .gantt-popover-item {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    width: 100%;
                    padding: 8px 12px;
                    border: none;
                    background: transparent;
                    color: var(--text-main);
                    font-size: 12px;
                    font-weight: 500;
                    text-align: left;
                    cursor: pointer;
                    border-radius: 6px;
                    transition: background 0.15s;
                }
                .gantt-popover-item:hover {
                    background: var(--bg-input);
                }
                .gantt-popover-item:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                }
                .gantt-scroll-wrapper {
                    overflow-x: auto;
                    -webkit-overflow-scrolling: touch;
                    width: 100%;
                }
                .gantt-header, .gantt-row {
                    min-width: 860px;
                }
                .gantt-mobile-swipe-hint {
                    display: none;
                }
                @media (max-width: 768px) {
                    .gantt-mobile-swipe-hint {
                        display: flex !important;
                        font-size: 12px;
                        color: var(--text-muted);
                        margin-top: 8px;
                        margin-bottom: 4px;
                        align-items: center;
                        gap: 6px;
                    }
                    /* Dense phone layout: 118px sticky description + 12 months of 58px, small type, minimal side padding */
                    .gantt-header, .gantt-row {
                        min-width: 830px !important;
                        grid-template-columns: 118px 1fr !important;
                    }
                    .gantt-desc, .gantt-header > div:first-child {
                        position: sticky !important;
                        left: 0 !important;
                        background: var(--bg-surface) !important;
                        z-index: 5 !important;
                        box-shadow: 3px 0 6px rgba(0, 0, 0, 0.18) !important;
                        width: 118px !important;
                        min-width: 118px !important;
                        max-width: 118px !important;
                        box-sizing: border-box;
                    }
                    .gantt-desc { font-size: 12px !important; padding: 6px 6px !important; line-height: 1.25; }
                    .gantt-desc > div { font-size: 10.5px !important; }
                    .gantt-header-months { padding: 0 2px !important; }
                    .gantt-header-months > div { font-size: 10.5px !important; }
                    .gantt-bar-container { height: 38px !important; padding: 0 2px !important; }
                    .gantt-segment-label { font-size: 10.5px !important; line-height: 1.2; letter-spacing: -0.2px; padding: 0 !important; }
                    .gantt-segment-label * { font-size: 10.5px !important; }
                    .gantt-header > div:first-child {
                        z-index: 12 !important;
                    }
                    .gantt-row:hover .gantt-desc {
                        background: var(--bg-surface) !important;
                    }
                }
            </style>
            <div class="view-header-bar" style="position:relative;top:0;margin-top:0;padding-top:0;display:flex;justify-content:space-between;align-items:center;">
                <div class="view-header-title-group">
                    <h2 class="view-header-title">🔄 <span data-i18n="nav_recurrences">${window.i18n.t('nav_recurrences')}</span></h2>
                    ${backTo ? `<button type="button" class="btn btn-secondary toolbar-btn" style="display:inline-flex; align-items:center; gap:6px; font-size:12.5px; height:34px; border-radius:8px; padding:0 12px; font-weight:600;" onclick="window.RecurrenceView.goBack()" title="${window.i18n.t('btn_back') || 'Retour'}"><span>⬅️</span> <span data-i18n="btn_back">${window.i18n.t('btn_back') || 'Retour'}</span></button>` : ''}
                </div>
                <div>
                    <button class="btn btn-secondary" onclick="window.RecurrenceView.openAutomationsModal()" title="${window.i18n.t('rec_automations_title') || 'Paramètres des automatismes du cycle de vie'}" style="padding: 7px 14px; border-radius: 8px; font-weight: 600; display: inline-flex; align-items: center; gap: 8px;">
                        <span>⚙️</span> <span data-i18n="rec_automations_btn">${window.i18n.t('rec_automations_btn') || 'Automatismes'}</span>
                    </button>
                </div>
            </div>
            
            <div class="rec-filter-bar" style="display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; background: var(--bg-surface); padding: 12px 20px; border-radius: 12px; border: 1px solid var(--border-color);">
                <!-- Left: Combinable Filters (Duration + Period) -->
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <button class="btn-filter btn-filter-reset ${(durationFilter === 'all' && periodFilter === 'all') ? 'active' : ''}" onclick="window.RecurrenceView.resetAllFilters()" data-i18n="rec_filter_all">${window.i18n.t('rec_filter_all')}</button>
                    
                    <div class="filter-separator"></div>
                    
                    <button class="btn-filter btn-filter-duration ${durationClass('unlimited')}" onclick="window.RecurrenceView.setDurationFilter('unlimited')" data-filter-duration="unlimited" data-i18n="rec_filter_unlimited">${window.i18n.t('rec_filter_unlimited')}</button>
                    <button class="btn-filter btn-filter-duration ${durationClass('limited')}" onclick="window.RecurrenceView.setDurationFilter('limited')" data-filter-duration="limited" data-i18n="rec_filter_limited">${window.i18n.t('rec_filter_limited')}</button>
                    
                    <div class="filter-separator"></div>
                    
                    ${freqBadgesHtml}
                </div>
                <!-- Right: Text Search + View switcher -->
                <div class="rec-search-wrapper" style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                    <input type="text" id="recurrenceSearch" class="inline-input" data-i18n-placeholder="ph_search_recurrence" placeholder="${window.i18n.t('ph_search_recurrence')}" style="min-width: 140px; flex: 1; margin: 0;" oninput="window.RecurrenceView.applyFilter()">
                    
                    <!-- View Toggle Buttons -->
                    <div style="display: flex; background: var(--bg-base); padding: 3px; border-radius: 8px; border: 1px solid var(--border-color);">
                        <button id="viewModeTable" class="btn-view-toggle ${viewClass('table')}" onclick="window.RecurrenceView.setViewMode('table')">
                            <span>📋</span> <span data-i18n="rec_view_table">${window.i18n.t('rec_view_table')}</span>
                        </button>
                        <button id="viewModeTimeline" class="btn-view-toggle ${viewClass('timeline')}" onclick="window.RecurrenceView.setViewMode('timeline')">
                            <span>📅</span> <span data-i18n="rec_view_timeline">${window.i18n.t('rec_view_timeline')}</span>
                        </button>
                    </div>
                </div>
            </div>
            
            <div class="recurrences-main-card" style="background: var(--bg-surface); padding: 24px; border-radius: 16px; margin-top: 20px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm);">
                <div style="display: flex; gap: 15px; align-items: center; justify-content: center; margin-bottom: 24px;">
                    <button class="btn btn-secondary" style="padding: 6px 16px; border-radius: 8px; font-weight: 600;" onclick="window.RecurrenceView.changeYear(-1)">&lt;</button>
                    <h3 style="margin: 0; width: 100px; text-align: center; font-size: 26px; font-weight: 700; color: var(--text-main);" id="recYearDisplay">${this.selectedYear}</h3>
                    <button class="btn btn-secondary" style="padding: 6px 16px; border-radius: 8px; font-weight: 600;" onclick="window.RecurrenceView.changeYear(1)">&gt;</button>
                </div>

                <!-- Global Recurrence Indicators -->
                <div id="recurrenceStatsGrid" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-bottom: 28px;">
                </div>
                
                <div id="recurrencesTableContainer" style="margin-top: 20px; position: relative;">
                    <!-- Table rendered dynamically -->
                </div>
            </div>
        `;
    },

    goBack() {
        const v = this.backToView || 'overview';
        this.backToView = null;
        window.app.loadView(v);
    },

    async init() {
        this.selectedYear = new Date().getFullYear();
        this.modifiedRows.clear();
        this.expandedTemplateIds.clear();
        this.sortBy = ProfileStorage.get('recurrences_sortBy') || 'description';
        this.sortOrder = ProfileStorage.get('recurrences_sortOrder') || 'asc';
        this.activeDurationFilter = ProfileStorage.get('recurrences_durationFilter') || 'all';
        this.activePeriodFilter = ProfileStorage.get('recurrences_periodFilter') || 'all';

        // Venue du Cockpit (échéances en retard ou en attente de saut) : leur année, leurs récurrences dépliées
        const focus = this._pendingFocus;
        this._pendingFocus = null;
        if (focus) {
            this.selectedYear = focus.year;
            const yearDisplay = document.getElementById('recYearDisplay');
            if (yearDisplay) yearDisplay.textContent = this.selectedYear;
            (focus.templateIds || []).forEach(id => this.expandedTemplateIds.add(id));
            this._pendingHighlightTemplateId = (focus.templateIds || [])[0];
            this._pendingFlashTxIds = focus.txIds || [];
        }

        // SWR : Rendu instantané si des récurrences sont déjà en mémoire de session (0 ms)
        // (pas avec une mise en évidence : le rendu suivant l'effacerait)
        if (!focus && this.templates && this.templates.length > 0 && this.allTransactions && this.allTransactions.length > 0) {
            this._computeAndRender(this.allTransactions);
        }

        await this.loadData();
    },

    async loadData() {
        try {
            const [templates, categories, allTx, config] = await Promise.all([
                API.get('/api/recurrences/?include_closed=true'),
                API.get('/api/categories/'),
                API.get('/api/transactions/?has_recurrence=true&limit=5000'),
                (window.app && window.app.config) ? window.app.config : API.get('/api/config/').catch(() => ({}))
            ]);

            this.templates = templates || [];
            this.categories = categories || [];
            this.allTransactions = allTx || [];
            this.config = config || {};

            this._computeAndRender(this.allTransactions);
        } catch (e) {
            console.error("Failed to load recurrences data", e);
        }
    },

    _computeAndRender(allTx) {
        if (!this.templates) return;

        // If a template is pending highlight, ensure correct year is selected
        if (this._pendingHighlightTemplateId) {
            const targetTx = (allTx || []).filter(tx => String(tx.recurrence_id) === String(this._pendingHighlightTemplateId) && tx.date_operation);
            if (targetTx.length > 0) {
                const txYears = targetTx.map(tx => parseInt(tx.date_operation.substring(0, 4))).filter(y => !isNaN(y));
                if (txYears.length > 0 && !txYears.includes(this.selectedYear)) {
                    this.selectedYear = txYears[txYears.length - 1];
                    const yearDisplay = document.getElementById('recYearDisplay');
                    if (yearDisplay) yearDisplay.textContent = this.selectedYear;
                }
            }
        }

        const activeTemplateIds = new Set(
            allTx.filter(tx => tx.date_operation && parseInt(tx.date_operation.substring(0, 4)) === this.selectedYear && tx.recurrence_id != null)
                 .map(tx => tx.recurrence_id)
        );
        
        const displayTemplates = this.templates.filter(t => 
            activeTemplateIds.has(t.id) || (this._pendingHighlightTemplateId && String(t.id) === String(this._pendingHighlightTemplateId))
        );

        let grandTotalAnnual = 0;
        let totalReconciledCount = 0;
        let totalInstancesCount = 0;

        displayTemplates.forEach(t => {
            const templateTx = (allTx || []).filter(tx => 
                tx.recurrence_id == t.id && 
                tx.date_operation && parseInt(tx.date_operation.substring(0, 4)) === this.selectedYear
            );
            t.totalAnnualAmount = templateTx.reduce((sum, tx) => sum + tx.amount, 0);
            grandTotalAnnual += t.totalAnnualAmount;
            totalInstancesCount += templateTx.length;
            totalReconciledCount += templateTx.filter(tx => tx.reconciliation_date != null || tx.is_skipped === true).length;

            const reconciledTx = (allTx || [])
                .filter(tx => tx.recurrence_id == t.id && 
                              tx.reconciliation_date != null &&
                              tx.date_operation &&
                              parseInt(tx.date_operation.substring(0, 4)) <= this.selectedYear)
                .sort((a, b) => b.date_operation.localeCompare(a.date_operation));
            t.displayAmount = reconciledTx.length > 0 ? reconciledTx[0].amount : t.amount;

            const reconciledCount = templateTx.filter(tx => tx.reconciliation_date != null || tx.is_skipped === true).length;
            const totalCount = templateTx.length;
            t.progressPct = totalCount > 0 ? Math.round((reconciledCount / totalCount) * 100) : 0;
            t.reconciledCount = reconciledCount;
            t.totalCount = totalCount;
        });

        const monthlyAverage = grandTotalAnnual / 12;
        const activeCount = displayTemplates.length;
        const reconciliationRate = totalInstancesCount > 0 ? Math.round((totalReconciledCount / totalInstancesCount) * 100) : 0;

        const statsGrid = document.getElementById('recurrenceStatsGrid');
        if (statsGrid) {
            statsGrid.innerHTML = `
                <div class="stat-box" style="margin-bottom: 0; background: var(--bg-base); border: 1px solid var(--border-color); border-radius: 12px; padding: 16px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column;">
                    <span class="stat-label" style="font-size: 12px; color: var(--text-muted); font-weight: 500;" data-i18n="rec_stat_total_annual">${window.i18n.t('rec_stat_total_annual')}</span>
                    <strong class="privacy-blur" style="font-size: 20px; font-weight: 700; color: var(--text-main); margin-top: 4px;">${formatCurrency(grandTotalAnnual)}</strong>
                </div>
                <div class="stat-box" style="margin-bottom: 0; background: var(--bg-base); border: 1px solid var(--border-color); border-radius: 12px; padding: 16px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column;">
                    <span class="stat-label" style="font-size: 12px; color: var(--text-muted); font-weight: 500;" data-i18n="rec_stat_monthly_average">${window.i18n.t('rec_stat_monthly_average')}</span>
                    <strong class="privacy-blur" style="font-size: 20px; font-weight: 700; color: var(--text-main); margin-top: 4px;">${formatCurrency(monthlyAverage)}</strong>
                </div>
                <div class="stat-box" style="margin-bottom: 0; background: var(--bg-base); border: 1px solid var(--border-color); border-radius: 12px; padding: 16px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column;">
                    <span class="stat-label" style="font-size: 12px; color: var(--text-muted); font-weight: 500;" data-i18n="rec_stat_active_count">${window.i18n.t('rec_stat_active_count')}</span>
                    <strong style="font-size: 20px; font-weight: 700; color: var(--text-main); margin-top: 4px;">${activeCount}</strong>
                </div>
                <div class="stat-box" style="margin-bottom: 0; background: var(--bg-base); border: 1px solid var(--border-color); border-radius: 12px; padding: 16px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column;">
                    <span class="stat-label" style="font-size: 12px; color: var(--text-muted); font-weight: 500;" data-i18n="rec_stat_reconciliation">${window.i18n.t('rec_stat_reconciliation')}</span>
                    <strong style="font-size: 20px; font-weight: 700; color: var(--accent); margin-top: 4px;">${reconciliationRate}% <span style="font-size: 12px; font-weight: 500; color: var(--text-muted);">(${totalReconciledCount}/${totalInstancesCount})</span></strong>
                </div>
            `;
        }
        
        this.lastDisplayTemplates = displayTemplates;
        this._renderDynamicFrequencyBadges();
        this.renderMainContent();
    },
    
    getFilteredTemplates() {
        const templates = this.lastDisplayTemplates || [];
        const q = window.cleanStringForSearch(document.getElementById('recurrenceSearch')?.value || '');
        const durationFilter = this.activeDurationFilter || 'all';
        const periodFilter = this.activePeriodFilter || 'all';
        
        return templates.filter(t => {
            // Duration filter (independent axis)
            if (durationFilter === 'unlimited' && t.max_occurrences) return false;
            if (durationFilter === 'limited' && !t.max_occurrences) return false;
            
            // Period/frequency filter (independent axis)
            if (periodFilter !== 'all' && t.frequency.toLowerCase() !== periodFilter) return false;
            
            // Text search
            if (q) {
                const fields = [
                    t.description,
                    t.category,
                    t.frequency,
                    t.displayAmount != null ? t.displayAmount.toString() : '',
                    t.displayAmount != null ? t.displayAmount.toFixed(2) : ''
                ];
                if (!window.permissiveMatch(fields, q)) {
                    return false;
                }
            }
            return true;
        });
    },

    renderMainContent() {
        const tableContainer = document.getElementById('recurrencesTableContainer');
        if (!tableContainer) return;
        
        const filteredTemplates = this.getFilteredTemplates();
        
        if (filteredTemplates.length === 0) {
            const emptyMsg = (window.i18n.t('msg_no_recurrences_configured_year') || 'No recurring operations planned for {year}').replace('{year}', this.selectedYear);
            tableContainer.innerHTML = `<div style="text-align: center; padding: 40px; color: var(--text-muted); font-size: 16px;">${emptyMsg}</div>`;
            return;
        }

        const sortBy = this.sortBy || 'description';
        const sortOrder = this.sortOrder || 'asc';
        
        filteredTemplates.sort((a, b) => {
            let valA, valB;
            if (sortBy === 'description') {
                valA = a.description || '';
                valB = b.description || '';
                return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
            } else if (sortBy === 'category') {
                valA = a.category || '';
                valB = b.category || '';
                return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
            } else if (sortBy === 'frequency') {
                valA = a.frequency || '';
                valB = b.frequency || '';
                return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
            } else if (sortBy === 'day') {
                valA = a.day_of_month || 1;
                valB = b.day_of_month || 1;
                return sortOrder === 'asc' ? valA - valB : valB - valA;
            } else if (sortBy === 'progress') {
                valA = a.progressPct || 0;
                valB = b.progressPct || 0;
                return sortOrder === 'asc' ? valA - valB : valB - valA;
            } else if (sortBy === 'amount') {
                valA = a.displayAmount || 0;
                valB = b.displayAmount || 0;
                return sortOrder === 'asc' ? valA - valB : valB - valA;
            } else if (sortBy === 'annual_total') {
                valA = a.totalAnnualAmount || 0;
                valB = b.totalAnnualAmount || 0;
                return sortOrder === 'asc' ? valA - valB : valB - valA;
            } else if (sortBy === 'status') {
                valA = a.is_closed ? 1 : 0;
                valB = b.is_closed ? 1 : 0;
                return sortOrder === 'asc' ? valA - valB : valB - valA;
            }
            return 0;
        });

        if (this.currentViewMode === 'timeline') {
            this.renderTimelineView(tableContainer, filteredTemplates);
        } else {
            this.renderTableView(tableContainer, filteredTemplates);
        }

        // Header that stays visible while the list scrolls
        if (this._floatCleanup) this._floatCleanup();
        const isTimeline = this.currentViewMode === 'timeline';
        const box = tableContainer.querySelector(isTimeline ? '.gantt-scroll-wrapper' : '.table-responsive');
        const head = tableContainer.querySelector(isTimeline ? '.gantt-header' : 'thead');
        this._floatCleanup = (box && head && window.FloatingHeaders)
            ? window.FloatingHeaders.attach([{ card: tableContainer, box, head }])
            : null;

        // Check if there is a pending template to highlight
        if (this._pendingHighlightTemplateId) {
            const tid = this._pendingHighlightTemplateId;
            this._pendingHighlightTemplateId = null;
            requestAnimationFrame(() => this.scrollToAndHighlightTemplate(tid));
        }
        if (this._pendingFlashTxIds) {
            const txIds = this._pendingFlashTxIds;
            this._pendingFlashTxIds = null;
            // Après le défilement vers la récurrence : la première échéance visée au centre, liste de détail comprise
            setTimeout(() => {
                const rows = txIds
                    .map(id => document.getElementById(`rec_date_${id}`)?.closest('.rec-instance-row'))
                    .filter(Boolean);
                if (rows.length) rows[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
                rows.forEach(row => {
                    row.classList.remove('highlight-flash');
                    void row.offsetWidth;
                    row.classList.add('highlight-flash');
                });
            }, 900);
        }

        // Dynamically compute the sticky offset so headers stick flush at the scroll viewport top
        requestAnimationFrame(() => {
            const main = document.querySelector('.app-main');
            if (main) {
                const padding = parseInt(getComputedStyle(main).paddingTop, 10) || 0;
                tableContainer.style.setProperty('--sticky-offset', `-${padding}px`);
            }
        });
    },

    scrollToAndHighlightTemplate(templateId) {
        if (!templateId) return;

        const highlight = (row) => {
            row.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const main = document.getElementById('mainContent') || document.querySelector('.app-main');
            if (main) {
                const rowRect = row.getBoundingClientRect();
                const mainRect = main.getBoundingClientRect();
                const targetScroll = main.scrollTop + (rowRect.top - mainRect.top) - (main.clientHeight / 2) + (rowRect.height / 2);
                main.scrollTo({ top: targetScroll, behavior: 'smooth' });
            }
            
            const originalBg = row.style.backgroundColor;
            const originalBoxShadow = row.style.boxShadow;
            const cells = row.querySelectorAll('td, .gantt-desc');

            row.style.transition = 'background-color 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease';
            row.style.setProperty('background-color', 'rgba(99, 102, 241, 0.25)', 'important');
            row.style.setProperty('box-shadow', '0 0 0 2px var(--accent), 0 0 20px rgba(99, 102, 241, 0.45)', 'important');
            row.style.setProperty('border-color', 'var(--accent)', 'important');
            cells.forEach(c => {
                c.style.transition = 'background-color 0.3s ease';
                c.style.setProperty('background-color', 'rgba(99, 102, 241, 0.25)', 'important');
            });

            setTimeout(() => {
                row.style.transition = 'background-color 1s ease-out, box-shadow 1s ease-out, border-color 1s ease-out';
                row.style.backgroundColor = originalBg || '';
                row.style.boxShadow = originalBoxShadow || '';
                row.style.borderColor = '';
                cells.forEach(c => {
                    c.style.transition = 'background-color 1s ease-out';
                    c.style.removeProperty('background-color');
                });
                setTimeout(() => {
                    row.style.removeProperty('background-color');
                    row.style.removeProperty('box-shadow');
                    row.style.removeProperty('border-color');
                    row.style.removeProperty('transition');
                    cells.forEach(c => c.style.removeProperty('transition'));
                }, 1100);
            }, 3000);
        };

        const row = document.getElementById(`rec-row-${templateId}`);
        if (row) {
            highlight(row);
        } else {
            setTimeout(() => {
                const r = document.getElementById(`rec-row-${templateId}`);
                if (r) highlight(r);
            }, 250);
        }
    },
    
    async restoreForecastAmount(txId) {
        try {
            const res = await API.post(`/api/recurrences/transactions/${txId}/restore-amount`);
            showToast(window.i18n.t('rec_toast_restored') || 'Montant prévu initial rétabli avec succès', 'success');
            await this.loadData();
        } catch (err) {
            console.error('Erreur lors du rétablissement du montant prévu:', err);
            showToast(err.message || 'Erreur lors du rétablissement', 'error');
        }
    },

    getAutoSkipLimitDate(dateOperationStr, frequency) {
        if (!dateOperationStr) return null;
        const parts = dateOperationStr.split('T')[0].split('-');
        if (parts.length < 3) return null;
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        const d = parseInt(parts[2], 10);

        const freq = (frequency || 'Monthly').toLowerCase();

        if (freq === 'monthly' || freq === 'mensuelle') {
            const nextYear = m === 12 ? y + 1 : y;
            const nextMonth = m === 12 ? 1 : m + 1;
            const nextDay = Math.min(d, 28);
            const limit = new Date(nextYear, nextMonth - 1, nextDay);
            limit.setDate(limit.getDate() + 3);
            return limit;
        } else if (freq === 'weekly' || freq === 'hebdomadaire') {
            const limit = new Date(y, m - 1, d);
            limit.setDate(limit.getDate() + 7 + 3);
            return limit;
        } else if (freq === 'quarterly' || freq === 'trimestrielle') {
            const limit = new Date(y, m - 1, d);
            limit.setDate(limit.getDate() + 90 + 3);
            return limit;
        } else if (freq === 'yearly' || freq === 'annuelle') {
            const limit = new Date(y + 1, m - 1, Math.min(d, 28));
            limit.setDate(limit.getDate() + 3);
            return limit;
        } else {
            const limit = new Date(y, m - 1, d);
            limit.setDate(limit.getDate() + 34);
            return limit;
        }
    },

    getAutoSkipStatus(tx, template) {
        if (!tx || !template) return null;
        const isSkipped = tx.is_skipped === true || tx.is_skipped === 'true';
        const isReconciled = tx.reconciliation_date != null && !isSkipped;
        if (isSkipped || isReconciled) return null;

        // Check if auto-skip automation is enabled in config
        const isAutoSkipEnabled = ((this.config?.auto_skip_unreconciled_recurrences ?? 'false') === 'true');
        if (!isAutoSkipEnabled) return null;

        if (!tx.date_operation) return null;
        const opDateStr = tx.date_operation.split('T')[0];
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const parts = opDateStr.split('-');
        const opDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        opDate.setHours(0, 0, 0, 0);

        // Must be in the past to be considered overdue
        if (opDate >= today) {
            return null;
        }

        const limitDate = this.getAutoSkipLimitDate(opDateStr, template.frequency);
        if (!limitDate) return null;

        const limitDateMidnight = new Date(limitDate);
        limitDateMidnight.setHours(0, 0, 0, 0);

        const dayStr = String(limitDate.getDate()).padStart(2, '0');
        const monthStr = String(limitDate.getMonth() + 1).padStart(2, '0');
        const formattedLimit = `${dayStr}/${monthStr}/${limitDate.getFullYear()}`;
        const shortLimit = `${dayStr}/${monthStr}`;

        if (today < limitDateMidnight) {
            return {
                isPendingSync: false,
                limitDate,
                formattedLimit,
                shortLimit,
                shortBadgeText: window.i18n.tp ? window.i18n.tp('rec_status_auto_skip_monitored', { date: shortLimit }) : `Prévu ${shortLimit}`,
                detailedTip: window.i18n.tp ? window.i18n.tp('rec_status_auto_skip_monitored_tip', { date: formattedLimit }) : `⚙️ Automatisme : Échéance dépassée sous surveillance. Elle sera marquée comme sautée le ${formattedLimit} (si non prélevée et solde bancaire conforme).`,
                popoverText: window.i18n.tp ? window.i18n.tp('rec_popover_automation_skip_scheduled', { date: formattedLimit }) : `Auto-saut programmé le ${formattedLimit} si l'échéance n'est pas débitée et le solde bancaire conforme.`,
                timelineText: window.i18n.tp ? window.i18n.tp('rec_timeline_auto_skip_scheduled', { date: shortLimit }) : `Auto-saut prévu le ${shortLimit}`
            };
        } else {
            return {
                isPendingSync: true,
                limitDate,
                formattedLimit,
                shortLimit,
                shortBadgeText: window.i18n.t('rec_status_auto_skip_pending_sync') || 'Saut en attente',
                detailedTip: window.i18n.t('rec_status_auto_skip_pending_sync_tip') || '⚙️ Automatisme : Délai écoulé. Échéance prête à être sautée lors de la prochaine synchronisation bancaire (sous réserve de solde conforme et sas vide).',
                popoverText: window.i18n.t('rec_popover_automation_skip_ready') || 'Délai écoulé. L\'échéance sera automatiquement sautée dès la prochaine synchronisation bancaire.',
                timelineText: window.i18n.t('rec_timeline_auto_skip_ready') || 'Auto-saut en attente de synchro'
            };
        }
    }
});

// Alias for cross-module compatibility
window.RecurrenceManager = window.RecurrenceView;
