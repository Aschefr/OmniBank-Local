import {controllerMethods} from '../controllerMethods.ts';
import type {AnalyticsProps} from './AnalyticsScreen';
import type {Amounts, ReportData, TypeData} from './report';

interface Host {showExportModal():void; onYearToggle(year:string, checked:boolean):void}
interface Style {emoji:string; color:string; sign:string}
function maxMagnitude(categories:Record<string,Amounts>) {
    let max = 0;
    for (const values of Object.values(categories)) {
        for (const value of Object.values(values)) max = Math.max(max, Math.abs(value));
    }
    return max;
}

export const analyticsTable = controllerMethods<Host>()({
    selectedYears:null as string[] | null,
    customAllowed:false,
    _measureCtx:null as CanvasRenderingContext2D | null,
    data: null as ReportData | null,
    months: null as number | null,
    reconciled: 'all',
    selectedYear: new Date().getFullYear() as number | null,
    selectedAccountIds: null as number[] | null,  // null = all accounts
    _catColWidth: null as number | null,        // persisted category column width (px)
    _resizing: false,
    customRange: { enabled: false, start: null as string | null, end: null as string | null },  // day-granularity custom period
    _cachedQueryKey: null as string | null,
    displayMode: 'tables',     // 'tables' | 'charts', relu par profil dans init()

    TYPE_CONFIG: {
        'expense_var': { emoji: '🛍️', color: '#f59e0b', sign: '-' },
        'expense_fixed': { emoji: '📋', color: '#ef4444', sign: '-' },
        'income': { emoji: '💰', color: '#10b981', sign: '+' },
        'transfer': { emoji: '🔁', color: '#6366f1', sign: '±' },
        'neutral': { emoji: '⚪', color: '#6b7280', sign: '' },
    } as Record<string,Style>,

    screenProps(): AnalyticsProps {
        return {
            mode: this.displayMode, period: this.selectedYear ? 'y' + this.selectedYear : 'm' + (this.months ?? 1),
            reconciled: this.reconciled, years: (this.data?.years || []).slice().reverse().map(String),
            selectedYears: this.selectedYears, accounts: (window.app.accounts || []).filter(a => !a.is_closed),
            selectedAccounts: this.selectedAccountIds, customAllowed: this.customAllowed, custom: this.customRange,
            actions: this, t: key => window.i18n.t(key),
        };
    },

    refreshControls() {
        window.app.mountedScreen?.updateAnalytics?.(this.screenProps());
    },

    setDisplayMode(mode: string) {
        this.displayMode = mode === 'charts' ? 'charts' : 'tables';
        ProfileStorage.set('analytics_display_mode', this.displayMode);
        this.refreshControls();
        this.renderAll();
    },

    async init() {
        // Choix par profil : relu à chaque ouverture de la vue
        this.displayMode = ProfileStorage.get('analytics_display_mode') === 'charts' ? 'charts' : 'tables';
        this.customAllowed = false;
        const savedReconciled = ProfileStorage.get('analytics_reconciled');
        if (savedReconciled) this.reconciled = savedReconciled;

        const savedPeriod = ProfileStorage.get('analytics_period');
        if (savedPeriod) {
            if (savedPeriod.startsWith('y')) {
                this.selectedYear = parseInt(savedPeriod.slice(1));
                this.months = null;
            } else if (savedPeriod.startsWith('m')) {
                this.selectedYear = null;
                this.months = parseInt(savedPeriod.slice(1));
            }
        }

        // Restore saved category column width
        const savedColWidth = ProfileStorage.get('analytics_cat_col_width');
        this._catColWidth = savedColWidth ? parseInt(savedColWidth) : null;

        // Restore selected years
        let savedSelectedYears;
        try { savedSelectedYears = JSON.parse(ProfileStorage.get('analytics_years_totals') ?? 'null'); } catch (e) { }
        if (Array.isArray(savedSelectedYears)) {
            this.selectedYears = savedSelectedYears.map(String);
        } else {
            this.selectedYears = null;
        }

        // Restore custom range state
        const crEnabled = ProfileStorage.get('analytics_custom_range_enabled') === 'true';
        const crStart = ProfileStorage.get('analytics_custom_range_start');
        const crEnd = ProfileStorage.get('analytics_custom_range_end');
        this.customRange = { enabled: crEnabled, start: crStart, end: crEnd };

        // Reset account filter (all selected)
        this.selectedAccountIds = null;

        // Render account bar immediately
        this.renderAccountBar();

        // Show custom period toggle only if org license is active (non-blocking)
        if (window.LicenseManager && typeof window.LicenseManager.getStatus === 'function') {
            window.LicenseManager.getStatus().then(license => {
                this.customAllowed = !!license?.active;
                this.refreshControls();
            }).catch(() => {});
        }

        // SWR : Rendu instantané si des données correspondant à la requête actuelle sont déjà en mémoire
        const currentQueryKey = this._buildQueryUrl();
        let didSWR = false;
        if (this._cachedQueryKey === currentQueryKey && this.data && this.data.by_type && Object.keys(this.data.by_type).length > 0) {
            this.refreshControls();
            this.renderAll(false);
            didSWR = true;
        }

        await this.loadData(didSWR);
    },

    async renderAccountBar() {
        const bar = document.getElementById('analyticsAccountBar');
        if (!bar) return;
        // Ensure accounts are loaded (may not be on F5 due to race with refreshSidebar)
        if (!window.app.accounts || window.app.accounts.length === 0) {
            try {
                window.app.accounts = await API.get('/api/stats/accounts');
            } catch (e) { /* silent */ }
        }
        this.refreshControls();
    },

    toggleAllAccounts() {
        this.selectedAccountIds = null;
        this.renderAccountBar();
        this.loadData();
    },

    toggleAccount(id: number) {
        const accounts = (window.app.accounts || []).filter(a => !a.is_closed);
        const allIds = accounts.map(a => a.id);

        if (!this.selectedAccountIds) {
            // Was "all" — select only this one
            this.selectedAccountIds = [id];
        } else if (this.selectedAccountIds.includes(id)) {
            // Deselect this account
            this.selectedAccountIds = this.selectedAccountIds.filter(i => i !== id);
            // If none left, go back to all
            if (this.selectedAccountIds.length === 0) this.selectedAccountIds = null;
        } else {
            // Add this account to selection
            this.selectedAccountIds.push(id);
            // If all are selected, switch to "all" mode
            if (this.selectedAccountIds.length >= allIds.length) this.selectedAccountIds = null;
        }

        this.renderAccountBar();
        this.loadData();
    },

    async changeFilter(key: string, val: string) {
        if (key === 'reconciled') {
            this.reconciled = val;
            ProfileStorage.set('analytics_reconciled', val);
        }
        if (key === 'period') {
            ProfileStorage.set('analytics_period', val);
            if (val.startsWith('y')) {
                this.selectedYear = parseInt(val.slice(1));
                this.months = null;
            } else if (val.startsWith('m')) {
                this.selectedYear = null;
                this.months = parseInt(val.slice(1));
            }
        }
        this.refreshControls();
        await this.loadData();
    },

    onCustomRangeToggle(enabled: boolean) {
        this.customRange.enabled = enabled;
        ProfileStorage.set('analytics_custom_range_enabled', enabled);
        if (enabled) {
            if (!this.customRange.start) {
                // Default: first day of year to today
                const now = new Date();
                const startDate = `${now.getFullYear()}-01-01`;
                const endDate = now.toISOString().split('T')[0];
                this.customRange.start = startDate;
                this.customRange.end = endDate;
                ProfileStorage.set('analytics_custom_range_start', startDate);
                ProfileStorage.set('analytics_custom_range_end', endDate);
            }
        }
        this.refreshControls();
        this.loadData();
    },

    onCustomRangeChange() {
        const start = document.querySelector<HTMLInputElement>('#analyticsCustomStart')?.value || null;
        const end = document.querySelector<HTMLInputElement>('#analyticsCustomEnd')?.value || null;
        // Validation : ne pas envoyer si l'une des dates est absente ou si end < start
        if (start && end) {
            if (start > end) {
                showToast(window.i18n.t('error_date_range_invalid') || 'End date must be after start date.', 'error');
                return;
            }
        }
        this.customRange.start = start;
        this.customRange.end = end;
        if (start) ProfileStorage.set('analytics_custom_range_start', start);
        if (end) ProfileStorage.set('analytics_custom_range_end', end);
        // Ne charger que si les deux dates sont présentes (sinon attendre la deuxième saisie)
        if (start && end) this.loadData();
    },

    _buildQueryUrl() {
        let url = `/api/stats/categories_by_month?reconciled=${this.reconciled}`;
        if (this.selectedAccountIds) {
            url += `&account_ids=${this.selectedAccountIds.join(',')}`;
        }
        if (this.customRange.enabled && this.customRange.start && this.customRange.end) {
            url += `&date_start=${this.customRange.start}&date_end=${this.customRange.end}`;
        } else if (this.selectedYear) {
            url += `&year=${this.selectedYear}`;
        } else {
            url += `&months=${this.months}`;
        }
        return url;
    },

    async loadData(preserveScroll = false) {
        try {
            const url = this._buildQueryUrl();
            const data = await API.get<ReportData>(url);
            if (url !== this._buildQueryUrl()) return;
            this.data = data;
            this._cachedQueryKey = url;
            this.refreshControls();
            this.renderAll(preserveScroll);
        } catch (e) {
            const container = document.getElementById('analyticsContainer');
            if (container && !this.data) {
                container.innerHTML =
                    `<p style="color:var(--color-expense);padding:20px;">${window.i18n.t('title_error')} : ${window.escapeHtml(e instanceof Error ? e.message : String(e))}</p>`;
            }
        }
    },

    formatShortMonth(mk: string) {
        const [y, m] = mk.split('-');
        const d = new Date(parseInt(y), parseInt(m) - 1, 1);
        return d.toLocaleDateString(window.i18n.currentLang === 'en' ? 'en-US' : 'fr-FR', { month: 'short', year: '2-digit' });
    },

    formatMonthHeader(mk: string, forPrint = false) {
        if (!forPrint) return this.formatShortMonth(mk);
        const [y, m] = mk.split('-');
        const d = new Date(parseInt(y), parseInt(m) - 1, 1);
        const lang = (window.i18n && window.i18n.currentLang === 'en') ? 'en-US' : 'fr-FR';
        const raw = d.toLocaleDateString(lang, { month: 'short' }).replace('.', '').trim();
        return raw.charAt(0).toUpperCase() + raw.slice(1);
    },

    renderAll(preserveScroll = false) {
        const container = document.getElementById('analyticsContainer');
        if (!container) return;
        if (!this.data || !this.data.by_type || (Object.keys(this.data.by_type).length === 0 && this.displayMode !== 'charts')) {
            container.innerHTML = `<p style="color:var(--text-muted);padding:20px;">${window.i18n.t('analytics_no_data')}</p>`;
            return;
        }

        const scrollX = preserveScroll ? container.scrollLeft : 0;
        const scrollY = preserveScroll ? container.scrollTop : 0;

        const { months, years, by_type } = this.data;
        const revYears = (years || []).slice().reverse();

        // Dynamically build and render years in the popover
        this.refreshControls();

        if (this.displayMode === 'charts' && window.AnalyticsCharts) {
            if (this._floatCleanup) { this._floatCleanup(); this._floatCleanup = null; }
            window.AnalyticsCharts.render(container, this.data);
            return;
        }
        if (window.AnalyticsCharts) window.AnalyticsCharts.stop();

        const sections = [];
        for (const [txType, typeData] of Object.entries(by_type)) {
            sections.push(this.renderTypeTable(txType, typeData, months, revYears));
        }
        container.innerHTML = sections.join('');
        this._initFloatingHeaders(container);

        if (preserveScroll) {
            container.scrollLeft = scrollX;
            container.scrollTop = scrollY;
        }
    },

    // Floating table headers (shared module: js/floating_header.js)
    _floatCleanup: null as (() => void) | null,

    _initFloatingHeaders(root: HTMLElement) {
        if (this._floatCleanup) this._floatCleanup();
        const specs = [...root.querySelectorAll<HTMLElement>('[data-type]')].map(card => {
            const box = card.querySelector<HTMLElement>('.analytics-table-scroll-container');
            const head = box && box.querySelector('thead');
            return head ? { card, box, head, wrapClass: 'analytics-table-scroll-container' } : null;
        }).filter(spec => spec !== null);
        this._floatCleanup = window.FloatingHeaders.attach(specs);
    },

    // Text width in px (canvas, no layout needed) — used to size columns so amounts never overlap or get cut
    _measureText(text: string, px: number, weight = 400, family = getComputedStyle(document.body).fontFamily) {
        const ctx = (this._measureCtx = this._measureCtx || document.createElement('canvas').getContext('2d')!);
        ctx.font = `${weight} ${px}px ${family}`;
        return ctx.measureText(text).width;
    },

    // Print: size month/year columns from their real content; shrink the font only if A4 portrait cannot hold them
    _fitPrintColumns(categories: Record<string,Amounts>, months: string[], displayYears: string[], totals_per_month: Amounts, annual_by_cat: Record<string,Amounts>, annual_totals_per_year: Amounts, fontPx: number, signed = false) {
        const money = (v:number) => this._cellMoney(v, signed, '—');
        const catNames = Object.keys(categories);
        const cols = [
            ...months.map(mk => ({
                strings: [this.formatMonthHeader(mk, true), ...catNames.map(c => money(categories[c][mk] || 0)), money(totals_per_month[mk] || 0)],
                extra: 0
            })),
            ...displayYears.map(yr => ({
                strings: ['TOT.', String(yr), ...catNames.map(c => money(((annual_by_cat || {})[c] || {})[yr] || 0)), money((annual_totals_per_year || {})[yr] || 0)],
                extra: 3 // left separator
            }))
        ];
        const AVAIL = 700;   // A4 portrait minus 10 mm margins is ~718 px
        const CAT_MIN = 78;
        const PRINT_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
        const widthsAt = (fs:number) => cols.map(c => Math.ceil(Math.max(...c.strings.map(s => this._measureText(s, fs, 700, PRINT_FONT))) * 1.06) + 6 + c.extra);
        let fs = fontPx;
        let widths = widthsAt(fs);
        const sum = (w:number[]) => w.reduce((a, b) => a + b, 0);
        while (fs > 6 && sum(widths) + CAT_MIN > AVAIL) {
            fs -= 0.25;
            widths = widthsAt(fs);
        }
        return { fontPx: fs, widths, catW: Math.max(CAT_MIN, Math.floor(AVAIL - sum(widths))) };
    },

    // Montant d'une cellule : tiret si nul ; « + » devant un transfert reçu quand les montants sont signés
    _cellMoney(v: number, signed: boolean, empty: string) {
        if (!v) return empty;
        return `${signed && v > 0 ? '+' : ''}${formatCurrency(v)}`;
    },

    renderTypeTable(txType: string, typeData: TypeData, months: string[], years: string[], showInactive = false, forPrint = false, printFontPx = 8.5, yearFilter?:string[] | null) {
        const selectedYears = yearFilter === undefined ? this.selectedYears : yearFilter;
        const cfg = { ...(this.TYPE_CONFIG[txType] || { emoji: '•', color: 'var(--text-muted)', sign: '' }) };
        const savedColor = ProfileStorage.get('analytics_color_' + txType);
        if (savedColor) cfg.color = savedColor;
        const { categories, totals_per_cat, totals_per_month, grand_total, annual_by_cat, annual_totals_per_year, inactive_by_cat } = typeData;
        // Transferts d'un compte filtré : montants signés (+ reçu, − envoyé) au lieu de « ± »
        const signed = !!typeData.signed;
        const dash = '<span style="color:var(--text-muted);">—</span>';

        const isExpense = ['expense_fixed', 'expense_var'].includes(txType);
        const isIncome = txType === 'income';
        const translatedType = window.app.getTypeLabel(txType);

        // Load gradient setting (default is 1.0)
        const sliderVal = parseFloat(ProfileStorage.get('analytics_gradient_' + txType) || '1.0');
        const mappedVal = 2.0 - sliderVal;
        const p = this.mapSliderToExponent(mappedVal);
        const isProp = sliderVal >= 0.98 && sliderVal <= 1.02;
        let currentLabel = '';
        if (isProp) {
            currentLabel = window.i18n.t('analytics_gradient_prop') || 'Proportional';
        } else if (sliderVal > 1.02) {
            currentLabel = `${window.i18n.t('analytics_gradient_log') || 'Logarithmic'} (${p.toFixed(2)})`;
        } else {
            currentLabel = `${window.i18n.t('analytics_gradient_exp') || 'Exponential'} (${p.toFixed(2)})`;
        }

        // Max for heatmap
        const maxVal = maxMagnitude(categories);

        const hb = `${cfg.color}22`;
        const hbd = `${cfg.color}44`;
        const annualSep = '3px solid rgba(255,255,255,0.15)';

        const displayYears = years.filter(yr => !selectedYears || selectedYears.includes(yr.toString()));

        // Catégories inactives : existantes dans l'historique global mais sans données sur la période filtrée.
        // Triées par total historique décroissant (même ordre que le backend).
        const inactiveCatEntries = Object.entries(inactive_by_cat || {});
        const hasInactive = inactiveCatEntries.length > 0;

        const monthHeaders = months.map(mk => {
            const mLabel = forPrint ? this.formatMonthHeader(mk, true) : this.formatShortMonth(mk);
            const mStyle = forPrint
                ? `text-align:right;white-space:nowrap;border-bottom:1px solid ${hbd};background:var(--bg-surface);`
                : `text-align:right;white-space:nowrap;border-bottom:1px solid ${hbd};position:sticky;top:0;background:var(--bg-surface);z-index:20;`;
            return `<th data-year="${mk.split('-')[0]}" data-col-type="month" style="${mStyle}">${mLabel}</th>`;
        }).join('');

        const yearHeaders = displayYears.map(yr => {
            const yrStyle = forPrint
                ? `text-align:right;white-space:normal;line-height:1.2;padding-top:4px;padding-bottom:4px;border-left:${annualSep};border-bottom:1px solid ${hbd};color:var(--text-main);background:${hb};`
                : `text-align:right;white-space:normal;line-height:1.2;padding-top:8px;padding-bottom:8px;border-left:${annualSep};border-bottom:1px solid ${hbd};color:var(--text-main);background:${hb};position:sticky;top:0;z-index:20;backdrop-filter:blur(5px);`;
            return `<th data-year="${yr}" data-col-type="year" style="${yrStyle}">TOT.<span class="year-br"></span>${yr}</th>`;
        }).join('');

        const fit = forPrint ? this._fitPrintColumns(categories, months, displayYears, totals_per_month, annual_by_cat, annual_totals_per_year, printFontPx, signed) : null;
        // Screen: unless the user resized it, the category column fits the longest name
        const longestCat = Object.keys(categories).concat(inactiveCatEntries.map(([c]) => c))
            .reduce((m, c) => Math.max(m, this._measureText(c, 13, 500)), 0);
        const catW = fit ? fit.catW : (this._catColWidth || Math.min(320, Math.max(140, Math.ceil(longestCat) + 40)));
        const catStyle = `text-align:left;width:${catW}px;min-width:${forPrint ? '70px' : '60px'};max-width:${forPrint ? '135px' : '500px'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid ${hbd};position:${forPrint ? 'static' : 'sticky'};left:0;background:var(--bg-surface);z-index:15;box-shadow:${forPrint ? 'none' : '3px 0 6px rgba(0,0,0,0.2)'};box-sizing:border-box;`;
        const catHeaderStyle = `text-align:left;width:${catW}px;min-width:${forPrint ? '70px' : '60px'};max-width:${forPrint ? '135px' : '500px'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid ${hbd};position:${forPrint ? 'static' : 'sticky'};left:0;top:0;background:var(--bg-surface);z-index:30;box-shadow:${forPrint ? 'none' : '3px 0 6px rgba(0,0,0,0.2)'};box-sizing:border-box;`;

        let html = `
        <div data-type="${txType}" style="border:1px solid ${hbd};border-radius:12px;${fit ? `display:block;page-break-inside:auto;break-inside:auto;margin-bottom:20px;--print-table-size:${fit.fontPx}px;` : 'display:flex;flex-direction:column;'}">
            <div class="analytics-card-header" style="background:${hb};border-bottom:1px solid ${hbd};">
                <div class="analytics-card-header-top">
                    <span class="analytics-card-title">${cfg.emoji} ${translatedType}</span>
                    <div class="analytics-card-stats">
                        <span class="privacy-blur analytics-card-total">${window.i18n.t('analytics_total_period')} : ${signed ? this._cellMoney(grand_total, true, formatCurrency(0)) : cfg.sign + formatCurrency(grand_total)}</span>
                        ${hasInactive ? `<button data-inactive-btn="${txType}" class="btn btn-secondary print-hide analytics-inactive-btn" onclick="window.AnalyticsView.toggleInactiveRows('${txType}')" title="${window.i18n.t('analytics_inactive_cats_tooltip') || 'Catégories sans activité sur cette période — présentes dans l\'historique'}">👁 ${inactiveCatEntries.length} ${window.i18n.t('analytics_inactive_cats') || 'inactives'}</button>` : ''}
                    </div>
                </div>
                <div class="print-hide analytics-card-controls">
                    <!-- Bloc Gradient -->
                    <div class="analytics-gradient-control">
                        <span class="analytics-control-label" data-i18n="analytics_gradient_label">${window.i18n.t('analytics_gradient_label') || 'Gradient:'}</span>
                        <input type="range" min="0.0" max="2.0" value="${sliderVal}" step="0.01" class="analytics-slider" oninput="window.AnalyticsView.onGradientChange('${txType}', this.value)">
                        <span class="reset-gradient-btn" style="cursor:pointer;opacity:0.6;font-size:11px;transition:opacity 0.2s, visibility 0.2s;visibility:${isProp ? 'hidden' : 'visible'};" title="Réinitialiser (Proportionnel)" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=0.6" onclick="window.AnalyticsView.onGradientChange('${txType}', '1.0'); this.parentElement.querySelector('input[type=range]').value = '1.0';">↺</span>
                        <span class="gradient-label-value">${currentLabel}</span>
                    </div>

                    <!-- Séparateur -->
                    <div class="analytics-control-sep"></div>

                    <!-- Bloc Couleur -->
                    <div class="analytics-color-control">
                        <span class="analytics-control-label" data-i18n="analytics_color_label">${window.i18n.t('analytics_color_label') || 'Color:'}</span>
                        <input type="color" value="${cfg.color}" class="analytics-color-input" title="Changer la couleur du tableau" oninput="window.AnalyticsView.onColorChange('${txType}', this.value)">
                        <span class="reset-color-btn" style="cursor:pointer;opacity:0.6;font-size:11px;transition:opacity 0.2s, display 0.2s;display:${savedColor ? 'inline' : 'none'};" title="Restaurer la couleur par défaut" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=0.6" onclick="ProfileStorage.remove('analytics_color_${txType}'); window.AnalyticsView.renderAll();">⟲</span>
                    </div>
                </div>
            </div>
            <div class="analytics-table-scroll-container" style="${forPrint ? 'overflow:visible;' : 'overflow-x:auto;overflow-y:hidden;'}flex-grow:1;border-bottom-left-radius:12px;border-bottom-right-radius:12px;">
            <table class="data-table" style="${forPrint ? 'width:100%;table-layout:fixed;' : 'width:100%;table-layout:auto;'}border-radius:0;border:none;margin:0;border-collapse:separate;border-spacing:0;">
            ${forPrint ? `<colgroup><col style="width:${fit!.catW}px">${fit!.widths.map(w => `<col style="width:${w}px">`).join('')}</colgroup>` : ''}
            <thead><tr style="background:var(--bg-surface);">
                <th data-col-type="cat" style="${catHeaderStyle}" data-i18n="analytics_th_category">${window.i18n.t('analytics_th_category')}<span class="col-resize-handle" onmousedown="window.AnalyticsView._startResize(event)"></span></th>
                ${monthHeaders}
                ${yearHeaders}
            </tr></thead>
            <tbody>`;

        for (const [cat, catData] of Object.entries(categories)) {
            const catTotal = totals_per_cat[cat] || 0;
            const annCat = (annual_by_cat || {})[cat] || {};

            const monthCells = months.map(mk => {
                const v = catData[mk] || 0;
                let intensity = 0;
                if (maxVal > 0 && v !== 0) {
                    intensity = Math.pow(Math.abs(v) / maxVal, p);
                }
                const alpha = Math.round(intensity * 0.55 * 100) / 100;
                const alphaHex = Math.round(alpha * 255).toString(16).padStart(2, '0');
                const bg = v !== 0 ? `${cfg.color}${alphaHex}` : 'transparent';
                return `<td data-year="${mk.split('-')[0]}" data-col-type="month" data-val="${v}" style="text-align:right;background:${bg};transition:opacity 0.2s;cursor:pointer;"
                    onclick="window.AnalyticsView.drillDown(${window.jsArg(cat)},'${mk}')"
                    title="🔍 ${window.escapeHtml(cat)} — ${this.formatShortMonth(mk)} — Voir les opérations">
                    <span class="privacy-blur">${this._cellMoney(v, signed, dash)}</span>
                </td>`;
            }).join('');

            const yearCells = displayYears.map(yr => {
                const v = annCat[yr] || 0;
                return `<td data-year="${yr}" data-col-type="year" style="text-align:right;border-left:${annualSep};background:${hb};font-weight:500;cursor:pointer;"
                    onclick="window.AnalyticsView.drillDownYear(${window.jsArg(cat)},'${yr}')"
                    title="🔍 ${window.escapeHtml(cat)} — ${yr}">
                    <span class="privacy-blur">${this._cellMoney(v, signed, dash)}</span>
                </td>`;
            }).join('');

            html += `<tr data-category="${window.escapeHtml(cat)}">
                <td title="${window.escapeHtml(cat)}" style="font-weight:500;width:${catW}px;min-width:60px;max-width:500px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;position:${forPrint ? 'static' : 'sticky'};left:0;z-index:5;
                    background:var(--bg-surface);
                    box-shadow:${forPrint ? 'none' : '3px 0 8px rgba(0,0,0,0.25)'};">${window.escapeHtml(cat)}</td>
                ${monthCells}
                ${yearCells}
            </tr>`;
        }

        // Lignes des catégories inactives (masquées par défaut, révélées par le bouton toggle)
        for (const [cat, annData] of inactiveCatEntries) {
            const monthCells = months.map(mk =>
                `<td data-year="${mk.split('-')[0]}" data-col-type="month" style="text-align:right;">
                    <span style="color:var(--text-muted);">—</span>
                </td>`
            ).join('');
            const yearCells = displayYears.map(yr => {
                const v = annData[yr] || 0;
                return `<td data-year="${yr}" data-col-type="year" style="text-align:right;border-left:${annualSep};background:${hb};font-weight:500;cursor:pointer;"
                    onclick="window.AnalyticsView.drillDownYear(${window.jsArg(cat)},'${yr}')"
                    title="🔍 ${window.escapeHtml(cat)} — ${yr}">
                    <span class="privacy-blur">${this._cellMoney(v, signed, dash)}</span>
                </td>`;
            }).join('');
            html += `<tr data-inactive="${txType}" data-category="${window.escapeHtml(cat)}" style="display:${showInactive ? '' : 'none'};opacity:0.6;font-style:italic;">
                <td title="${window.escapeHtml(cat)}" style="font-weight:400;width:${catW}px;min-width:60px;max-width:500px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;position:${forPrint ? 'static' : 'sticky'};left:0;z-index:5;
                    background:var(--bg-surface);color:var(--text-muted);
                    box-shadow:${forPrint ? 'none' : '3px 0 8px rgba(0,0,0,0.25)'};">${window.escapeHtml(cat)}</td>
                ${monthCells}
                ${yearCells}
            </tr>`;
        }

        // Total row
        const totalMonthCells = months.map(mk => {
            const v = totals_per_month[mk] || 0;
            return `<td data-year="${mk.split('-')[0]}" data-col-type="month" style="text-align:right;color:var(--text-main);background:${hb};position:${forPrint ? 'static' : 'sticky'};bottom:0;z-index:20;border-top:2px solid ${hbd};${forPrint ? '' : 'backdrop-filter:blur(5px);'}"><span class="privacy-blur">${this._cellMoney(v, signed, '—')}</span></td>`;
        }).join('');

        const totalYearCells = displayYears.map(yr => {
            const v = (annual_totals_per_year || {})[yr] || 0;
            return `<td data-year="${yr}" data-col-type="year" style="text-align:right;border-left:${annualSep};color:var(--text-main);background:${hb};position:${forPrint ? 'static' : 'sticky'};bottom:0;z-index:20;border-top:2px solid ${hbd};${forPrint ? '' : 'backdrop-filter:blur(5px);'}"><span class="privacy-blur">${this._cellMoney(v, signed, '—')}</span></td>`;
        }).join('');

        html += `<tr style="font-weight:700;">
            <td style="color:var(--text-main);font-weight:700;position:${forPrint ? 'static' : 'sticky'};left:0;bottom:0;z-index:25;padding-left:${forPrint ? '4px' : '16px'};
                background:var(--bg-surface);border-top:2px solid ${hbd};
                box-shadow:${forPrint ? 'none' : `inset 0 0 0 999px ${hb}, 3px 0 8px rgba(0,0,0,0.3)`};width:${catW}px;max-width:${forPrint ? '135px' : '500px'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">TOT. ${translatedType.toUpperCase()}</td>
            ${totalMonthCells}
            ${totalYearCells}
        </tr>`;

        html += `</tbody></table></div></div>`;
        return html;
    },

    toggleInactiveRows(txType: string) {
        const rows = document.querySelectorAll<HTMLElement>(`tr[data-inactive="${txType}"]`);
        const btn = document.querySelector<HTMLElement>(`[data-inactive-btn="${txType}"]`);
        if (!rows.length) return;
        const isHidden = rows[0].style.display === 'none';
        rows.forEach(r => { r.style.display = isHidden ? '' : 'none'; });
        if (btn) {
            const count = rows.length;
            const label = window.i18n.t('analytics_inactive_cats') || 'inactives';
            if (isHidden) {
                btn.innerHTML = `🙈 ${count} ${label}`;
                btn.style.opacity = '1';
                btn.style.borderStyle = 'solid';
            } else {
                btn.innerHTML = `👁 ${count} ${label}`;
                btn.style.opacity = '0.7';
                btn.style.borderStyle = 'dashed';
            }
        }
    },

    drillDown(category: string, monthKey: string) {
        // Set pending filter before navigating
        if (window.AllOperationsView) window.AllOperationsView.pendingFilter = { category, monthKey, backToView: 'analytics' };
        window.app.loadView('all_operations');
    },

    drillDownYear(category: string, year: string) {
        if (window.AllOperationsView) window.AllOperationsView.pendingFilter = { category, monthKey: '', year, backToView: 'analytics' };
        window.app.loadView('all_operations');
    },

    mapSliderToExponent(s: number) {
        const val = s;
        if (val <= 1.0) {
            return 0.02 * Math.pow(50.0, val);
        } else {
            return 1.0 + (val - 1.0) * 2.0;
        }
    },

    onGradientChange(txType: string, value: string) {
        ProfileStorage.set('analytics_gradient_' + txType, value);

        const container = document.querySelector<HTMLElement>(`[data-type="${txType}"]`);
        if (!container) return;

        const sliderVal = parseFloat(value);
        const mappedVal = 2.0 - sliderVal;
        const p = this.mapSliderToExponent(mappedVal);
        let currentLabel = '';
        if (sliderVal >= 0.98 && sliderVal <= 1.02) {
            currentLabel = window.i18n.t('analytics_gradient_prop') || 'Proportional';
        } else if (sliderVal > 1.02) {
            currentLabel = `${window.i18n.t('analytics_gradient_log') || 'Logarithmic'} (${p.toFixed(2)})`;
        } else {
            currentLabel = `${window.i18n.t('analytics_gradient_exp') || 'Exponential'} (${p.toFixed(2)})`;
        }

        const labelEl = container.querySelector<HTMLElement>('.gradient-label-value');
        if (labelEl) {
            labelEl.textContent = currentLabel;
        }

        const resetBtn = container.querySelector<HTMLElement>('.reset-gradient-btn');
        if (resetBtn) {
            const isProp = sliderVal >= 0.98 && sliderVal <= 1.02;
            resetBtn.style.visibility = isProp ? 'hidden' : 'visible';
        }

        // Calculate maxVal
        const typeData = this.data?.by_type?.[txType];
        if (!typeData) return;
        const categories = typeData.categories || {};
        const maxVal = maxMagnitude(categories);

        const savedColor = ProfileStorage.get('analytics_color_' + txType);
        const cfg = { ...(this.TYPE_CONFIG[txType] || { color: '#6b7280' }) };
        if (savedColor) cfg.color = savedColor;
        const cells = container.querySelectorAll<HTMLElement>('td[data-col-type="month"]');
        cells.forEach(td => {
            const v = Math.abs(parseFloat(td.getAttribute('data-val') || '0'));
            if (v > 0 && maxVal > 0) {
                const intensity = Math.pow(v / maxVal, p);
                const alpha = Math.round(intensity * 0.55 * 100) / 100;
                const alphaHex = Math.round(alpha * 255).toString(16).padStart(2, '0');
                const bg = `${cfg.color}${alphaHex}`;
                td.style.backgroundColor = bg;
            } else {
                td.style.backgroundColor = 'transparent';
            }
        });
    },

    onColorChange(txType: string, value: string) {
        ProfileStorage.set('analytics_color_' + txType, value);

        const container = document.querySelector<HTMLElement>(`[data-type="${txType}"]`);
        if (!container) return;

        const hb = value + '22';
        const hbd = value + '44';

        // 1. Container border
        container.style.borderColor = hbd;

        // 2. Header background & border-bottom
        const headerDiv = container.firstElementChild;
        if (headerDiv instanceof HTMLElement) {
            headerDiv.style.background = hb;
            headerDiv.style.borderBottomColor = hbd;

            // Title color (must remain var(--text-main))
            const titleSpan = headerDiv.querySelector<HTMLElement>('.analytics-card-title') || headerDiv.firstElementChild;
            if (titleSpan instanceof HTMLElement) titleSpan.style.color = 'var(--text-main)';

            // Period total color (must remain var(--text-main))
            const totalSpan = headerDiv.querySelector<HTMLElement>('.privacy-blur');
            if (totalSpan) totalSpan.style.color = 'var(--text-main)';

            // Reset button & Label colors in header controls (must remain var(--text-muted))
            const gradientLabel = headerDiv.querySelector<HTMLElement>('.gradient-label-value');
            if (gradientLabel) gradientLabel.style.color = 'var(--text-muted)';
        }

        // 3. Table elements (th & td border bottom, annual column headers background, annual cells background)
        container.querySelectorAll<HTMLElement>('th, td').forEach(el => {
            if (el.style.borderBottomColor) {
                el.style.borderBottomColor = hbd;
            }
            if (el.getAttribute('data-col-type') === 'year') {
                el.style.color = 'var(--text-main)';
                el.style.background = hb;
            }
        });

        // 4. Total row top border and cell background
        const totalCells = container.querySelectorAll<HTMLElement>('tr:last-child td');
        totalCells.forEach(td => {
            td.style.borderTopColor = hbd;
            if (td.getAttribute('data-col-type') === 'month' || td.getAttribute('data-col-type') === 'year') {
                td.style.color = 'var(--text-main)';
                td.style.background = hb;
            }
        });
        const firstTotalTd = container.querySelector<HTMLElement>('tr:last-child td:first-child');
        if (firstTotalTd) {
            firstTotalTd.style.color = 'var(--text-main)';
            firstTotalTd.style.borderTopColor = hbd;
            firstTotalTd.style.boxShadow = `inset 0 0 0 999px ${hb}, 3px 0 8px rgba(0,0,0,0.3)`;
        }

        // 5. Month cells gradient background colors
        const sliderVal = parseFloat(ProfileStorage.get('analytics_gradient_' + txType) || '1.0');
        const mappedVal = 2.0 - sliderVal;
        const p = this.mapSliderToExponent(mappedVal);

        const typeData = this.data?.by_type?.[txType];
        if (!typeData) return;
        const categories = typeData.categories || {};
        const maxVal = maxMagnitude(categories);

        const cells = container.querySelectorAll<HTMLElement>('td[data-col-type="month"]');
        cells.forEach(td => {
            const v = Math.abs(parseFloat(td.getAttribute('data-val') || '0'));
            if (v > 0 && maxVal > 0) {
                const intensity = Math.pow(v / maxVal, p);
                const alpha = Math.round(intensity * 0.55 * 100) / 100;
                const alphaHex = Math.round(alpha * 255).toString(16).padStart(2, '0');
                td.style.backgroundColor = `${value}${alphaHex}`;
            } else {
                td.style.backgroundColor = 'transparent';
            }
        });

        // Show the reset color button dynamically
        const resetColorBtn = container.querySelector<HTMLElement>('.reset-color-btn');
        if (resetColorBtn) {
            resetColorBtn.style.display = 'inline';
        }
    },

    // ── Column resize logic ────────────────────────────────────────────
    _startResize(e: MouseEvent) {
        e.preventDefault();
        this._resizing = true;
        const startX = e.clientX;
        const startW = this._catColWidth || 160;
        const handle = e.target;
        if (!(handle instanceof Element)) return;
        handle.classList.add('resizing');

        const onMove = (ev:MouseEvent) => {
            if (!this._resizing) return;
            const newW = Math.max(60, Math.min(500, startW + ev.clientX - startX));
            this._catColWidth = newW;
            // Update all sticky category cells live
            document.querySelectorAll<HTMLElement>('[data-col-type="cat"], td:first-child').forEach(el => {
                el.style.width = newW + 'px';
            });
        };
        const onUp = () => {
            this._resizing = false;
            handle.classList.remove('resizing');
            if (this._catColWidth !== null) ProfileStorage.set('analytics_cat_col_width', this._catColWidth);
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    },

});
