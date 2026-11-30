window.AllOperationsView = {
    transactions: [],
    accounts: {},
    pendingFilter: null,  // {category, monthKey} set by AnalyticsView before navigation
    _vt: null,

    budgetsMap: {}, // added for column matching

    render() {
        const cfg = window.app && window.app.config ? window.app.config : {};
        const attachDisp = cfg.enable_attachments === 'true' ? '' : 'display: none !important;';
        const slipDisp = cfg.enable_check_slips === 'true' ? '' : 'display: none !important;';
        const orgDisp = cfg.enable_org_mode === 'true' ? '' : 'display: none !important;';

        return `
            <style id="historyColsStyle"></style>
            <div id="historyColsModal" class="modal-overlay" style="display: none; z-index: 10000;" onclick="if(event.target===this) this.style.display='none'">
                <div class="modal" style="width: min(440px, calc(100vw - 24px)); padding: 0; overflow: hidden; display: flex; flex-direction: column; max-height: 90vh;">
                    <div class="modal-header">
                        <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:0;">
                            <div class="modal-header-icon-badge">📊</div>
                            <div class="modal-header-info">
                                <h3 class="modal-header-title" data-i18n="btn_columns">${window.i18n.t('btn_columns')}</h3>
                                <div class="modal-header-desc" data-i18n="cols_modal_desc">Affichage des colonnes du tableau</div>
                            </div>
                        </div>
                        <button type="button" class="modal-close-btn" onclick="document.getElementById('historyColsModal').style.display='none'" aria-label="Fermer" title="Fermer">✕</button>
                    </div>
                    <div style="padding: 20px; overflow-y: auto; flex: 1;">
                        <div class="op-form-grid-2" style="display:grid; grid-template-columns: 1fr 1fr; gap:15px;">
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_dateSaisie" onchange="window.AllOperationsView.toggleCol('dateSaisie')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_date_entry')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_date" onchange="window.AllOperationsView.toggleCol('date')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_date_op')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_desc" onchange="window.AllOperationsView.toggleCol('desc')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_description')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_type" onchange="window.AllOperationsView.toggleCol('type')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_type')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_cat" onchange="window.AllOperationsView.toggleCol('cat')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_category')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_amount" onchange="window.AllOperationsView.toggleCol('amount')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_amount')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_recon" onchange="window.AllOperationsView.toggleCol('recon')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_reconciled')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_budget" onchange="window.AllOperationsView.toggleCol('budget')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_envelope')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_depuis" onchange="window.AllOperationsView.toggleCol('depuis')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_from')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_vers" onchange="window.AllOperationsView.toggleCol('vers')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_to')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500;"><input type="checkbox" id="chk_history_col_recurrence" onchange="window.AllOperationsView.toggleCol('recurrence')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_recurrence')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500; ${slipDisp}"><input type="checkbox" id="chk_history_col_slip" onchange="window.AllOperationsView.toggleCol('slip')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_slip')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500; ${attachDisp}"><input type="checkbox" id="chk_history_col_attachments" onchange="window.AllOperationsView.toggleCol('attachments')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_attachments')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500; ${orgDisp}"><input type="checkbox" id="chk_history_col_createdBy" onchange="window.AllOperationsView.toggleCol('createdBy')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_created_by')}</label>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:500; ${orgDisp}"><input type="checkbox" id="chk_history_col_modifiedBy" onchange="window.AllOperationsView.toggleCol('modifiedBy')" style="accent-color: var(--accent); width: 16px; height: 16px;"> ${window.i18n.t('col_modified_by')}</label>
                        </div>
                    </div>
                    <div class="modal-footer-pinned">
                        <button type="button" class="btn btn-primary" style="width: 100%;" onclick="document.getElementById('historyColsModal').style.display='none'" data-i18n="btn_close">${window.i18n.t('btn_close')}</button>
                    </div>
                </div>
            </div>
            <div id="historyHeader" class="view-header-sticky-container">
                <div class="view-header-bar" style="position:static; margin:0; padding:0 0 10px 0;">
                    <div class="view-header-title-group">
                        <h2 class="view-header-title">
                            📋 <span data-i18n="nav_history">${window.i18n.t('nav_history')}</span>
                        </h2>
                        <button id="btnHistoryBackToAnalytics" class="btn btn-secondary toolbar-btn${this.isDrillDown ? ' visible' : ''}" style="${this.isDrillDown ? 'display:inline-flex;' : 'display:none;'} align-items:center; gap:6px; font-size:12.5px; height:34px; border-radius:8px; padding:0 12px; font-weight:600; cursor:pointer;" onclick="const v = window.AllOperationsView.backToView || 'analytics'; window.AllOperationsView.backToView = null; window.app.loadView(v)" title="${window.i18n ? (window.i18n.t('btn_back') || 'Retour') : 'Retour'}">
                            <span>⬅️</span> <span data-i18n="btn_back">${window.i18n ? (window.i18n.t('btn_back') || 'Retour') : 'Retour'}</span>
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm mobile-actions-toggle" onclick="window.MobileHeader.toggleActions(this)" aria-expanded="false" aria-label="${window.i18n.t('label_more_actions') || 'Plus d’actions'}" title="${window.i18n.t('label_more_actions') || 'Plus d’actions'}">⋯</button>
                    </div>
                    <div class="view-header-toolbar">
                        <button class="btn btn-secondary toolbar-btn" onclick="document.getElementById('historyColsModal').style.display='flex'" data-i18n="btn_columns">${window.i18n.t('btn_columns')}</button>
                        <button id="btnImportStatement" class="btn btn-secondary toolbar-btn" onclick="window.ImportWizard.open()">
                            <span>📥</span> <span data-i18n="btn_import_statement">${window.i18n.t('btn_import_statement') || 'Importer un relevé'}</span>
                        </button>
                        <button id="btnHistoryBgSync" class="btn btn-secondary toolbar-btn overview-bank-sync-btn" style="display: none;" onclick="window.BankSyncView ? window.BankSyncView.triggerBackgroundSyncNow() : window.app.loadView('accounts')" data-i18n-title="bank_sync_run_background_tooltip" title="${window.i18n.t('bank_sync_run_background_tooltip') || 'Interroge vos banques connectées en tâche de fond pour récupérer les dernières opérations, détecter les correspondances à rapprocher et actualiser vos soldes sans bloquer l\'interface.'}">
                            <span>⚡</span> <span data-i18n="bank_sync_run_background_btn">${window.i18n.t('bank_sync_run_background_btn') || 'Relever en ligne'}</span>
                        </button>
                        <button id="btnOperationsAutomations" class="btn btn-secondary toolbar-btn" onclick="window.AllOperationsView.openAutomationsModal()" title="${window.i18n.t('op_automations_title') || 'Paramètres des automatismes des opérations'}">
                            <span>⚙️</span> <span data-i18n="op_automations_btn">${window.i18n.t('op_automations_btn') || 'Automatismes'}</span>
                        </button>
                        <button class="btn btn-primary toolbar-btn mobile-fab" onclick="window.TimelineView.showAddRow()" aria-label="${window.i18n.t('btn_add_operation')}" data-i18n="btn_add_operation">${window.i18n.t('btn_add_operation')}</button>
                    </div>
                </div>

                <!-- Dedicated Structured Filter Bar -->
                <div id="historyFilterBar" class="view-filter-bar" style="margin-bottom: 0;">
                    <div class="view-filter-group">
                        <input type="text" id="historySearch" class="inline-input" data-i18n-placeholder="ph_search" placeholder="🔍 Rechercher..." style="min-width: 140px; max-width: 180px; height:36px; font-size:12.5px; padding: 0 10px; border-radius:10px;" oninput="window.AllOperationsView.applyFilters()">
                        <button type="button" class="btn btn-secondary mobile-filters-toggle" onclick="window.MobileHeader.toggleFilters(this)" aria-expanded="false">
                            <span data-i18n="label_filters">${window.i18n.t('label_filters') || 'Filtres'}</span> <span class="mobile-filters-count" hidden>0</span>
                        </button>

                        <div class="filter-pill" style="padding: 0 6px 0 10px;">
                            <span class="filter-pill-label">📅 <span data-i18n="budget_label_period">${window.i18n.t('budget_label_period')}</span></span>
                            <button id="historyMonthPrevBtn" class="btn btn-secondary" style="display:none; padding:0 6px; font-size:11px; height:26px; line-height:1; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-surface); cursor: pointer;" onclick="window.AllOperationsView.navigateMonthFilter(-1)" title="Mois précédent">◀</button>
                            <select id="historyMonthFilter" class="filter-pill-select" style="min-width: 115px;" onchange="window.AllOperationsView.applyFilters(); window.AllOperationsView.updateMonthNavButtons();">
                                <option value="" data-i18n="filter_all_months">${window.i18n.t('filter_all_months') || 'Tous les mois'}</option>
                            </select>
                            <button id="historyMonthNextBtn" class="btn btn-secondary" style="display:none; padding:0 6px; font-size:11px; height:26px; line-height:1; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-surface); cursor: pointer;" onclick="window.AllOperationsView.navigateMonthFilter(1)" title="Mois suivant">▶</button>
                        </div>

                        <div class="filter-pill">
                            <span class="filter-pill-label">🏷️ <span data-i18n="col_type">${window.i18n.t('col_type')}</span></span>
                            <select id="historyTypeFilter" class="filter-pill-select" style="min-width: 110px;" onchange="window.AllOperationsView.applyFilters()">
                                <option value="" data-i18n="filter_all_types">${window.i18n.t('filter_all_types')}</option>
                                <option value="expense_fixed" data-i18n="type_expense_fixed">${window.i18n.t('type_expense_fixed')}</option>
                                <option value="expense_var" data-i18n="type_expense_var">${window.i18n.t('type_expense_var')}</option>
                                <option value="income" data-i18n="type_income">${window.i18n.t('type_income')}</option>
                                <option value="transfer" data-i18n="type_transfer">${window.i18n.t('type_transfer')}</option>
                            </select>
                        </div>

                        <div class="filter-pill">
                            <span class="filter-pill-label">🏦 <span data-i18n="label_account">${window.i18n.t('label_account')}</span></span>
                            <select id="historyAccountFilter" class="filter-pill-select" style="min-width: 120px;" onchange="window.AllOperationsView.applyFilters()">
                                <option value="" data-i18n="filter_all_accounts">${window.i18n.t('filter_all_accounts') || 'Tous les comptes'}</option>
                            </select>
                        </div>

                        <div id="historyCategoryFilter" style="min-width: 120px; max-width: 170px;"></div>
                        <button class="btn btn-secondary" style="padding:0 8px; font-size:13px; border-radius:8px; height:36px; line-height:36px; min-height:36px;" onclick="window.MultiSelect.reset('historyCategoryFilter')" title="${window.i18n.t('filter_reset_categories') || 'Reset categories'}">&#x21BA;</button>
                    </div>

                    <div class="view-filter-toggles">
                        <div class="filter-pill">
                            <label class="filter-pill-toggle">
                                <span data-i18n="filter_unreconciled_before_pay">${window.i18n.t('filter_unreconciled_before_pay')}</span>
                                <span class="toggle-switch" data-i18n-title="tooltip_filter_unreconciled" title="Filtre les dépenses non-rapprochées prévues avant la prochaine paie">
                                    <input type="checkbox" id="historyUnreconciledFilter" onchange="window.AllOperationsView.applyFilters()">
                                    <span class="slider"></span>
                                </span>
                            </label>
                        </div>
                        <div class="filter-pill" style="${attachDisp}">
                            <label class="filter-pill-toggle">
                                <span data-i18n="filter_attachments">📎 ${window.i18n.t('filter_attachments')}</span>
                                <span class="toggle-switch" data-i18n-title="tooltip_filter_attachments" title="Uniquement avec pièces jointes">
                                    <input type="checkbox" id="historyAttachmentFilter" onchange="window.AllOperationsView.applyFilters()">
                                    <span class="slider"></span>
                                </span>
                            </label>
                        </div>
                    </div>
                </div>
            </div>


            <div class="timeline-table-container" style="padding-bottom: 20px;">
                <table class="data-table timeline-table mobile-card-table">
                    <thead>
                        <tr>
                            <th class="col-marker"></th>
                            <th class="col-dateSaisie" data-i18n="col_date_entry">${window.i18n.t('col_date_entry')}</th>
                            <th class="col-date" data-i18n="col_date_op">${window.i18n.t('col_date_op')}</th>
                            <th class="col-desc" data-i18n="col_description">${window.i18n.t('col_description')}</th>
                            <th class="col-type" data-i18n="col_type">${window.i18n.t('col_type')}</th>
                            <th class="col-cat" data-i18n="col_category">${window.i18n.t('col_category')}</th>
                            <th class="col-amount" data-i18n="col_amount">${window.i18n.t('col_amount')}</th>
                            <th class="col-recon" style="text-align: center;" data-i18n="col_reconciled">${window.i18n.t('col_reconciled')}</th>
                            <th class="col-budget" data-i18n="col_envelope">${window.i18n.t('col_envelope')}</th>
                            <th class="col-depuis" data-i18n="col_from">${window.i18n.t('col_from')}</th>
                            <th class="col-vers" data-i18n="col_to">${window.i18n.t('col_to')}</th>
                            <th class="col-recurrence" data-i18n="col_recurrence">${window.i18n.t('col_recurrence')}</th>
                            <th class="col-slip" data-i18n="col_slip">${window.i18n.t('col_slip')}</th>
                            <th class="col-attachments" data-i18n="col_attachments">${window.i18n.t('col_attachments')}</th>
                            <th class="col-createdBy" data-i18n="col_created_by" style="${orgDisp}">${window.i18n.t('col_created_by')}</th>
                            <th class="col-modifiedBy" data-i18n="col_modified_by" style="${orgDisp}">${window.i18n.t('col_modified_by')}</th>
                            <th class="col-actions" style="text-align: right;" data-i18n="th_actions">${window.i18n.t('th_actions') || 'Actions'}</th>
                        </tr>
                    </thead>
                    <tbody id="allOperationsBody">
                        <!-- Rendered dynamically -->
                    </tbody>
                </table>
            </div>
            <div id="historyTotalsFooter" class="view-footer" style="position: sticky; bottom: -32px; margin: 0 -32px -32px -32px; background: var(--bg-surface); padding: 12px 32px 32px 32px; border-top: 2px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; box-shadow: 0 -4px 10px rgba(0,0,0,0.1); z-index: 50; font-weight: 500;">
                <!-- Rendered dynamically -->
            </div>
        `;
    },

    async init() {
        this.applyColSettings();
        if (window.MobileHeader) window.MobileHeader.bindFilterCount('historyFilterBar');
        // Lazily create VirtualTable
        if (!this._vt) {
            this._vt = new VirtualTable({
                tbodyId: 'allOperationsBody',
                scrollContainerSelector: '.app-main',
                rowHeight: 38,
                bufferRows: 20,
                emptyHTML: `<tr><td></td><td colspan="13" style="text-align:center; padding: 20px; color: var(--text-muted)">${window.i18n.t('msg_no_operations_period')}</td></tr>`
            });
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
        const cfg = window.app && window.app.config ? window.app.config : {};
        const showAttachments = cfg.enable_attachments === 'true';
        const showSlips = cfg.enable_check_slips === 'true';
        const isOrgMode = cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true;
        const def = { dateSaisie: false, date: true, desc: true, type: false, cat: true, amount: true, recon: true, budget: false, depuis: false, vers: false, recurrence: false, slip: showSlips, attachments: showAttachments, createdBy: false, modifiedBy: false };
        try {
            const saved = ProfileStorage.get('history_cols');
            const parsed = saved ? { ...def, ...JSON.parse(saved) } : def;
            if (!showSlips) parsed.slip = false;
            if (!showAttachments) parsed.attachments = false;
            if (!isOrgMode) {
                parsed.createdBy = false;
                parsed.modifiedBy = false;
            }
            return parsed;
        } catch { return def; }
    },

    toggleCol(col) {
        const cfg = window.app && window.app.config ? window.app.config : {};
        const isOrgMode = cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true;
        if ((col === 'createdBy' || col === 'modifiedBy') && !isOrgMode) {
            return;
        }
        const settings = this.getColSettings();
        const chk = document.getElementById('chk_history_col_' + col);
        if (chk) {
            settings[col] = chk.checked;
            ProfileStorage.set('history_cols', JSON.stringify(settings));
            this.applyColSettings();
        }
    },

    applyColSettings() {
        const cols = this.getColSettings();
        const cfg = window.app && window.app.config ? window.app.config : {};
        const isOrgMode = cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true;
        if (!isOrgMode) {
            cols.createdBy = false;
            cols.modifiedBy = false;
        }
        
        // Update checkboxes
        Object.keys(cols).forEach(k => {
            const el = document.getElementById('chk_history_col_' + k);
            if (el) el.checked = cols[k];
        });
        
        // Column weight map (higher = more space) & minimum readable widths
        const colWeights = {
            dateSaisie: 1.0,
            date: 1.0,
            desc: 2.2,
            type: 1.3,
            cat: 1.5,
            amount: 1.1,
            recon: 1.6,
            budget: 1.4,
            depuis: 1.3,
            vers: 1.3,
            recurrence: 1.0,
            slip: 1.0,
            attachments: 0.8,
            createdBy: 1.0,
            modifiedBy: 1.0,
            actions: 1.8
        };

        const colMinWidths = {
            dateSaisie: '95px',
            date: '95px',
            desc: '160px',
            type: '110px',
            cat: '125px',
            amount: '100px',
            recon: '135px',
            budget: '125px',
            depuis: '120px',
            vers: '120px',
            recurrence: '95px',
            slip: '85px',
            attachments: '60px',
            createdBy: '105px',
            modifiedBy: '115px',
            actions: '180px'
        };
        
        // Calculate total weight and total minimum pixel width of visible columns + actions
        let totalWeight = colWeights.actions || 1.8;
        let totalMinPx = parseInt(colMinWidths.actions, 10) || 180;
        Object.keys(cols).forEach(k => {
            if (cols[k]) {
                totalWeight += (colWeights[k] || 1);
                totalMinPx += (parseInt(colMinWidths[k], 10) || 100);
            }
        });
        
        // Build CSS: set table min-width for desktop + hide invisible cols + set dynamic widths on visible ones
        let css = `@media (min-width: 1025px) {\n`;
        css += `  .timeline-table { min-width: ${totalMinPx}px; }\n`;
        Object.keys(cols).forEach(k => {
            if (!cols[k]) {
                css += `  .timeline-table .col-${k} { display: none !important; }\n`;
            } else {
                const pct = ((colWeights[k] || 1) / totalWeight * 100).toFixed(1);
                const minW = colMinWidths[k] ? `min-width: ${colMinWidths[k]};` : '';
                css += `  .timeline-table .col-${k} { width: ${pct}%; ${minW} }\n`;
            }
        });
        // Actions column dynamic allocation based on full 100% distribution
        const actionsPct = ((colWeights.actions || 1.8) / totalWeight * 100).toFixed(1);
        css += `  .timeline-table .col-actions { width: ${actionsPct}%; min-width: ${colMinWidths.actions}; }\n`;
        css += `}\n`;
        // Mobile card mode (<= 1024px): hide invisible cols, guarantee min-width: 0 and full width
        css += `@media (max-width: 1024px) {\n`;
        css += `  .mobile-card-table { min-width: 0 !important; width: 100% !important; max-width: 100% !important; }\n`;
        Object.keys(cols).forEach(k => {
            if (!cols[k]) {
                css += `  .mobile-card-table .col-${k} { display: none !important; }\n`;
            }
        });
        css += `}\n`;
        
        const styleTag = document.getElementById('historyColsStyle');
        if (styleTag) styleTag.innerHTML = css;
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
                tbody.innerHTML = `<tr><td class="row-marker"></td><td colspan="15" style="text-align:center; padding: 25px; color: var(--text-muted); font-style: italic;">⚠️ ${msg}</td></tr>`;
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

        // Apply filters
        let filtered = this.transactions;

        if (q) {
            filtered = filtered.filter(tx => {
                const fields = [
                    tx.description,
                    tx.category,
                    tx.amount != null ? tx.amount.toString() : '',
                    tx.amount != null ? tx.amount.toFixed(2) : '',
                    this.accountNames ? this.accountNames[tx.from_account_id] : '',
                    this.accountNames ? this.accountNames[tx.to_account_id] : '',
                    this.budgetsMap ? this.budgetsMap[tx.budget_id] : '',
                    tx.check_slip_number,
                    tx.date_operation
                ];
                return window.permissiveMatch(fields, q);
            });
        }
        if (tType) {
            filtered = filtered.filter(tx => tx.type === tType);
        }
        if (tAcc) {
            const accId = parseInt(tAcc);
            filtered = filtered.filter(tx => tx.from_account_id === accId || tx.to_account_id === accId);
        }
        if (selectedCats.length > 0) {
            const uncatLabel = (window.i18n && window.i18n.t('uncategorized')) || 'Sans catégorie';
            filtered = filtered.filter(tx => {
                const cat = tx.category || uncatLabel;
                return selectedCats.includes(cat) || (!tx.category && (selectedCats.includes('Sans catégorie') || selectedCats.includes('Uncategorized')));
            });
        }
        if (tAttach) {
            filtered = filtered.filter(tx => !!tx.attachments);
        }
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
        let foundCurrent = false;

        let sumIncome = 0;
        let sumExpense = 0;
        const accId = tAcc ? parseInt(tAcc) : null;
        filtered.forEach(tx => {
            if (accId) {
                if (tx.to_account_id === accId && tx.from_account_id !== accId) {
                    sumIncome += tx.amount || 0;
                } else if (tx.from_account_id === accId && tx.to_account_id !== accId) {
                    sumExpense += tx.amount || 0;
                } else if (tx.type === 'income') {
                    sumIncome += tx.amount || 0;
                } else if (tx.type && tx.type.startsWith('expense_')) {
                    sumExpense += tx.amount || 0;
                }
            } else {
                if (tx.type === 'income') sumIncome += tx.amount || 0;
                else if (tx.type && tx.type.startsWith('expense_')) sumExpense += tx.amount || 0;
            }
        });

        const footer = document.getElementById('historyTotalsFooter');
        if (footer) {
            const net = sumIncome - sumExpense;
            const netColor = net > 0 ? 'var(--color-income)' : (net < 0 ? 'var(--color-expense)' : 'inherit');
            footer.innerHTML = `
                <div class="history-totals-grid" style="display:flex; gap: 16px; flex-wrap: wrap; width: 100%; align-items: center;">
                    <div style="flex:1; min-width: 70px;"><span style="color:var(--text-muted);font-size:11px;text-transform:uppercase;white-space:nowrap;">${window.i18n.t('allops_label_operations') || 'Opérations'}</span> <br/> <strong style="font-size:14px;">${filtered.length}</strong></div>
                    <div style="flex:1; min-width: 100px;"><span style="color:var(--text-muted);font-size:11px;text-transform:uppercase;white-space:nowrap;">${window.i18n.t('allops_label_expenses') || 'Dépenses'}</span> <br/> <strong style="font-size:14px; color:var(--color-expense);white-space:nowrap;">${formatCurrency(sumExpense)}</strong></div>
                    <div style="flex:1; min-width: 100px;"><span style="color:var(--text-muted);font-size:11px;text-transform:uppercase;white-space:nowrap;">${window.i18n.t('type_income') || 'Recettes'}</span> <br/> <strong style="font-size:14px; color:var(--color-income);white-space:nowrap;">${formatCurrency(sumIncome)}</strong></div>
                    <div style="flex:1; min-width: 100px; text-align:right;" class="total-affiche-box"><span style="color:var(--text-muted);font-size:11px;text-transform:uppercase;white-space:nowrap;">${window.i18n.t('allops_label_total_shown') || 'Total Affiché'}</span> <br/> <strong style="font-size:15px; color:${netColor};white-space:nowrap;">${formatCurrency(net)}</strong></div>
                </div>
            `;
        }

        const rowStrings = filtered.map(tx => {
            let idAttr = '';
            if (!foundCurrent) {
                const txDate = new Date(tx.date_operation);
                txDate.setHours(0,0,0,0);
                if (txDate <= today) {
                    idAttr = 'id="current-date-row"';
                    foundCurrent = true;
                }
            }

            const amountColor = tx.type === 'income' ? 'var(--color-income)' : 
                               (tx.type === 'transfer' ? 'var(--color-transfer)' : 'inherit');
            
            const isReconciled = tx.reconciliation_date ? true : false;
            let rowClass = isReconciled ? 'reconciled-row' : '';
            if (tx.is_skipped) {
                rowClass += ' skipped-row';
            }
            
            // Highlight non-recurrent operations
            const isRecurrent = tx.recurrence_id || tx.is_monthly || tx.is_yearly;
            if (!isRecurrent) {
                rowClass += ' non-recurrent-row';
            } else {
                rowClass += ' recurrent-row';
            }

            const fromAcc = this.accounts[tx.from_account_id];
            const toAcc = this.accounts[tx.to_account_id];
            const depuisTitle = fromAcc ? fromAcc.name : (tx.cross_profile_label || '');
            const versTitle = toAcc ? toAcc.name : (tx.cross_profile_label || '');
            
            let depuisBadge = fromAcc ? `<span class="account-badge" style="background:${fromAcc.color || '#3366ff'}18;color:${fromAcc.color || '#3366ff'};border-color:${fromAcc.color || '#3366ff'}40;"><span class="acc-badge-dot" style="background:${fromAcc.color || '#3366ff'};"></span>${window.escapeHtml(fromAcc.name)}</span>` : '-';
            let versBadge = toAcc ? `<span class="account-badge" style="background:${toAcc.color || '#3366ff'}18;color:${toAcc.color || '#3366ff'};border-color:${toAcc.color || '#3366ff'}40;"><span class="acc-badge-dot" style="background:${toAcc.color || '#3366ff'};"></span>${window.escapeHtml(toAcc.name)}</span>` : '-';

            if (tx.cross_profile_label) {
                const cpBadge = `<span class="account-badge" style="background:rgba(99,102,241,0.15);color:#818cf8;border-color:rgba(99,102,241,0.3);" title="${window.escapeHtml(tx.cross_profile_label)}"><span class="acc-badge-dot" style="background:#818cf8;"></span>${window.escapeHtml(tx.cross_profile_label)}</span>`;
                if (!fromAcc) depuisBadge = cpBadge;
                if (!toAcc) versBadge = cpBadge;
            }

            let statusSubtext = '';
            if (tx.cross_profile_status === 'pending') {
                statusSubtext = `<div style="font-size:10px; font-weight:700; color:#f59e0b; background:rgba(245,158,11,0.12); padding:2px 5px; border-radius:4px; margin-top:2px; display:inline-block;">⏳ En attente</div>`;
            } else if (tx.cross_profile_status === 'rejected') {
                statusSubtext = `<div style="font-size:10px; font-weight:700; color:#ef4444; background:rgba(239,68,68,0.12); padding:2px 5px; border-radius:4px; margin-top:2px; display:inline-block;">❌ Refusé</div>`;
            }

            let recText = '-';
            if (tx.is_monthly) recText = window.i18n.t('rec_monthly');
            if (tx.is_yearly) recText = window.i18n.t('rec_yearly');
            if (tx.is_bimonthly) recText = window.i18n.t('rec_bimonthly');
            const origSubtext = (tx.original_amount && tx.original_currency) ? `<div style="font-size: 10px; font-weight: 500; opacity: 0.8; color: var(--accent); white-space: nowrap;">🌐 ${formatCurrency(tx.original_amount, tx.original_currency)}</div>` : '';


            const reconCellHtml = window.ReconciliationStates.resolve(tx, { view: 'all_operations', formatDate }).html;

            const reviewBadge = tx.needs_review ? `<span class="badge" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 10px; margin-left: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 3px;" onclick="window.handleReviewClick(${tx.id}, event)" title="Score de confiance: ${Math.round(tx.confidence_score || 0)}%. Cliquer pour vérifier.">🔍 À vérifier (${Math.round(tx.confidence_score || 0)}%)</span>` : '';

            return `
            <tr data-id="${tx.id}" class="${rowClass}" ${idAttr}>
                <td class="row-marker"></td>
                <td class="col-dateSaisie" data-label="${window.i18n.t('dl_date_entry')}">${formatDate(tx.date_saisie)}</td>
                <td class="col-date" data-label="${window.i18n.t('dl_date_op')}">${renderDateWithStatus(tx)}</td>
                <td class="col-desc" data-label="${window.i18n.t('dl_description')}" title="${window.escapeHtml(tx.description || '')}"><span class="desc-text">${window.escapeHtml ? window.escapeHtml(tx.description || '') : (tx.description || '')}</span>${statusSubtext}${reviewBadge}</td>
                <td class="col-type" data-label="${window.i18n.t('dl_type')}" title="${window.app.getTypeLabel(tx.type)}">${window.app.getTypeLabel(tx.type)}</td>
                <td class="col-cat" data-label="${window.i18n.t('dl_category')}" title="${window.escapeHtml(tx.category || '')}"><span class="cat-badge">${window.escapeHtml(tx.category || '-')}</span></td>
                <td class="col-amount" data-label="${window.i18n.t('dl_amount')}">
                    <span class="privacy-blur" style="color: ${amountColor}; font-weight: bold;">${formatCurrency(tx.amount)}</span>
                    ${origSubtext}
                </td>
                <td class="col-recon" data-label="${window.i18n.t('dl_reconciled')}" style="text-align: center;">${reconCellHtml}</td>
                <td class="col-budget" data-label="${window.i18n.t('dl_envelope')}">${(() => { const bName = (tx.budget_id && this.budgetsMap[tx.budget_id]) ? this.budgetsMap[tx.budget_id] : (tx.category && this.categoryToBudgetMap && this.categoryToBudgetMap[tx.category]) ? this.categoryToBudgetMap[tx.category] : null; return bName ? `<span onclick="if(window.BudgetsView) window.BudgetsView.backToView='all_operations'; window.BudgetsView._pendingHighlightName=${window.jsArg(bName)};window.app.loadView('budgets')" class="budget-badge" title="${window.escapeHtml(bName)}">🗂️ ${window.escapeHtml(bName)}</span>` : '<span style="color:var(--text-muted);font-size:11px;">—</span>'; })()}</td>
                <td class="col-depuis" data-label="${window.i18n.t('dl_from')}" title="${depuisTitle}">${depuisBadge}</td>
                <td class="col-vers" data-label="${window.i18n.t('dl_to')}" title="${versTitle}">${versBadge}</td>
                <td class="col-recurrence" data-label="${window.i18n.t('dl_recurrence')}" title="${recText}">${recText}</td>

                <td class="col-slip" data-label="${window.i18n.t('dl_slip')}">${tx.slip_number ? '<span style="background: rgba(255,152,0,0.15); color: #ff9800; padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 600;">' + tx.slip_number + '</span>' : '-'}</td>
                <td class="col-attachments" data-label="${window.i18n.t('dl_attachments')}">${tx.attachments ? `<span style="cursor:pointer;" title="${window.escapeHtml(tx.attachments)}" onclick="window.AllOperationsView._openAttachment(${window.jsArg(tx.attachments)})">📎</span>` : '-'}</td>
                <td class="col-createdBy" data-label="${window.i18n.t('dl_created_by')}">${tx.created_by ? `${window.escapeHtml(tx.created_by)}${tx.created_at ? `<br><span style="font-size:10px;color:var(--text-muted);">${tx.created_at}</span>` : ''}` : '-'}</td>
                <td class="col-modifiedBy" data-label="${window.i18n.t('dl_modified_by')}">${tx.modified_by ? `${window.escapeHtml(tx.modified_by)}${tx.modified_at ? `<br><span style="font-size:10px;color:var(--text-muted);">${tx.modified_at}</span>` : ''}` : '-'}</td>
                <td class="col-mflags"><span class="mflag" title="${(tx.recurrence_id || tx.is_monthly || tx.is_yearly) ? window.i18n.t('col_recurrence') : ''}">${(tx.recurrence_id || tx.is_monthly || tx.is_yearly) ? '🔁' : ''}</span><span class="mflag" title="${tx.attachments ? window.i18n.t('col_attachments') : ''}"${tx.attachments && !tx.attachments.includes(',') ? ` style="cursor:pointer;" onclick="event.stopPropagation(); window.AllOperationsView._openAttachment(${window.jsArg(tx.attachments)})"` : ''}>${tx.attachments ? '📎' : ''}</span><span class="mflag" title="${tx.budget_id ? window.i18n.t('col_envelope') : ''}">${tx.budget_id ? '🗂️' : ''}</span></td>
                <td class="col-actions mobile-card-actions">
                    <div class="row-actions-group">
                        ${(() => {
                            if (tx.recurrence_id) {
                                if (tx.is_skipped) {
                                    return `<button class="btn-action-icon btn-action-skip" onclick="window.AllOperationsView.toggleSkip(${tx.id})" title="${window.i18n.t('tooltip_unskip') || 'Rétablir'}">↩️</button>`;
                                } else if (!isReconciled) {
                                    return `<button class="btn-action-icon btn-action-skip" onclick="window.AllOperationsView.toggleSkip(${tx.id})" title="${window.i18n.t('tooltip_skip') || 'Ignorer'}">⏭️</button>`;
                                }
                            }
                            return '<span class="btn-action-placeholder"></span>';
                        })()}
                        <button class="btn-action-icon btn-action-dup" onclick="window.AllOperationsView.duplicate(${tx.id})" title="${window.i18n.t('tooltip_duplicate') || 'Dupliquer'}">📋</button>
                        <button class="btn-action-edit" onclick="window.AllOperationsView.edit(${tx.id})" title="${window.i18n.t('tooltip_edit') || 'Modifier'}"><span class="btn-action-edit-icon">✏️</span><span class="btn-action-edit-label">${window.i18n.t('tooltip_edit') || 'Modifier'}</span></button>
                        <button class="btn-action-del" onclick="window.AllOperationsView.delete(${tx.id})" title="${window.i18n.t('btn_delete') || 'Supprimer'}">✕</button>
                    </div>
                </td>
            </tr>
            `;
        });

        // Use virtual table for rendering
        const scrollOpts = {};
        if (autoScroll && foundCurrent) {
            scrollOpts.scrollToId = 'current-date-row';
        }
        this._vt.setData(rowStrings, scrollOpts);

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

    /**
     * Scroll to a transaction by ID and flash-highlight it.
     * Injects the highlight class into the VirtualTable raw HTML so the
     * highlight survives re-renders triggered by scrolling.
     */
    scrollToAndHighlight(txId, cssClass = 'highlight-flash') {
        const tbody = document.getElementById('allOperationsBody');
        if (!tbody) return;

        // Pick color based on highlight type
        const highlightColor = cssClass === 'overdraft-flash'
            ? 'rgba(255, 86, 48, 0.40)'
            : 'rgba(139, 92, 246, 0.40)';

        let vtIdx = -1;
        let originalRowHtml = null;

        // If using VirtualTable desktop mode, inject class and inline style into raw HTML
        // so it survives scroll-triggered re-renders
        if (this._vt && this._vt._rows && this._vt._rows.length && !this._vt._isMobile()) {
            const needle = `data-id="${txId}"`;
            vtIdx = this._vt._rows.findIndex(r => r.includes(needle));
            if (vtIdx >= 0) {
                originalRowHtml = this._vt._rows[vtIdx];
                this._vt._rows[vtIdx] = originalRowHtml.replace(
                    /(<tr\s)/,
                    `$1class="${cssClass} " style="background-color: ${highlightColor} !important; outline: 2px solid #8b5cf6;" `
                );
                this._vt._scrollToIndex(vtIdx);
            }
        }

        // Wait for DOM to settle after scroll/render
        requestAnimationFrame(() => {
            setTimeout(() => {
                const row = tbody.querySelector(`tr[data-id="${txId}"]`);
                if (!row) {
                    console.log('[AllOperations Highlight] Row not found in DOM for tx', txId);
                    if (typeof showToast === 'function') {
                        const notFoundMsg = (window.i18n && window.i18n.t('autopilot_target_not_found')) || 'Opération introuvable ou supprimée de la base de données.';
                        showToast(`⚠️ ${notFoundMsg}`, 'warning');
                    }
                    return;
                }

                const isMobile = window.innerWidth <= 1024;
                row.scrollIntoView({ behavior: isMobile ? 'auto' : 'smooth', block: 'center' });

                // Apply highlight classes and inline styles
                row.classList.add(cssClass);
                row.style.setProperty('background-color', highlightColor, 'important');
                row.style.setProperty('outline', '2px solid #8b5cf6', 'important');
                (row.closest('.mobile-card-table') ? [] : row.querySelectorAll('td')).forEach(td => {
                    td.classList.add(cssClass);
                    td.style.setProperty('background-color', highlightColor, 'important');
                });

                // Fade out after 3.2 seconds
                setTimeout(() => {
                    row.style.transition = 'background-color 1s ease-out, outline 1s ease-out';
                    row.style.setProperty('background-color', 'transparent', 'important');
                    row.style.setProperty('outline', '2px solid transparent', 'important');
                    (row.closest('.mobile-card-table') ? [] : row.querySelectorAll('td')).forEach(td => {
                        td.style.transition = 'background-color 1s ease-out';
                        td.style.setProperty('background-color', 'transparent', 'important');
                    });

                    // Clean up inline styles after fade
                    setTimeout(() => {
                        row.classList.remove(cssClass);
                        row.style.removeProperty('background-color');
                        row.style.removeProperty('outline');
                        row.style.removeProperty('transition');
                        (row.closest('.mobile-card-table') ? [] : row.querySelectorAll('td')).forEach(td => {
                            td.classList.remove(cssClass);
                            td.style.removeProperty('background-color');
                            td.style.removeProperty('transition');
                        });
                        // Restore original VT HTML
                        if (vtIdx >= 0 && originalRowHtml && this._vt && this._vt._rows) {
                            this._vt._rows[vtIdx] = originalRowHtml;
                        }
                    }, 1100);
                }, 3200);
            }, 60);
        });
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
        const existing = document.getElementById('operationsAutomationsModal');
        if (existing) existing.remove();

        let cfg = {};
        try {
            cfg = await API.get('/api/config/');
        } catch (err) {
            console.error('[AllOperations] Erreur chargement config automatismes:', err);
            cfg = window.app?.config || {};
        }

        const isAutopilotActive = (cfg.auto_pilot_enabled ?? 'false') === 'true';
        const isReconcile = (cfg.auto_reconcile_transactions ?? 'false') === 'true';
        const isCommit = (cfg.auto_commit_incoming_transactions ?? 'false') === 'true';
        const isCloseSas = (cfg.auto_close_empty_import_sas ?? 'false') === 'true';

        const isReconcileAp = isAutopilotActive && isReconcile;
        const isCommitAp = isAutopilotActive && isCommit;
        const isCloseSasAp = isAutopilotActive && isCloseSas;

        const apBadgeHtml = `
            <span class="badge" title="${window.i18n?.t('autopilot_badge_driven_hint') || 'Cet automatisme est actuellement actif sous le contrôle de l\'Auto-Pilote.'}" style="font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); display: inline-flex; align-items: center; gap: 4px;">
                🤖 ${window.i18n?.t('autopilot_badge_driven') || 'Auto-Pilote'}
            </span>
        `;

        const modal = document.createElement('div');
        modal.id = 'operationsAutomationsModal';
        modal.className = 'modal-overlay';
        modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; overflow-y: auto; padding: clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px); box-sizing: border-box;';

        modal.onclick = (e) => {
            if (e.target === modal) modal.remove();
        };

        const escHandler = (e) => {
            if (e.key === 'Escape') {
                modal.remove();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);

        const title = window.i18n?.t('op_automations_title') || 'Automatismes des Opérations & Relevés';
        const desc = window.i18n?.t('op_automations_desc') || 'Configurez les comportements autonomes lors de l\'intégration de relevés bancaires (en ligne ou hors ligne).';

        modal.innerHTML = `
            <div class="modal op-automations-modal" style="width: 96%; max-width: 640px; min-width: 0; max-height: min(90vh, 90dvh); display: flex; flex-direction: column; background: var(--bg-surface); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 14px; box-shadow: var(--shadow-md); padding: 0; overflow: hidden; animation: modalFadeIn 0.3s ease;">
                
                <!-- Pinned Header -->
                <div class="automations-modal-header">
                    <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0;">
                        <div class="modal-header-icon-badge">
                            ⚙️
                        </div>
                        <div class="modal-header-info">
                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <h3 class="modal-header-title">${title}</h3>
                                ${isAutopilotActive ? apBadgeHtml : ''}
                            </div>
                            <div class="modal-header-desc">${desc}</div>
                        </div>
                    </div>
                    <button type="button" class="modal-close-btn" onclick="document.getElementById('operationsAutomationsModal')?.remove()" aria-label="${window.i18n?.t('btn_close') || 'Fermer'}" title="${window.i18n?.t('btn_close') || 'Fermer'}">✕</button>
                </div>

                <!-- Form wrapping scrollable body + pinned footer -->
                <form id="opAutomationsForm" onsubmit="event.preventDefault(); window.AllOperationsView.saveAutomationsConfig();" style="display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: hidden; margin: 0;">
                    
                    <!-- Scrollable Body -->
                    <div style="flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: clamp(14px, 3vw, 20px) clamp(16px, 3.5vw, 24px); display: flex; flex-direction: column; gap: 14px; scrollbar-width: thin;">
                        ${window.automationsSwitchBar(isAutopilotActive, 'operationsAutomationsModal', 'AllOperationsView.openAutomationsModal')}
                        
                        <!-- Option 1 : Rapprochement bancaire automatique -->
                        <div style="padding: 12px 14px; border-radius: 10px; border: ${isReconcileAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isReconcileAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isReconcileAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_auto_reconcile_transactions" ${isReconcile ? 'checked' : ''} style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isReconcileAp ? '#10b981' : 'var(--accent, #6366f1)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>🔄</span> <span>${window.i18n?.t('autopilot_subtoggle_auto_reconcile_transactions')}</span></span>
                                        ${isReconcileAp ? apBadgeHtml : ''}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n?.t('op_auto_reconcile_desc') || 'Rapproche automatiquement les transactions détectées dans vos relevés avec les opérations en attente (écart ≤ 3 jours).'}
                                    </div>
                                </div>
                            </label>
                        </div>

                        <!-- Option 2 : Validation automatique des opérations -->
                        <div style="padding: 12px 14px; border-radius: 10px; border: ${isCommitAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isCommitAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isCommitAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_auto_commit_incoming_transactions" ${isCommit ? 'checked' : ''} style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isCommitAp ? '#10b981' : 'var(--accent, #6366f1)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>⚡</span> <span>${window.i18n?.t('autopilot_subtoggle_auto_commit_incoming_transactions')}</span></span>
                                        ${isCommitAp ? apBadgeHtml : ''}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n?.t('op_auto_commit_desc') || 'Crée et valide directement les nouvelles opérations bancaires sans passer par le sas d\'approbation manuelle.'}
                                    </div>
                                </div>
                            </label>
                        </div>

                        <!-- Option 3 : Fermeture automatique du sas d'import -->
                        <div style="padding: 12px 14px; border-radius: 10px; border: ${isCloseSasAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isCloseSasAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isCloseSasAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_auto_close_empty_import_sas" ${isCloseSas ? 'checked' : ''} style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isCloseSasAp ? '#10b981' : 'var(--accent, #6366f1)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>📦</span> <span>${window.i18n?.t('autopilot_subtoggle_auto_close_empty_import_sas')}</span></span>
                                        ${isCloseSasAp ? apBadgeHtml : ''}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n?.t('op_auto_close_sas_desc') || 'Ferme automatiquement la zone d\'importation lorsque toutes les opérations ont été traitées ou rapprochées.'}
                                    </div>
                                </div>
                            </label>
                        </div>

                        <!-- Bloc Historique des actions automatiques -->
                        <div style="border: 1px solid var(--border-color); border-radius: 10px; padding: 12px 14px; background: var(--bg-surface);">
                            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                                <span style="font-size: 12.5px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; gap: 6px;">
                                    <span>📜</span> <span>${window.i18n?.t('op_auto_history_title') || 'Dernières actions automatisées'}</span>
                                </span>
                            </div>
                            <div id="opRecentAutomationsList" style="display: flex; flex-direction: column; gap: 6px; max-height: 240px; overflow-y: auto; padding-right: 2px; scrollbar-width: thin;">
                                <div style="font-size: 11.5px; color: var(--text-muted); text-align: center; padding: 10px;">
                                    <span>⏳ Chargement...</span>
                                </div>
                            </div>
                        </div>

                    </div>

                    <!-- Pinned Footer -->
                    <div class="modal-footer-pinned">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('operationsAutomationsModal')?.remove()">
                            ${window.i18n?.t('btn_cancel') || 'Annuler'}
                        </button>
                        <button type="submit" class="btn btn-primary" style="font-weight: 600;">
                            ${window.i18n?.t('btn_save') || 'Enregistrer'}
                        </button>
                    </div>

                </form>
            </div>
        `;

        document.body.appendChild(modal);
        this._loadRecentAutomationsInModal();
    },

    async _loadRecentAutomationsInModal() {
        const listEl = document.getElementById('opRecentAutomationsList');
        if (!listEl) return;

        try {
            const items = await API.get('/api/transactions/autopilot/history?limit=5');
            if (!items || !items.length) {
                listEl.innerHTML = `
                    <div style="font-size: 11.5px; color: var(--text-muted); text-align: center; padding: 10px; font-style: italic;">
                        ${window.i18n?.t('op_auto_history_empty') || 'Aucune action automatisée récente.'}
                    </div>
                `;
                return;
            }

            const esc = (s) => (window.escapeHtml ? window.escapeHtml(s) : String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));

            listEl.innerHTML = items.map(it => {
                const isRecon = it.decision_type === 'reconciliation' || it.action === 'AUTO_RECONCILED_DEVIANT';
                const badgeBg = isRecon ? 'rgba(16, 185, 129, 0.12)' : 'rgba(59, 130, 246, 0.12)';
                const badgeColor = isRecon ? '#10b981' : 'var(--accent, #3b82f6)';
                const badgeText = isRecon 
                    ? (window.i18n?.t('op_auto_recon_badge') || 'Rapprochement') 
                    : (window.i18n?.t('op_auto_commit_badge') || 'Création directe');
                const badgeIcon = isRecon ? '🔄' : '⚡';
                const dateStr = it.created_at ? new Date(it.created_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
                const amtVal = typeof it.amount === 'number' ? it.amount : 0;
                const amtStr = amtVal >= 0 ? `+${amtVal.toFixed(2)} €` : `${amtVal.toFixed(2)} €`;
                const amtColor = amtVal > 0 ? 'var(--success, #10b981)' : 'var(--text-main)';

                let label = (it.label && it.label.trim()) ? it.label.trim() : '';
                let category = (it.category && it.category.trim() && it.category !== '—') ? it.category.trim() : '';

                if (!label && !category) {
                    label = window.i18n?.t('op_auto_fallback_op') || 'Opération';
                } else if (!label) {
                    label = category;
                    category = '';
                }

                return `
                    <div style="padding: 8px 10px; border-radius: 8px; background: var(--bg-base); border: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; box-sizing: border-box;">
                        <!-- Ligne 1 : Type d'action + Libellé & Montant -->
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0;">
                            <div style="display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1;">
                                <span style="font-size: 9.5px; font-weight: 700; padding: 2px 6px; border-radius: 4px; background: ${badgeBg}; color: ${badgeColor}; white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 3px;">
                                    <span>${badgeIcon}</span> <span>${esc(badgeText)}</span>
                                </span>
                                <span style="font-weight: 600; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1;" title="${esc(label)}">
                                    ${esc(label)}
                                </span>
                            </div>
                            <span style="font-weight: 700; font-size: 12px; color: ${amtColor}; white-space: nowrap; flex-shrink: 0; margin-left: 6px;">
                                ${amtStr}
                            </span>
                        </div>
                        <!-- Ligne 2 : Catégorie & Date -->
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 10.5px; color: var(--text-muted); min-width: 0;">
                            <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1;" title="${esc(category || (window.i18n?.t('uncategorized') || 'Non catégorisé'))}">
                                🏷️ ${esc(category || (window.i18n?.t('uncategorized') || 'Non catégorisé'))}
                            </span>
                            ${dateStr ? `
                            <span style="white-space: nowrap; flex-shrink: 0; font-size: 10px; margin-left: 6px;">
                                🕒 ${esc(dateStr)}
                            </span>` : ''}
                        </div>
                    </div>
                `;
            }).join('');
        } catch (err) {
            console.error('[AllOperations] Erreur chargement historique automatismes:', err);
            listEl.innerHTML = `
                <div style="font-size: 11.5px; color: var(--text-muted); text-align: center; padding: 10px; font-style: italic;">
                    ${window.i18n?.t('op_auto_history_empty') || 'Aucune action automatisée récente.'}
                </div>
            `;
        }
    },

    async saveAutomationsConfig() {
        const reconcileChk = document.getElementById('cfg_auto_reconcile_transactions');
        const commitChk = document.getElementById('cfg_auto_commit_incoming_transactions');
        const closeSasChk = document.getElementById('cfg_auto_close_empty_import_sas');

        const payload = {
            auto_reconcile_transactions: reconcileChk?.checked ? 'true' : 'false',
            auto_commit_incoming_transactions: commitChk?.checked ? 'true' : 'false',
            auto_close_empty_import_sas: closeSasChk?.checked ? 'true' : 'false',
        };

        try {
            await API.post('/api/config/', payload);
            if (window.app && window.app.config) {
                Object.assign(window.app.config, payload);
            }
            if (typeof showToast === 'function') {
                showToast(window.i18n?.t('op_auto_save_success') || 'Paramètres d\'automatisation des opérations enregistrés.', 'success');
            }
            document.getElementById('operationsAutomationsModal')?.remove();
        } catch (err) {
            console.error('[AllOperations] Erreur sauvegarde config automatismes:', err);
            if (typeof showToast === 'function') {
                showToast(window.i18n?.t('op_auto_save_error') || 'Erreur lors de l\'enregistrement des automatismes des opérations.', 'error');
            }
        }
    },

};
