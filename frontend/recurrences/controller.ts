import {controllerMethods} from '../controllerMethods';
import type {Category} from '../categories/types';
import type {RecurrencesProps} from './RecurrencesScreen';
import type {TimelineProps} from './RecurrenceTimeline';
import type {TableProps} from './RecurrenceTable';
import type {Series, Occurrence} from './series';
import {recurrenceSummary} from './recurrenceSummary';
import {mountRecurrences} from '../main';
import {floatingHeaders} from '../layout/floatingHeaders';
type DisplaySeries = ReturnType<typeof recurrenceSummary<Series>>['rows'][number];
type SeriesHost = RecurrencesProps['actions'] & {

    backToView?: string | null; _pendingFocus?: {backToView?: string; year?:number; templateIds?:number[]; txIds?:number[]} | null;
    _pendingHighlightTemplateId?: number | null; _pendingFlashTxIds?: number[] | null; _floatCleanup?: (()=>void) | null;
    summary?: RecurrencesProps['stats']; timeline?: TimelineProps; table?: TableProps;
    sortBy: string; sortOrder: string; activeDurationFilter: string; activePeriodFilter: string; currentViewMode: string;
    categories: Category[]; allTransactions: Occurrence[]; config: Record<string,unknown>; lastDisplayTemplates?: DisplaySeries[];
    getAvailableFrequencies(): string[]; toggleRow(id:number): void; setSort(key:string): void;
    getTypeColors(tpl: TimelineProps['templates'][number]): ReturnType<TimelineProps['colors']>;
    changeTemplateCategory(select:HTMLSelectElement,id:number): void; showSegmentPopover(id:number, tpl:number, anchor:HTMLElement):void;
    renderTemplateDetails(id:number):void;
};
export const recurrenceController = controllerMethods<SeriesHost>()({
    templates: [] as Series[],
    transactions: [],
    selectedYear: new Date().getFullYear(),
    drafts: new Map<number, Pick<Occurrence, 'date_operation' | 'amount'>>(),
    saveStates: new Map<number, 'saving' | 'saved'>(),
    expandedTemplateIds: new Set<number>(),
    
    screenProps(): RecurrencesProps {
        return {
            t: key => window.i18n.t(key), actions: this, back: !!this.backToView,
            year: this.selectedYear, duration: this.activeDurationFilter || 'all',
            period: this.activePeriodFilter || 'all', mode: this.currentViewMode,
            frequencies: this.getAvailableFrequencies(), stats: this.summary, timeline: this.timeline, table: this.table,
        };
    },

    mount(container: HTMLElement) {
        this.backToView = this._pendingFocus?.backToView || null;
        this.currentViewMode ||= ProfileStorage.get('recurrences_viewMode') || 'table';
        this.summary = undefined;
        this.table = undefined;
        this.timeline = undefined;
        const screen = mountRecurrences(container, this.screenProps());
        return { ...screen, unmount: () => {
            this._floatCleanup?.();
            this._floatCleanup = null;
            screen.unmount();
        } };
    },

    refreshScreen() {
        window.app.mountedScreen?.updateRecurrences?.(this.screenProps());
    },

    goBack() {
        const v = this.backToView || 'overview';
        this.backToView = null;
        window.app.loadView(v);
    },

    async init() {
        this.selectedYear = new Date().getFullYear();
        this.drafts.clear();
        this.saveStates.clear();
        this.expandedTemplateIds.clear();
        this.sortBy = ProfileStorage.get('recurrences_sortBy') || 'description';
        this.sortOrder = ProfileStorage.get('recurrences_sortOrder') || 'asc';
        this.activeDurationFilter = ProfileStorage.get('recurrences_durationFilter') || 'all';
        this.activePeriodFilter = ProfileStorage.get('recurrences_periodFilter') || 'all';

        // Venue du Cockpit (échéances en retard ou en attente de saut) : leur année, leurs récurrences dépliées
        const focus = this._pendingFocus;
        this._pendingFocus = null;
        if (focus) {
            this.selectedYear = focus.year ?? this.selectedYear;
            this.refreshScreen();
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
                API.get<Series[]>('/api/recurrences/?include_closed=true'),
                API.get<Category[]>('/api/categories/'),
                API.get<Occurrence[]>('/api/transactions/?has_recurrence=true&limit=5000'),
                (window.app && window.app.config) ? window.app.config : API.get<Record<string,unknown>>('/api/config/').catch(() => ({}))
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

    _computeAndRender(allTx: Occurrence[]) {
        if (!this.templates) return;

        // If a template is pending highlight, ensure correct year is selected
        if (this._pendingHighlightTemplateId) {
            const targetTx = (allTx || []).filter(tx => String(tx.recurrence_id) === String(this._pendingHighlightTemplateId) && tx.date_operation);
            if (targetTx.length > 0) {
                const txYears = targetTx.map(tx => parseInt(tx.date_operation.substring(0, 4))).filter(y => !isNaN(y));
                if (txYears.length > 0 && !txYears.includes(this.selectedYear)) {
                    this.selectedYear = txYears[txYears.length - 1];
                }
            }
        }

        const { rows, annual, monthly, ...counts } = recurrenceSummary(
            this.templates, allTx, this.selectedYear, this._pendingHighlightTemplateId ?? undefined
        );
        this.summary = { ...counts, annual: formatCurrency(annual), monthly: formatCurrency(monthly) };
        this.lastDisplayTemplates = rows;
        this.refreshScreen();
        this.renderMainContent();
    },
    
    getFilteredTemplates() {
        const templates = this.lastDisplayTemplates || [];
        const q = window.cleanStringForSearch(document.querySelector<HTMLInputElement>('#recurrenceSearch')?.value || '');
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
                    t.category ?? '',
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
        
        this.timeline = undefined;
        this.table = undefined;
        if (!filteredTemplates.length) {
            this._floatCleanup?.();
            this._floatCleanup = null;
            this.refreshScreen();
            return;
        }

        const sortBy = this.sortBy || 'description';
        const sortOrder = this.sortOrder || 'asc';
        
        filteredTemplates.sort((a,b) => {
            const direction = sortOrder === 'asc' ? 1 : -1;
            const value = (row: DisplaySeries) => {
                switch (sortBy) {
                    case 'description': case 'frequency': case 'category': return row[sortBy] || '';
                    case 'day': return row.day_of_month || 1;
                    case 'progress': return row.progressPct;
                    case 'amount': return row.displayAmount;
                    case 'annual_total': return row.totalAnnualAmount;
                    case 'status': return Number(Boolean(row.is_closed));
                    default: return 0;
                }
            };
            const left = value(a), right = value(b);
            return direction * (typeof left === 'string' ? left.localeCompare(String(right)) : left - Number(right));
        });

        const list = {
            templates: filteredTemplates, t: (key: string) => window.i18n.t(key), expanded: this.expandedTemplateIds,
            money: formatCurrency, colors: (tpl: TimelineProps['templates'][number]) => this.getTypeColors(tpl), toggle: (id: number) => this.toggleRow(id),
        };
        if (this.currentViewMode === 'timeline') {
            this.timeline = {
                ...list, transactions: this.allTransactions || [], year: this.selectedYear,
                locale: (window.i18n as {locale?: string}).locale || 'fr', language: window.i18n.lang,
                autoSkip: (tx: Occurrence, tpl: TimelineProps['templates'][number]) => this.getAutoSkipStatus(tx, tpl),
                showSegment: (tx: number, tpl: number, anchor: HTMLElement) => this.showSegmentPopover(tx, tpl, anchor),
            };
        } else {
            this.table = { ...list, categories: this.categories || [], sortBy, sortOrder,
                setSort: (key: string) => this.setSort(key), changeCategory: (select: HTMLSelectElement, id: number) => this.changeTemplateCategory(select, id) };
        }
        this.refreshScreen();
        this.expandedTemplateIds.forEach(id => this.renderTemplateDetails(id));

        // Header that stays visible while the list scrolls
        if (this._floatCleanup) this._floatCleanup();
        const isTimeline = this.currentViewMode === 'timeline';
        const box = tableContainer.querySelector<HTMLElement>(isTimeline ? '.gantt-scroll-wrapper' : '.table-responsive');
        const head = tableContainer.querySelector<HTMLElement>(isTimeline ? '.gantt-header' : 'thead');
        this._floatCleanup = (box && head && floatingHeaders)
            ? floatingHeaders.attach([{ card: tableContainer, box, head }])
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
                    .map(id => document.getElementById(`rec_date_${id}`)?.closest<HTMLElement>('.rec-instance-row'))
                    .filter((row): row is HTMLElement => !!row);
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

    scrollToAndHighlightTemplate(templateId: number) {
        if (!templateId) return;

        const highlight = (row: HTMLElement) => {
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
            const cells = row.querySelectorAll<HTMLElement>('td, .gantt-desc');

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
    
    async restoreForecastAmount(txId: number) {
        try {
            const res = await API.post(`/api/recurrences/transactions/${txId}/restore-amount`);
            showToast(window.i18n.t('rec_toast_restored') || 'Montant prévu initial rétabli avec succès', 'success');
            await this.loadData();
        } catch (err) {
            console.error('Erreur lors du rétablissement du montant prévu:', err);
            showToast(err instanceof Error ? err.message : 'Erreur lors du rétablissement', 'error');
        }
    },

    getAutoSkipLimitDate(dateOperationStr: string, frequency: string) {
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

    getAutoSkipStatus(tx: Occurrence, template?: {frequency: string}) {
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
