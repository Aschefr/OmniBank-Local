import {renderSegmentMenu} from './SegmentMenu';
import {containerRoot} from '../containerRoot';
import {occurrenceFlags} from './series';
import {controllerMethods} from '../controllerMethods';
import {reconciliationActions} from '../transactions/reconciliation';
import type {Occurrence, Series} from './series';
interface TimelineHost {
    toggleSkipInDetails(id:number, template:number):void; restoreForecastAmount(id:number):void;
    reopenTemplate(id:number):void; showCloseModal(id:number):void;
    templates: Series[]; lastDisplayTemplates?: Series[]; allTransactions: Occurrence[];
    selectedYear: number; sortBy: string; sortOrder: string; activeDurationFilter: string; activePeriodFilter: string; currentViewMode: string;
    _popoverClickHandler?: ((event: MouseEvent) => void) | null;
    getAutoSkipStatus(tx: Occurrence, template?: Series): {popoverText: string} | null;
    refreshScreen(): void; renderMainContent(): void; loadData(): Promise<void>;
    renderTemplateDetails(id: number): void; renderTimeline?(): void;
}
// static/js/views/recurrences/recurrences_timeline.js — Vues Tableau & Chronogramme Gantt 12 mois
export const timelineActions = controllerMethods<TimelineHost>()({
    getTypeColors(t: Series) {
        let detectedType = t.type;
        // Infer type dynamically based on accounts configuration to safeguard against database inconsistency
        if (t.from_account_id && t.to_account_id) {
            detectedType = 'transfer';
        } else if (!t.from_account_id && t.to_account_id) {
            detectedType = 'income';
        } else if (t.from_account_id && !t.to_account_id && (t.type === 'transfer' || t.type === 'income')) {
            // Safe fallback if it was misconfigured as transfer/income but lacks one of the accounts
            detectedType = 'expense_fixed';
        }

        if (detectedType === 'income') {
            return { border: '#36b37e', text: '#36b37e', label: window.i18n.t('edit_type_option_income') || 'Revenu' };
        } else if (detectedType === 'transfer') {
            return { border: '#00b8d9', text: '#00b8d9', label: window.i18n.t('edit_type_option_transfer') || 'Virement' };
        }
        const label = detectedType === 'expense_var'
            ? (window.i18n.t('edit_type_option_expense_var') || 'Dépense variable')
            : (window.i18n.t('edit_type_option_expense_fixed') || 'Dépense fixe');
        return { border: '#e06050', text: 'var(--text-main)', label };
    },

    getAvailableFrequencies() {
        const templates = this.lastDisplayTemplates || this.templates || [];
        const freqSet = new Set<string>();
        templates.forEach(t => {
            if (t.frequency) freqSet.add(t.frequency.toLowerCase());
        });
        // Sort: monthly first, then yearly, then alphabetical for the rest
        const order = ['monthly', 'yearly', 'weekly', 'bi-weekly', 'bi-monthly', 'quarterly', 'semi-annually'];
        return Array.from(freqSet).sort((a, b) => {
            const ia = order.indexOf(a);
            const ib = order.indexOf(b);
            if (ia !== -1 && ib !== -1) return ia - ib;
            if (ia !== -1) return -1;
            if (ib !== -1) return 1;
            return a.localeCompare(b);
        });
    },

    showSegmentPopover(txId: number, templateId: number, segmentEl: HTMLElement) {
        // Close any existing popover
        this.closeSegmentPopover();
        
        const tx = (this.allTransactions || []).find(t => t.id === txId);
        if (!tx) return;
        
        const popover = document.createElement('div');
        popover.className = 'gantt-popover';
        popover.id = 'ganttPopoverActive';
        popover.style.padding = '8px';
        popover.style.width = '260px';
        
        const template = this.templates.find(t => t.id === templateId);
        const {skipped, reconciled} = occurrenceFlags(tx);
        const dismissThen = (action: () => void) => () => {
            this.closeSegmentPopover();
            action();
        };
        renderSegmentMenu(popover, {
            tx, closed: template && !!template.is_closed,
            automation: !skipped && !reconciled ? this.getAutoSkipStatus(tx, template)?.popoverText : undefined,
            t: key => window.i18n.t(key), money: formatCurrency,
            confirm: dismissThen(() => this.confirmReconciliation(txId, templateId)),
            skip: dismissThen(() => this.toggleSkipInDetails(txId, templateId)),
            reconcile: dismissThen(() => this.toggleReconciliationInDetails(txId, templateId)),
            restore: dismissThen(() => this.restoreForecastAmount(txId)),
            edit: dismissThen(() => this.openEditForTx(txId)),
            toggleClosed: dismissThen(() => template?.is_closed ? this.reopenTemplate(templateId) : this.showCloseModal(templateId)),
        });

        document.body.appendChild(popover);
        
        // Position relative to segmentEl
        const rect = segmentEl.getBoundingClientRect();
        const popW = 260;
        const popH = popover.offsetHeight || 180;
        let left = rect.left + rect.width / 2 - popW / 2;
        let top = rect.bottom + 8;
        
        // Keep within viewport
        if (left < 10) left = 10;
        if (left + popW > window.innerWidth - 10) left = window.innerWidth - popW - 10;
        if (top + popH > window.innerHeight) top = rect.top - popH - 8;
        
        popover.style.left = left + 'px';
        popover.style.top = top + 'px';
        
        // Close on outside click (delayed to avoid immediate close)
        setTimeout(() => {
            if (!popover.isConnected) return;
            this._popoverClickHandler = (e: MouseEvent) => {
                if (e.target instanceof Node && !popover.contains(e.target) && e.target !== segmentEl) {
                    this.closeSegmentPopover();
                }
            };
            document.addEventListener('click', this._popoverClickHandler);
        }, 50);
    },

    openEditForTx(txId: number) {
        const tx = (this.allTransactions || []).find(t => t.id === txId);
        if (tx && window.FormView && window.FormView.openEdit) {
            window.FormView.openEdit(tx);
        }
    },

    closeSegmentPopover() {
        const existing = document.getElementById('ganttPopoverActive');
        if (existing) {
            containerRoot(existing).unmount();
            existing.remove();
        }
        if (this._popoverClickHandler) {
            document.removeEventListener('click', this._popoverClickHandler);
            this._popoverClickHandler = null;
        }
    },

    async toggleReconciliationInDetails(txId: number, templateId: number) {
        await reconciliationActions.toggle(txId, {
            refreshView: () => this.loadData()
        });
    },

    setPeriodFilter(freq: string) {
        // Toggle: if already selected, deselect
        if (this.activePeriodFilter === freq) {
            this.activePeriodFilter = 'all';
        } else {
            this.activePeriodFilter = freq;
        }
        ProfileStorage.set('recurrences_periodFilter', this.activePeriodFilter);
        this.refreshScreen();
        this.renderMainContent();
    },

    setDurationFilter(duration: string) {
        // Toggle: if already selected, deselect
        if (this.activeDurationFilter === duration) {
            this.activeDurationFilter = 'all';
        } else {
            this.activeDurationFilter = duration;
        }
        ProfileStorage.set('recurrences_durationFilter', this.activeDurationFilter);
        this.refreshScreen();
        this.renderMainContent();
    },

    resetAllFilters() {
        this.activeDurationFilter = 'all';
        this.activePeriodFilter = 'all';
        ProfileStorage.set('recurrences_durationFilter', 'all');
        ProfileStorage.set('recurrences_periodFilter', 'all');
        this.refreshScreen();
        this.renderMainContent();
    },

    changeYear(delta: number) {
        this.selectedYear += delta;
        this.refreshScreen();
        this.loadData();
    },

    applyFilter() {
        this.renderMainContent();
    },

    setViewMode(viewMode: string) {
        this.currentViewMode = viewMode;
        ProfileStorage.set('recurrences_viewMode', viewMode);
        
        this.refreshScreen();
        this.renderMainContent();
    },

    setSort(columnName: string) {
        if (this.sortBy === columnName) {
            this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortBy = columnName;
            this.sortOrder = 'asc';
        }
        ProfileStorage.set('recurrences_sortBy', this.sortBy);
        ProfileStorage.set('recurrences_sortOrder', this.sortOrder);
        this.loadData();
    },

    async confirmReconciliation(txId: number, templateId: number) {
        try {
            await API.post(`/api/autopilot/review/${txId}/validate?force_keep_current=true`, {});
            showToast(window.i18n ? (window.i18n.t('autopilot_review_validated') || 'Rapprochement confirmé avec succès') : 'Rapprochement confirmé avec succès', 'success');
            
            // Mise à jour réactive in-situ (Zero F5)
            const tx = (this.allTransactions || []).find(t => t.id === txId);
            if (tx) {
                tx.needs_review = false;
            }
            if (typeof this.renderTemplateDetails === 'function' && templateId) {
                this.renderTemplateDetails(templateId);
            }
            if (typeof this.renderTimeline === 'function') {
                this.renderTimeline();
            }
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            console.error('[RecurrenceView] Erreur confirmation rapprochement:', e);
            showToast(window.i18n ? window.i18n.t('autopilot_toast_validate_error') : 'Erreur lors de la confirmation', 'error');
        }
    }

});
