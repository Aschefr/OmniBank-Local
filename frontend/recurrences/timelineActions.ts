import {controllerMethods} from '../controllerMethods';
import {reconciliationActions} from '../transactions/reconciliation';
import type {Occurrence, Series} from './series';
interface TimelineHost {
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
        
        const isSkipped = tx.is_skipped === true || tx.is_skipped === 'true';
        const isReconciled = tx.reconciliation_date != null && !isSkipped;
        
        const datePart = tx.date_operation.split('T')[0];
        const formattedDate = datePart.split('-').reverse().join('/');
        
        const popover = document.createElement('div');
        popover.className = 'gantt-popover';
        popover.id = 'ganttPopoverActive';
        popover.style.padding = '8px';
        popover.style.width = '260px';
        
        let skipActionHtml = '';
        if (!isReconciled) {
            if (isSkipped) {
                skipActionHtml = `<button class="gantt-popover-item" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.toggleSkipInDetails(${txId}, ${templateId})">↩️ ${window.i18n.t('rec_popover_action_unskip') || 'Rétablir l\'échéance'}</button>`;
            } else {
                skipActionHtml = `<button class="gantt-popover-item" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.toggleSkipInDetails(${txId}, ${templateId})">⏭️ ${window.i18n.t('rec_popover_action_skip') || 'Ignorer l\'échéance'}</button>`;
            }
        }
        
        let reconcileActionHtml = '';
        if (isReconciled) {
            reconcileActionHtml = `<button class="gantt-popover-item" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.toggleReconciliationInDetails(${txId}, ${templateId})">🔓 ${window.i18n.t('rec_popover_action_unreconcile') || 'Annuler le rapprochement'}</button>`;
        } else if (!isSkipped) {
            reconcileActionHtml = `<button class="gantt-popover-item" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.toggleReconciliationInDetails(${txId}, ${templateId})">✅ ${window.i18n.t('rec_popover_action_reconcile') || 'Rapprocher (Pointer)'}</button>`;
        }
        
        // Pass complete transaction object to FormView.openEdit by resolving it from memory
        const editActionHtml = `<button class="gantt-popover-item" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.openEditForTx(${txId})">✏️ ${window.i18n.t('rec_popover_action_edit') || 'Modifier l\'opération'}</button>`;
        
        const isAutoAdjusted = tx.comment && (tx.comment.includes('Auto-ajusté') || tx.comment.includes('Auto-adjusted'));
        let restoreActionHtml = '';
        if (isAutoAdjusted) {
            restoreActionHtml = `<button class="gantt-popover-item" style="color: #6366f1; font-weight: 600;" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.restoreForecastAmount(${txId})">↩️ ${window.i18n.t('rec_popover_action_restore_forecast') || 'Rétablir le montant prévu'}</button>`;
        }

        const tpl = (this.templates || []).find(t => t.id === templateId);
        let closeSubActionHtml = '';
        if (tpl) {
            if (tpl.is_closed) {
                closeSubActionHtml = `<button class="gantt-popover-item" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.reopenTemplate(${templateId})">🔓 ${window.i18n.t('rec_popover_action_reopen_sub') || 'Rouvrir l\'abonnement'}</button>`;
            } else {
                closeSubActionHtml = `<button class="gantt-popover-item" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.showCloseModal(${templateId})">🛑 ${window.i18n.t('rec_popover_action_close_sub') || 'Clôturer l\'abonnement'}</button>`;
            }
        }
        
        let autoBadgeHtml = '';
        if (isAutoAdjusted) {
            autoBadgeHtml = `<span style="display: inline-block; font-size: 12px; background: rgba(99, 102, 241, 0.15); color: #6366f1; padding: 1px 6px; border-radius: 4px; margin-left: 6px;">⚡ Auto-ajusté</span>`;
        } else if (isSkipped && tx.comment && (tx.comment.includes('Auto-sauté') || tx.comment.includes('Auto-skipped'))) {
            autoBadgeHtml = `<span style="display: inline-block; font-size: 12px; background: rgba(245, 158, 11, 0.15); color: #f59e0b; padding: 1px 6px; border-radius: 4px; margin-left: 6px;">⏭️ Auto-sauté</span>`;
        }

        const autoSkipInfo = (!isSkipped && !isReconciled && this.getAutoSkipStatus) ? this.getAutoSkipStatus(tx, tpl) : null;
        let autoBannerHtml = '';
        if (autoSkipInfo) {
            autoBannerHtml = `
                <div style="background: rgba(139, 92, 246, 0.08); border: 1px solid rgba(139, 92, 246, 0.25); border-radius: 6px; padding: 6px 8px; margin-top: 6px; font-size: 12px; line-height: 1.35; color: var(--text-main);">
                    <div style="font-weight: 700; color: #8b5cf6; display: flex; align-items: center; gap: 4px; margin-bottom: 2px;">
                        <span>⚙️</span>
                        <span>${window.i18n.t('rec_popover_automation_title') || 'Automatisme actif'}</span>
                    </div>
                    <div>${autoSkipInfo.popoverText}</div>
                </div>
            `;
        }

        let confirmActionHtml = '';
        let reviewBannerHtml = '';
        if (isReconciled && tx.needs_review) {
            const conf = Math.round(tx.confidence_score || 0);
            reviewBannerHtml = `
                <div style="background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 6px; padding: 6px 8px; margin-top: 6px; font-size: 12px; line-height: 1.35; color: #b45309;">
                    <div style="font-weight: 700; display: flex; align-items: center; gap: 4px; margin-bottom: 2px;">
                        <span>⚠️</span>
                        <span>Rapprochement incertain (${conf}%)</span>
                    </div>
                    <div>Score sous le seuil d'autonomie. Vérifiez et confirmez.</div>
                </div>
            `;
            confirmActionHtml = `<button class="gantt-popover-item" style="color: #10b981; font-weight: 700; background: rgba(16, 185, 129, 0.08);" onclick="window.RecurrenceView.closeSegmentPopover(); window.RecurrenceView.confirmReconciliation(${txId}, ${templateId})">✅ ${window.i18n.t('rec_popover_action_confirm_recon') || 'Confirmer ce rapprochement (C\'est OK)'}</button>`;
        }

        popover.innerHTML = `
            <div style="padding: 6px 10px; border-bottom: 1px solid var(--border-color); margin-bottom: 4px;">
                <div style="font-size: 12px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; justify-content: space-between;">
                    <span>${window.i18n.t('rec_popover_title') || 'Options de l\'échéance'}</span>
                    ${autoBadgeHtml}
                </div>
                <div style="font-size: 12px; font-weight: 600; color: var(--text-main); margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(tx.description)}</div>
                <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">📅 ${formattedDate} • <span class="privacy-blur">${formatCurrency(tx.amount)}</span></div>
                ${reviewBannerHtml}
                ${autoBannerHtml}
            </div>
            <div style="display: flex; flex-direction: column; gap: 2px;">
                ${confirmActionHtml}
                ${skipActionHtml}
                ${reconcileActionHtml}
                ${restoreActionHtml}
                ${editActionHtml}
                ${closeSubActionHtml}
            </div>
        `;
        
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
            document.addEventListener('click', this._popoverClickHandler, { once: true });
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
        if (existing) existing.remove();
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
