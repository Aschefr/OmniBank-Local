import {analyticsQuery} from './filterPreferences.ts';
import type {ExportPeriod} from './ExportDialog';
import {clearToasts} from '../common/toastState.ts';
import type {exportControls} from './ExportControls';
import {controllerMethods} from '../controllerMethods.ts';
import {analyticsTable} from './table.ts';
import {analyticsReport, type ReportData, type ReportOptions, type ReportAccount, type TypeData} from './report.ts';
import {analyticsPrintCharts} from './printCharts.ts';
import {transactionBudgetMaps} from '../transactions/historyFilterChoices.ts';
import type {LedgerTransaction} from '../transactions/TransactionRow';

type ExportSettings = ReportOptions & {
    selectedTypes:string[];selectedCats:string[];selectedYearsTotals:string[];typesWithExclusions:string[];
    tabMode:string;includeDetails:boolean;includePieChart:boolean;includeBarChart:boolean;includeSignature:boolean;
    isSecChecked(id: string): boolean;
    titleFontSize:string;tableFontSize:string;
};
function savedList(key:string):string[] | undefined {
    try {
        const value:unknown = JSON.parse(ProfileStorage.get(key) ?? 'null');
        if (Array.isArray(value)) return value.map(String);
    } catch { /* Préférence ancienne ou incomplète. */ }
}

