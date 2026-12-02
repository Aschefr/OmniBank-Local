import type {TableProps} from './AnalyticsTable';
import {toggleAccountSelection} from './accountSelection.ts';
import {controllerMethods} from '../controllerMethods.ts';
import type {AnalyticsProps, AnalyticsContent} from './AnalyticsScreen';
import type {Amounts, ReportData, TypeData} from './report';

interface Host {printAnalyticsTable(props:TableProps):string; showExportModal():void; onYearToggle(year:string, checked:boolean):void}
interface Style {emoji:string; color:string; sign:string}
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
    content:undefined as AnalyticsContent|undefined,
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
            content:this.content, actions: this, t: key => window.i18n.t(key),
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
        this.selectedAccountIds = toggleAccountSelection(this.selectedAccountIds,id,accounts.length);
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
            if (!this.data) {
                this.content={kind:'error',message:e instanceof Error ? e.message : String(e)};
                this.refreshControls();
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
        const x = preserveScroll ? container.scrollLeft : 0;
        const y = preserveScroll ? container.scrollTop : 0;
        if (!this.data?.by_type || (!Object.keys(this.data.by_type).length && this.displayMode !== 'charts')) {
            this.content={kind:'empty'};
        } else if (this.displayMode==='charts' && window.AnalyticsCharts) {
            this.content={kind:'charts',data:this.data};
        } else {
            const {months,years,by_type}=this.data;
            const reversed=(years || []).slice().reverse();
            this.content={kind:'tables',tables:Object.entries(by_type).map(([type,data])=>this.tableProps(type,data,months,reversed))};
        }
        this.refreshControls();
        if (preserveScroll) {
            container.scrollLeft=x;
            container.scrollTop=y;
        }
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

    tableProps(type:string, data:TypeData, months:string[], years:string[], expanded=false, print=false, fontPx=8.5, selected?:string[]|null):TableProps {
        const cfg=this.TYPE_CONFIG[type] ?? {emoji:'•',color:'var(--text-muted)',sign:''};
        const filter=selected===undefined ? this.selectedYears : selected;
        const visibleYears=years.map(String).filter(year=>!filter || filter.includes(year));
        const fit=print ? this._fitPrintColumns(data.categories,months,visibleYears,data.totals_per_month,data.annual_by_cat,data.annual_totals_per_year,fontPx,!!data.signed) : null;
        const names=Object.keys(data.categories).concat(Object.keys(data.inactive_by_cat || {}));
        const longest=names.reduce((max,name)=>Math.max(max,this._measureText(name,13,500)),0);
        return {
            type,data,months,years:visibleYears,title:window.app.getTypeLabel(type),emoji:cfg.emoji,sign:cfg.sign,defaultColor:cfg.color,
            savedColor:ProfileStorage.get('analytics_color_'+type),initialGradient:parseFloat(ProfileStorage.get('analytics_gradient_'+type) || '1.0'),
            width:fit?.catW ?? (this._catColWidth || Math.min(320,Math.max(140,Math.ceil(longest)+40))),fit,initiallyExpanded:expanded,
            t:key=>window.i18n.t(key),money:formatCurrency,monthLabel:key=>this.formatMonthHeader(key,print),
            drill:(category,period,annual)=>annual ? this.drillDownYear(category,period) : this.drillDown(category,period),
            resize:event=>this._startResize(event),setPreference:(key,value)=>{
                const storeKey='analytics_'+key+'_'+type;
                if (value===null) ProfileStorage.remove(storeKey); else ProfileStorage.set(storeKey,value);
            },
        };
    },

    renderTypeTable(type:string,data:TypeData,months:string[],years:string[],expanded=false,print=false,fontPx=8.5,selected?:string[]|null) {
        return this.printAnalyticsTable(this.tableProps(type,data,months,years,expanded,print,fontPx,selected));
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
            document.querySelectorAll<HTMLElement>('#analyticsContainer [data-col-type="cat"], #analyticsContainer td:first-child').forEach(el => {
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