const exportServices = controllerMethods<{selectedPeriod?:string} & typeof analyticsQuery & typeof exportControls>()({
    ...analyticsReport,
    ...analyticsTable,
    _sectionControls:null as ReturnType<typeof exportControls.renderExportDialog> | null,
    _exportPeriod: null as ExportPeriod | null,
    _exportRequest:0,
    _pendingExport:Promise.resolve(),
    _exportAccountIds:null as number[] | null,
    _cachedPrintData:null as ReportData | null,
    _cachedPrintTrends:null as NonNullable<ReportOptions['printTrends']> | null,
    _cachedAccounts:undefined as ReportAccount[] | undefined,
    _cachedAllTx:[] as LedgerTransaction[],
    _cachedAccountsMap:{} as Record<number,string>,
    _cachedBudgetsMap:{} as Record<number,string>,
    _cachedCategoryToBudgetMap:{} as Record<string,string>,
    _previewDebounceTimer:undefined as number | undefined,
    showExportModal() {
        if (!this.data || !this.data.by_type) return;
        if (this._exportPeriod) return;

        // Extract years safely as strings
        const yearsSet = new Set<string>();
        (this.data.years || []).forEach(y => yearsSet.add(y.toString()));
        if (this.data.months) {
            this.data.months.forEach(m => yearsSet.add(m.split('-')[0]));
        }
        const availableYears = Array.from(yearsSet).sort().reverse();

        // Extract types and categories
        const types = Object.keys(this.data.by_type);
        const currentYear = (this.selectedYear || new Date().getFullYear()).toString();

        const hasCustomRange = this.customRange.enabled && this.customRange.start && this.customRange.end;
        let defaultStart, defaultEnd;
        if (hasCustomRange) {
            defaultStart = this.customRange.start;
            defaultEnd = this.customRange.end;
        } else if (this.selectedPeriod && this.selectedPeriod !== 'year') {
            const now = new Date();
            const pad = (n:number) => n < 10 ? '0' + n : '' + n;
            const toYMD = (d:Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            defaultEnd = toYMD(now);
            const rollMap:Record<string,number> = { m1: 1, m3: 3, m6: 6, m12: 12, m24: 24 };
            const months = rollMap[this.selectedPeriod] || 12;
            const start = new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
            defaultStart = toYMD(start);
        } else {
            defaultStart = `${currentYear}-01-01`;
            defaultEnd = `${currentYear}-12-31`;
        }

        const savedPeriod = ProfileStorage.get('print_settings_tab_mode');
        const savedTabMode = savedPeriod ? (savedPeriod === 'year' ? 'year' : 'custom') : (hasCustomRange ? 'custom' : 'year');

        const savedSelectedYear = ProfileStorage.get('print_settings_selected_year') || currentYear;
        const savedCustomStart = ProfileStorage.get('print_settings_custom_start') || defaultStart;
        const savedCustomEnd = ProfileStorage.get('print_settings_custom_end') || defaultEnd;

        this._exportPeriod = {mode:savedTabMode,year:availableYears.includes(savedSelectedYear) ? savedSelectedYear : availableYears[0] ?? '',start:savedCustomStart ?? '',end:savedCustomEnd ?? ''};
        const savedYearsTotals = savedList('analytics_years_totals') ?? [currentYear];
        const savedTypes = savedList('print_settings_types') ?? types;
        const savedCats = savedList('print_settings_cats');
        const colSettings:Record<string,boolean> = window.AllOperationsView ? window.AllOperationsView.getColSettings() :
            { date: true, desc: true, type: false, cat: true, amount: true, recon: true };

        const savedCols = savedList('print_settings_cols') ?? Object.keys(colSettings).filter(k => colSettings[k]);
        const savedIncludeDetails = (ProfileStorage.get('print_sec_enabled_transactions_list') ?? ProfileStorage.get('print_settings_include_details')) !== 'false';
        const savedIncludePieChart = (ProfileStorage.get('print_sec_enabled_pie_chart') ?? ProfileStorage.get('print_settings_include_pie_chart')) !== 'false';
        const savedIncludeBarChart = (ProfileStorage.get('print_sec_enabled_bar_chart') ?? ProfileStorage.get('print_settings_include_bar_chart')) !== 'false';
        const savedIncludeSignature = (ProfileStorage.get('print_sec_enabled_signature') ?? ProfileStorage.get('print_settings_include_signature')) === 'true';
        const savedIncludeCompteResultat = ProfileStorage.get('print_sec_enabled_compte_resultat_ag') !== 'false';
        const savedIncludeQuitus = ProfileStorage.get('print_sec_enabled_quitus_ag') === 'true';
        const savedAgDate = ProfileStorage.get('print_ag_date') || '';
        const savedTitleFontSize = ProfileStorage.get('print_settings_title_font_size') || 'medium';
        const savedTableFontSize = ProfileStorage.get('print_settings_table_font_size') || 'medium';

        const allCols = [
            { id: 'dateSaisie', label: window.i18n.t('col_date_entry') },
            { id: 'date', label: window.i18n.t('col_date_op') },
            { id: 'desc', label: window.i18n.t('col_description') },
            { id: 'type', label: window.i18n.t('col_type') },
            { id: 'cat', label: window.i18n.t('col_category') },
            { id: 'amount', label: window.i18n.t('col_amount') },
            { id: 'recon', label: window.i18n.t('col_reconciled') },
            { id: 'budget', label: window.i18n.t('col_envelope') },
            { id: 'depuis', label: window.i18n.t('col_from') },
            { id: 'vers', label: window.i18n.t('col_to') },
            { id: 'recurrence', label: window.i18n.t('col_recurrence') },
            { id: 'slip', label: window.i18n.t('col_slip') },
            { id: 'attachments', label: window.i18n.t('col_attachments') }
        ];

        const isOrgMode = window.app && window.app.config && (window.app.config.enable_org_mode === 'true' || window.app.config.enable_org_mode === true);
        const savedHeaderTitle = ProfileStorage.get('print_header_title') || '';
        const savedLogoB64 = ProfileStorage.get('print_header_logo') || null;
        const savedLogoLeft = ProfileStorage.get('print_logo_left') !== 'false';
        const savedLogoRight = ProfileStorage.get('print_logo_right') !== 'false';

        // Définition de l'ensemble des sections disponibles
        const sectionDefs:Record<string,{title:string;isEnabled:boolean;isOrgOnly?:boolean}> = {
            header: {
                title: `🏛️ ${window.i18n.t('export_sec_header') || 'En-tête & Titre du document'}`,
                isEnabled: ProfileStorage.get('print_sec_enabled_header') !== 'false',
                isOrgOnly: true
            },
            compte_resultat_ag: {
                title: `📊 ${window.i18n.t('export_sec_compte_resultat_ag') || 'Compte de Résultat Simplifié (AG)'}`,
                isEnabled: savedIncludeCompteResultat,
                isOrgOnly: true
            },
            kpi: {
                title: `📌 ${window.i18n.t('export_sec_kpi') || 'Synthèse des indicateurs clés (Recettes, Dépenses, Résultat Net)'}`,
                isEnabled: ProfileStorage.get('print_sec_enabled_kpi') !== 'false',
            },
            pie_chart: {
                title: `📊 ${window.i18n.t('export_sec_pie_chart') || 'Graphique Camembert (Répartition des dépenses)'}`,
                isEnabled: savedIncludePieChart,
            },
            bar_chart: {
                title: `📈 ${window.i18n.t('export_sec_bar_chart') || 'Graphique à Barres (Comparatif mensuel)'}`,
                isEnabled: savedIncludeBarChart,
            },
            balance_chart: {
                title: `📉 ${window.i18n.t('export_sec_balance_chart') || 'Évolution du solde'}`,
                isEnabled: ProfileStorage.get('print_sec_enabled_balance_chart') === 'true',
            },
            rhythm: {
                title: `⏱️ ${window.i18n.t('export_sec_rhythm') || 'Moyennes et rythme'}`,
                isEnabled: ProfileStorage.get('print_sec_enabled_rhythm') === 'true',
            },
            balances: {
                title: `💳 ${window.i18n.t('export_sec_balances') || 'Situation des comptes & livrets'}`,
                isEnabled: ProfileStorage.get('print_sec_enabled_balances') !== 'false',
            },
            type_tables: {
                title: `📋 ${window.i18n.t('export_sec_type_tables') || 'Tableaux croisés par Type & Catégories'}`,
                isEnabled: ProfileStorage.get('print_sec_enabled_type_tables') !== 'false',
            },
            transactions_list: {
                title: `📑 ${window.i18n.t('export_sec_transactions_list') || 'Détail des opérations'}`,
                isEnabled: savedIncludeDetails,
            },
            quitus_ag: {
                title: `✍️ ${window.i18n.t('export_sec_quitus_ag') || 'Certification & Quitus d\'Assemblée Générale'}`,
                isEnabled: savedIncludeQuitus,
                isOrgOnly: true
            },
            signature: {
                title: `✍️ ${window.i18n.t('export_sec_signature') || 'Validation & Bloc de signature simple'}`,
                isEnabled: savedIncludeSignature,
                isOrgOnly: true
            }
        };

        const defaultOrder = isOrgMode
            ? ['header', 'compte_resultat_ag', 'kpi', 'pie_chart', 'bar_chart', 'balance_chart', 'rhythm', 'balances', 'type_tables', 'transactions_list', 'quitus_ag', 'signature']
            : ['kpi', 'pie_chart', 'bar_chart', 'balance_chart', 'rhythm', 'balances', 'type_tables', 'transactions_list'];

        const savedOrder = savedList('print_sections_order') ?? defaultOrder.slice();
        defaultOrder.forEach(id => { if (!savedOrder.includes(id)) savedOrder.push(id); });

        const update = () => this.triggerLivePreviewUpdate();
        this._sectionControls = this.renderExportDialog({
            choices:{
                years:availableYears,savedYears:savedYearsTotals,
                includeInactive:ProfileStorage.get('print_settings_include_inactive') !== 'false',
                titleSize:isOrgMode ? savedTitleFontSize : null,tableSize:savedTableFontSize,
                accounts:(window.app.accounts || []).filter(a => !a.is_closed),selectedAccounts:this.selectedAccountIds,
                groups:this._reportGroups(this.data.by_type).map(group => ({...group,selected:savedTypes.includes(group.type),
                    checkedCats:group.categories.filter(cat => !savedCats || savedCats.includes(cat))})),
                t:key => window.i18n.t(key),update,
                changeAccounts:ids => {this._exportAccountIds=ids;this._refreshExportData().then(update);},
                changeSize:(field,value) => {ProfileStorage.set('print_settings_'+field+'_font_size',value);update();},
                saveSelection:(types,cats) => {
                    ProfileStorage.set('print_settings_types',JSON.stringify(types));
                    ProfileStorage.set('print_settings_cats',JSON.stringify(cats));
                },
                changeBreak:(type,value) => ProfileStorage.set('print_type_pagebreak_'+type,value),
            },
            sections:{
                definitions:sectionDefs, columns:allCols, savedCols,
                letterhead:{
                    title:savedHeaderTitle, logo:savedLogoB64, left:savedLogoLeft, right:savedLogoRight, t:key => window.i18n.t(key),
                    save:(key,value) => { ProfileStorage.set(key,value); update(); },
                    remove:() => { ProfileStorage.remove('print_header_logo'); update(); },
                    upload:(input,done) => this._handleLogoUpload(input,logo => { done(logo); update(); }),
                },
                saveColumns:ids => ProfileStorage.set('print_settings_cols',JSON.stringify(ids)),
                applied:name => showToast(window.i18n.t('export_preset_applied_'+name),'success'),
                initialOrder:[...new Set(savedOrder)].filter(id => id.startsWith('page_break_') ||
                    (Object.prototype.hasOwnProperty.call(sectionDefs,id) && (!sectionDefs[id].isOrgOnly || isOrgMode))),
                collapsed:id => ProfileStorage.get('print_sec_collapsed_'+id) !== 'false',
                saveCollapsed:(id,value) => ProfileStorage.set('print_sec_collapsed_'+id,value),
                saveOrder:ids => { ProfileStorage.set('print_sections_order',JSON.stringify(ids)); this.triggerLivePreviewUpdate(); },
                enable:(id,value) => this._onSectionEnableChange(id,value), date:savedAgDate,
                setDate:value => { ProfileStorage.set('print_ag_date',value); this.triggerLivePreviewUpdate(); },
                t:key => window.i18n.t(key),
            },
            onClose:() => {
                clearTimeout(this._previewDebounceTimer);
                this._exportRequest++;
                this._exportPeriod = null;
                this._sectionControls = null;
            },
            org:isOrgMode, years:availableYears, year:savedSelectedYear, start:savedCustomStart ?? '', end:savedCustomEnd ?? '',
            t:key => window.i18n.t(key),
            refreshPreview:update, initialPeriod:savedTabMode, changePeriod:period => this.updateReportPeriod(period),
            changeYear:year => this.onExportYearChange(year), changeDates:(start,end) => this.onExportCustomDatesChange(start,end),
            addBreak:() => this._addPageBreakCard(), print:() => this.executePrint(),
        });

        this._exportAccountIds = this.selectedAccountIds ? [...this.selectedAccountIds] : null;
        this._cachedPrintData = this.data;
        this._cachedPrintTrends = null;
        this._cachedAccounts = undefined;
        this._cachedAllTx = [];
        this.updateReportPeriod(savedTabMode);
        this._fetchExportAuxiliaryData().then(update);
        this.triggerLivePreviewUpdate();
    },

    _reportGroups(byType:Record<string,TypeData>) {
        return Object.entries(byType).map(([type,data]) => {
            const categories = Object.keys(data.categories || {}).sort();
            return {type,categories,checkedCats:categories,selected:true,label:window.app.getTypeLabel(type),
                pageBreak:ProfileStorage.get('print_type_pagebreak_'+type) === 'true'};
        });
    },

    applyExportPreset(preset: string) {
        this._sectionControls?.sections.current?.applyPreset(preset);
    },

    async onExportYearChange(year: string) {
        if (!this._exportPeriod) return;
        this._exportPeriod = {...this._exportPeriod,year};
        ProfileStorage.set('print_settings_selected_year', year);
        await this._refreshExportData();
        this.triggerLivePreviewUpdate();
    },

    async onExportCustomDatesChange(start:string,end:string) {
        if (!this._exportPeriod) return;
        this._exportPeriod = {...this._exportPeriod,start,end};
        this._exportRequest++;
        if (start) ProfileStorage.set('print_settings_custom_start', start);
        if (end) ProfileStorage.set('print_settings_custom_end', end);
        if (start && end && start <= end) {
            await this._refreshExportData();
            this.triggerLivePreviewUpdate();
        }
    },

    async _fetchExportAuxiliaryData() {
        const dialog = this._sectionControls;
        try {
            const [accs, budgets, transactions] = await Promise.all([
                API.get<ReportAccount[]>('/api/stats/accounts'),
                API.get<Parameters<typeof transactionBudgetMaps>[0]>('/api/budgets/'),
                API.get<LedgerTransaction[]>('/api/transactions/?limit=10000')
            ]);
            if (dialog !== this._sectionControls) return;
            this._cachedAccounts = accs || [];
            this._cachedAllTx = transactions || [];

            this._cachedAccountsMap = Object.fromEntries((accs || []).map(a => [a.id,a.name]));
            const {budgetsMap, categoryToBudgetMap} = transactionBudgetMaps(budgets || []);
            this._cachedBudgetsMap = budgetsMap;
            this._cachedCategoryToBudgetMap = categoryToBudgetMap;
        } catch (e) {
            console.error("Erreur de chargement des comptes et opérations du rapport", e);
        }
    },

    _refreshExportData() {
        this._pendingExport = this._fetchExportData();
        return this._pendingExport;
    },

    async _fetchExportData() {
        const period = this._exportPeriod;
        if (!period) return;
        const request = ++this._exportRequest;
        const {year:selectedYear,start:customStart,end:customEnd} = period;
        const useCustom = period.mode === 'custom';
        if (useCustom && (!customStart || !customEnd || customStart > customEnd)) return;
        const exportAccIds = this._exportAccountIds;

        let url = useCustom
            ? `/api/stats/categories_by_month?reconciled=${this.reconciled}&date_start=${customStart}&date_end=${customEnd}`
            : `/api/stats/categories_by_month?reconciled=${this.reconciled}&year=${selectedYear}`;
        if (exportAccIds && exportAccIds.length > 0) url += `&account_ids=${exportAccIds.join(',')}`;

        try {
            const [res,trends] = await Promise.all([
                API.get<ReportData>(url),
                analyticsPrintCharts.fetchTrends(this,period).catch(() => null),
            ]);
            if (request !== this._exportRequest) return;
            this._cachedPrintTrends = trends;
            if (res && res.by_type) {
                this._cachedPrintData = res;
                this._sectionControls?.choices.current?.replaceGroups(this._reportGroups(res.by_type));
            }
        } catch (e) {
            if (request !== this._exportRequest) return;
            this._cachedPrintData = null;
            console.error("Erreur de chargement des données du rapport", e);
        }
    },

    triggerLivePreviewUpdate() {
        if (!this._exportPeriod) return;
        if (this._previewDebounceTimer) clearTimeout(this._previewDebounceTimer);
        this._previewDebounceTimer = window.setTimeout(() => {
            this._renderLivePreview();
        }, 80);
    },

    async _renderLivePreview() {
        if (!this._sectionControls) return;
        const options = this._gatherExportOptions();
        if (!this._cachedPrintData) return;
        options.printData = this._cachedPrintData ?? undefined;
        options.accounts = this._cachedAccounts || window.app.accounts || [];
        options.allTx = this._cachedAllTx || [];
        options.accountsMap = this._cachedAccountsMap || {};
        options.budgetsMap = this._cachedBudgetsMap || {};
        options.categoryToBudgetMap = this._cachedCategoryToBudgetMap || {};
        options.printTrends = this._cachedPrintTrends || null;


        this._sectionControls?.paper.current?.preview(this._buildReportHTML(options));
    },

    _gatherExportOptions():ExportSettings {
        const isOrgMode = window.app && window.app.config && (window.app.config.enable_org_mode === 'true' || window.app.config.enable_org_mode === true);
        const tabMode = this._exportPeriod?.mode ?? 'year';
        const useCustomRange = tabMode === 'custom';
        const selectedYear = this._exportPeriod?.year || null;
        const customStart = useCustomRange ? this._exportPeriod?.start || null : null;
        const customEnd = useCustomRange ? this._exportPeriod?.end || null : null;

        const {selectedYearsTotals,selectedTypes,selectedCats,includeInactive,titleFontSize,tableFontSize,
            selectedBalanceIds,typesWithExclusions,typePageBreaks} = this._sectionControls!.choices.current!.snapshot();
        const sections = this._sectionControls!.sections.current!.snapshot();
        const selectedCols = sections.columns;
        const isSecChecked = (secId:string) => sections.order.includes(secId) && !!sections.enabled[secId];

        const includeDetails = isSecChecked('transactions_list');
        const includePieChart = isSecChecked('pie_chart');
        const includeBarChart = isSecChecked('bar_chart');
        const includeSignature = isSecChecked('signature');
        const includeCompteResultatAg = isSecChecked('compte_resultat_ag');
        const includeQuitusAg = isSecChecked('quitus_ag');

        const headerTitle = sections.title.trim();
        const headerLogoB64 = ProfileStorage.get('print_header_logo') || null;
        const logoLeft = ProfileStorage.get('print_logo_left') !== 'false';
        const logoRight = ProfileStorage.get('print_logo_right') !== 'false';
        const agDate = sections.date;

        const orderedSectionIds = sections.order;

        return {
            isOrgMode,
            tabMode,
            useCustomRange,
            selectedYear,
            customStart,
            customEnd,
            selectedYearsTotals,
            selectedTypes,
            selectedCats,
            selectedCols,
            typesWithExclusions,
            includeInactive,
            includeDetails,
            includePieChart,
            includeBarChart,
            includeSignature,
            includeCompteResultatAg,
            includeQuitusAg,
            titleFontSize,
            tableFontSize,
            headerTitle,
            headerLogoB64,
            logoLeft,
            logoRight,
            agDate,
            exportAccIds: this._exportAccountIds,
            selectedBalanceIds,
            orderedSectionIds,
            typePageBreaks,
            isSecChecked
        };
    },

    updateReportPeriod(mode: 'year' | 'custom') {
        if (!this._exportPeriod) return;
        this._exportPeriod = {...this._exportPeriod,mode};
        ProfileStorage.set('print_settings_tab_mode', mode);
        this._refreshExportData().then(() => this.triggerLivePreviewUpdate());
    },

    _moveSectionCard(secId:string,direction:number) {
        this._sectionControls?.sections.current?.move(secId,direction);
    },

    _toggleSectionCard(secId:string) {
        this._sectionControls?.sections.current?.toggle(secId);
    },

    _onSectionEnableChange(secId: string, isChecked: boolean) {
        ProfileStorage.set(`print_sec_enabled_${secId}`, isChecked);
        if (secId === 'signature') ProfileStorage.set('print_settings_include_signature', isChecked);
        if (secId === 'pie_chart') ProfileStorage.set('print_settings_include_pie_chart', isChecked);
        if (secId === 'bar_chart') ProfileStorage.set('print_settings_include_bar_chart', isChecked);
        if (secId === 'transactions_list') ProfileStorage.set('print_settings_include_details', isChecked);
        if (secId === 'compte_resultat_ag') ProfileStorage.set('print_sec_enabled_compte_resultat_ag', isChecked);
        if (secId === 'quitus_ag') ProfileStorage.set('print_sec_enabled_quitus_ag', isChecked);

        if (secId === 'transactions_list' && isChecked && (!this._cachedAllTx || this._cachedAllTx.length === 0)) {
            this._fetchExportAuxiliaryData().then(() => this.triggerLivePreviewUpdate());
        } else if ((secId === 'balance_chart' || secId === 'rhythm') && isChecked && !this._cachedPrintTrends && analyticsPrintCharts) {
            this._refreshExportData().then(() => this.triggerLivePreviewUpdate());
        } else {
            this.triggerLivePreviewUpdate();
        }
    },

    _addPageBreakCard() {
        this._sectionControls?.sections.current?.addBreak();
    },

    async executePrint() {
        const dialog = this._sectionControls;
        const period = this._exportPeriod;
        if (!dialog || !period) return;

        // Validation
        if (period.mode === 'custom') {
            if (!period.start || !period.end) {
                showToast(window.i18n.t('analytics_err_dates_required') || "Veuillez saisir les dates de début et de fin pour la période personnalisée.", "error");
                return;
            }
            if (period.start > period.end) {
                showToast(window.i18n.t('analytics_err_date_order') || "La date de début doit être antérieure à la date de fin.", "error");
                return;
            }
        } else {
            if (!period.year) {
                showToast(window.i18n.t('analytics_err_year_required') || "Veuillez sélectionner une année à afficher.", "error");
                return;
            }
        }

        const request = this._exportRequest;
        await Promise.all([this._pendingExport,this._cachedAccounts ? undefined : this._fetchExportAuxiliaryData()]);
        if (request !== this._exportRequest || this._sectionControls !== dialog || this._exportPeriod !== period) return;
        if (!this._cachedPrintData || !this._cachedAccounts) {
            showToast(window.i18n.t('analytics_no_data'),'error');
            return;
        }
        const options = this._gatherExportOptions();
        // Mémoriser les choix utilisateur
        ProfileStorage.set('print_settings_tab_mode', options.tabMode);
        if (options.selectedYear) ProfileStorage.set('print_settings_selected_year', options.selectedYear);
        if (options.customStart) ProfileStorage.set('print_settings_custom_start', options.customStart);
        if (options.customEnd) ProfileStorage.set('print_settings_custom_end', options.customEnd);
        ProfileStorage.set('analytics_years_totals', JSON.stringify(options.selectedYearsTotals));
        ProfileStorage.set('print_settings_types', JSON.stringify(options.selectedTypes));
        ProfileStorage.set('print_settings_cats', JSON.stringify(options.selectedCats));
        ProfileStorage.set('print_settings_cols', JSON.stringify(options.selectedCols));
        ProfileStorage.set('print_settings_include_details', options.includeDetails);
        ProfileStorage.set('print_settings_include_pie_chart', options.includePieChart);
        ProfileStorage.set('print_settings_include_bar_chart', options.includeBarChart);
        ProfileStorage.set('print_settings_include_signature', options.includeSignature);
        ProfileStorage.set('print_settings_title_font_size', options.titleFontSize);
        ProfileStorage.set('print_settings_table_font_size', options.tableFontSize);

        options.printData = this._cachedPrintData;
        options.allTx = this._cachedAllTx || [];
        options.accountsMap = this._cachedAccountsMap || {};
        options.budgetsMap = this._cachedBudgetsMap || {};
        options.categoryToBudgetMap = this._cachedCategoryToBudgetMap || {};
        options.accounts = this._cachedAccounts || window.app.accounts || [];
        options.printTrends = this._cachedPrintTrends || null;


        clearToasts();
        dialog.paper.current?.print(this._buildReportHTML(options));
    },

    /** Bug #8 : Gestion de l'import de logo — conversion en base64 et sauvegarde dans localStorage */
    _handleLogoUpload(input: HTMLInputElement, done:(logo:string)=>void) {
        const file = input.files && input.files[0];
        if (!file) return;
        // Vérification type
        if (!file.type.startsWith('image/')) {
            showToast(window.i18n.t('analytics_err_logo_format') || 'Fichier non supporté. Veuillez importer une image (PNG, JPG, SVG…).', 'error');
            return;
        }
        // Vérification taille (max 2 Mo)
        if (file.size > 2 * 1024 * 1024) {
            showToast(window.i18n.t('analytics_err_logo_size') || 'Logo trop volumineux (max 2 Mo). Veuillez réduire la taille du fichier.', 'error');
            return;
        }
        const reader = new FileReader();
        const img = new Image();
        reader.onload = () => {
            const b64 = reader.result;
            if (typeof b64 !== 'string') return;
            // Resize via canvas pour garantir max-height:80px sur le print
            img.onload = () => {
                const maxH = 200; // pixels max en storage (réduit la taille base64)
                let { width, height } = img;
                if (height > maxH) {
                    width = Math.round(width * maxH / height);
                    height = maxH;
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
                const resizedB64 = canvas.toDataURL('image/png');
                ProfileStorage.set('print_header_logo', resizedB64);
                done(resizedB64);
                showToast(window.i18n.t('analytics_logo_saved') || 'Logo importé et enregistré ✅', 'success');
            };
            img.src = b64;
        };
        reader.readAsDataURL(file);
        return () => {
            reader.onload = null;
            img.onload = null;
            if (reader.readyState === FileReader.LOADING) reader.abort();
        };
    },

    _generateSignatureBlockHTML() {
        const isOrgMode = window.app && window.app.config && (window.app.config.enable_org_mode === 'true' || window.app.config.enable_org_mode === true);
        if (!isOrgMode) return '';

        const userName = window.app?.currentUser || 'Trésorier';
        const now = new Date();
        const pad = (n:number) => n < 10 ? '0'+n : n;
        const dateStr = `${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()} à ${pad(now.getHours())}:${pad(now.getMinutes())}`;

        return `
        <div style="margin-top:24px; padding:16px; border:1px dashed #cbd5e1; border-radius:10px; background:#f8fafc; page-break-inside:avoid;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:20px;">
                <div style="flex:1;">
                    <div style="font-size:12px; font-weight:700; text-transform:uppercase; color:#475569; margin-bottom:6px;">
                        ${window.i18n.t('print_signature_audit_title') || 'Validation & Certificats de Trésorerie'}
                    </div>
                    <div style="font-size:11px; color:#64748b; line-height:1.4;">
                        ${window.i18n.t('print_signature_audit_desc') || 'Document certifié exact et conforme aux écritures comptables enregistrées dans OmniBank Local.'}
                    </div>
                    <div style="font-size:11px; font-weight:600; margin-top:8px; color:#0f172a;">
                        Émis par : <span style="color:#0f172a;">${window.escapeHtml(userName)}</span> — le <span style="color:#0f172a;">${dateStr}</span>
                    </div>
                </div>
                <div style="width:200px; height:80px; border:1px solid #cbd5e1; border-radius:8px; padding:8px; background:#fff; display:flex; flex-direction:column; justify-content:space-between;">
                    <span style="font-size:10px; color:#64748b; font-weight:600; text-transform:uppercase;">Signature / Cachet</span>
                </div>
            </div>
        </div>`;
    }
});

export const analyticsView = Object.assign(analyticsQuery,exportServices);
