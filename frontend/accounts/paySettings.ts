import {controllerMethods} from '../controllerMethods';
import {renderCandidates, type Candidate} from './PayCandidates';
interface PayCandidates {period:string; candidates?:Candidate[]}
interface Host {
    config:Record<string,unknown>; nextPayDate?:string; nextPayAmount?:number; isPayValidated?:boolean;
    payHistory:(Candidate & {is_placeholder?:boolean; is_override?:boolean; logical_period:string})[];
    currentView:string; refreshSidebar():Promise<void>;
}
function fieldValue(id:string) {return document.querySelector<HTMLInputElement | HTMLSelectElement>('#'+id)?.value ?? '';}
export function setDisplay(id:string, display:string) {
    const element = document.getElementById(id);
    if (element) element.style.display = display;
}
export const paySettings = controllerMethods<Host>()({
    async refreshPayViews(includeBudgets = false) {
        await this.refreshSidebar();
        if (this.currentView === 'dashboard') window.TimelineView?.loadData?.();
        if (includeBudgets) window.BudgetsView?.loadStatus?.();
    },
    showPayOverrideModal() {
        const dateInput = document.querySelector<HTMLInputElement>('#overridePayDate');
        const amountInput = document.querySelector<HTMLInputElement>('#overridePayAmount');

        if (!dateInput || !amountInput) return;
        // Initialize with currently predicted date and amount if available
        if (this.nextPayDate) {
            const d = new Date(this.nextPayDate);
            dateInput.value = this.nextPayDate;

            // Set scope +/- 45 days from predicted date
            const minDate = new Date(d);
            minDate.setDate(d.getDate() - 45);
            const maxDate = new Date(d);
            maxDate.setDate(d.getDate() + 45);

            const pad = (n:number) => n < 10 ? '0'+n : n;
            dateInput.min = `${minDate.getFullYear()}-${pad(minDate.getMonth()+1)}-${pad(minDate.getDate())}`;
            dateInput.max = `${maxDate.getFullYear()}-${pad(maxDate.getMonth()+1)}-${pad(maxDate.getDate())}`;
        }

        if (this.nextPayAmount) {
            amountInput.value = String(this.nextPayAmount);
        }

        setDisplay('payOverrideModal', 'flex');
    },

    showPayHistoryModal() {
        const tbody = document.getElementById('payHistoryTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!this.payHistory || this.payHistory.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding: 15px; color: var(--text-muted);">${window.i18n.t('msg_no_history')}</td></tr>`;
        } else {
            this.payHistory.forEach(tx => {
                const tr = document.createElement('tr');
                tr.style.borderBottom = "1px solid var(--border-color)";
                if (tx.is_placeholder) {
                    const defineLabel = window.i18n.t('btn_define_salary') || 'Définir';
                    const parts = tx.logical_period.split('-');
                    const dateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, 1);
                    const formattedMonth = dateObj.toLocaleDateString(window.i18n.lang || 'fr', { month: 'long', year: 'numeric' });
                    const capitalizedMonth = formattedMonth.charAt(0).toUpperCase() + formattedMonth.slice(1);

                    tr.innerHTML = `
                        <td style="padding: 8px; color: var(--text-muted); font-weight: 500;">${capitalizedMonth}</td>
                        <td style="padding: 8px; color: var(--text-muted); font-style: italic;">${window.i18n.t('msg_no_salary_detected') || 'Aucune paie détectée'}</td>
                        <td style="padding: 8px; text-align: right; color: var(--text-muted); font-weight: bold;">-</td>
                        <td style="padding: 8px; text-align: center;">
                            <button onclick="window.app.triggerSelectPaycheck('${tx.logical_period}')" title="${defineLabel}" style="cursor:pointer; background:var(--accent); border:none; color:white; border-radius:4px; padding:3px 8px; font-weight:bold; font-size:11px;">
                                ➕ ${defineLabel}
                            </button>
                        </td>
                    `;
                } else if (tx.is_override) {
                    const overrideLabel = window.i18n.t('pay_history_override_label') || 'Correction Manuelle';
                    const restoreLabel = window.i18n.t('btn_restore_default') || 'Restaurer';
                    const isForced = (tx.amount === 0 && tx.description === 'Période forcée');
                    tr.innerHTML = `
                        <td style="padding: 8px;">
                            ${formatDate(tx.date)}
                            <span style="display:inline-block; background: linear-gradient(135deg, #f59e0b, #d97706); color: #fff; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; vertical-align: middle; margin-left: 4px;">🔧 ${overrideLabel}</span>
                        </td>
                        <td style="padding: 8px; color: var(--text-muted); font-style: italic;">
                            <button onclick="window.app.deletePayOverride(${isForced})" style="cursor:pointer; font-size:11px; background:none; border:1px solid var(--border-color); color:var(--text-main); border-radius:4px; padding:3px 6px;">
                                🔄 ${restoreLabel}
                            </button>
                        </td>
                        <td style="padding: 8px; text-align: right; color: #f59e0b; font-weight: bold;">${formatCurrency(tx.amount)}</td>
                        <td style="padding: 8px; text-align: center;">-</td>
                    `;
                } else {
                    const rejectTitle = window.i18n.t('btn_reject_salary') || 'Rejeter cette paie';
                    tr.innerHTML = `
                        <td style="padding: 8px;">${formatDate(tx.date)}</td>
                        <td style="padding: 8px;"><strong>${window.escapeHtml(tx.description)}</strong></td>
                        <td style="padding: 8px; text-align: right; color: var(--color-income); font-weight: bold;">${formatCurrency(tx.amount)}</td>
                        <td style="padding: 8px; text-align: center; white-space: nowrap;">
                            <button class="btn-reject-pay" data-txid="${tx.id}" title="${rejectTitle}" style="cursor:pointer; background:none; border:1px solid var(--border-color); color:var(--color-expense); border-radius:4px; padding:3px 8px; font-weight:bold; transition: all 0.2s;">
                                ❌
                            </button>
                        </td>
                    `;
                }
                tbody.appendChild(tr);
            });
        }

        // Attach inline confirm listeners to reject buttons
        tbody.querySelectorAll<HTMLButtonElement>('.btn-reject-pay').forEach(btn => {
            let clickedOnce = false;
            let timer: number | undefined;
            const originalContent = btn.innerHTML;
            const originalStyle = btn.style.cssText;

            btn.onclick = async (e) => {
                e.stopPropagation();
                const txId = btn.getAttribute('data-txid');
                if (!clickedOnce) {
                    clickedOnce = true;
                    btn.innerHTML = (window.i18n.t('btn_confirm') || 'Sûr ?');
                    btn.style.color = '#fff';
                    btn.style.background = 'var(--color-expense)';
                    btn.style.borderColor = 'var(--color-expense)';
                    btn.style.fontSize = '10px';
                    btn.style.padding = '3px 6px';

                    timer = window.setTimeout(() => {
                        btn.innerHTML = originalContent;
                        btn.style.cssText = originalStyle;
                        clickedOnce = false;
                    }, 3000);
                } else {
                    clearTimeout(timer);
                    if (txId) await this.executeRejectPaycheck(txId);
                }
            };
        });

        setDisplay('payHistoryModal', 'flex');
    },

    async triggerSelectPaycheck(period:string) {
        if (!period) return;
        try {
            const data = await API.get<PayCandidates>(`/api/stats/pay_candidates?period=${period}`);
            setDisplay('payHistoryModal', 'none');
            this.showPayCandidatesModal(data);
        } catch (e) {
            console.error("Échec du chargement des paies possibles:", e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error') || 'Erreur de connexion');
        }
    },

    async executeRejectPaycheck(txId:number|string) {
        if (!txId) return;
        try {
            // Update transaction setting is_salary = false
            await API.put(`/api/transactions/${txId}?propagate=false`, { is_salary: false });

            // Hide modal and refresh everything
            setDisplay('payHistoryModal', 'none');
            await this.refreshPayViews();

            // Fetch candidate paycheck replacements
            let candidatesData = null;
            try {
                candidatesData = await API.get<PayCandidates>(`/api/stats/pay_candidates?rejected_tx_id=${txId}`);
            } catch (err) {
                console.error("Échec de la recherche de paies:", err);
            }

            showToast(window.i18n.t('msg_salary_rejected') || 'Opération rejetée avec succès');

            // Open candidates helper modal
            if (candidatesData) {
                this.showPayCandidatesModal(candidatesData);
            }
        } catch (e) {
            console.error("Échec du rejet de la paie", e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error') || 'Erreur lors de la sauvegarde');
        }
    },

    showPayCandidatesModal(data:PayCandidates) {
        const modal = document.getElementById('payCandidatesModal');
        if (!modal) return;

        const periodStr = data.period;

        const titleEl = document.getElementById('payCandidatesTitle');
        if (titleEl) {
            titleEl.textContent = `${window.i18n.t('pay_candidates_title') || 'Correction de la paie'} - ${periodStr}`;
        }

        const candidates = data.candidates || [];
        const tableBody = document.getElementById('payCandidatesTableBody');
        const container = document.getElementById('payCandidatesListContainer');
        const emptyMsg = document.getElementById('noPayCandidatesMsg');

        if (!tableBody || !container || !emptyMsg) return;
        renderCandidates(tableBody, candidates, id => this.selectPaycheckCandidate(id));
        container.style.display = candidates.length ? 'block' : 'none';
        emptyMsg.style.display = candidates.length ? 'none' : 'block';

        // Configure force missed period button
        const forceBtn = document.getElementById('btnForceMissedPeriod');
        if (forceBtn) {
            let clickedOnce = false;
            let timer: number | undefined;
            const originalText = window.i18n.t('btn_force_missed') || 'Aucune paie ce mois-ci';
            const originalStyle = forceBtn.style.cssText;

            // Reset state initially
            forceBtn.textContent = originalText;
            forceBtn.style.cssText = originalStyle;

            forceBtn.onclick = async (e) => {
                e.stopPropagation();
                if (!clickedOnce) {
                    clickedOnce = true;
                    forceBtn.textContent = '⚠️ ' + (window.i18n.t('btn_confirm_action') || 'Confirmer l\'absence ?');
                    forceBtn.style.background = 'linear-gradient(135deg, #c0392b, #962d22)';

                    timer = window.setTimeout(() => {
                        forceBtn.textContent = originalText;
                        forceBtn.style.cssText = originalStyle;
                        clickedOnce = false;
                    }, 4000);
                } else {
                    clearTimeout(timer);
                    try {
                        await API.post(`/api/stats/validate_pay_period?action=force&period=${periodStr}`);
                        modal.style.display = 'none';
                        await this.refreshPayViews();
                        showToast(window.i18n.t('msg_period_validated') || 'Période validée avec succès');
                    } catch (e) {
                        console.error("Échec de la validation de la période:", e);
                        showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error') || 'Erreur lors de la validation');
                    }
                    clickedOnce = false;
                }
            };
        }

        modal.style.display = 'flex';
    },

    async selectPaycheckCandidate(txId:number) {
        if (!txId) return;
        try {
            await API.put(`/api/transactions/${txId}?propagate=false`, { is_salary: true });

            setDisplay('payCandidatesModal', 'none');
            await this.refreshPayViews(true);
            showToast(window.i18n.t('msg_salary_defined') || 'Nouvelle paie définie avec succès');
        } catch (e) {
            console.error("Échec de la sélection de paie:", e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error') || 'Erreur lors de la modification');
        }
    },

    async savePayOverride() {
        const dateInput = document.querySelector<HTMLInputElement>('#overridePayDate');
        if (!dateInput) return;
        const date = dateInput.value;
        const amount = parseFloat(document.querySelector<HTMLInputElement>('#overridePayAmount')?.value ?? '') || 0;

        if (!date) return;

        // Ensure date is within the allowed min/max range
        const selectedDate = new Date(date);
        const minDate = new Date(dateInput.min);
        const maxDate = new Date(dateInput.max);

        if (selectedDate < minDate || selectedDate > maxDate) {
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_date_out_of_bounds'));
            return;
        }

        try {
            await API.post('/api/stats/override_paycheck', { date, amount });
            setDisplay('payOverrideModal', 'none');
            await this.refreshPayViews(true);
        } catch (e) {
            console.error("Échec de la correction de paie", e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error'));
        }
    },

    async deletePayOverride(clearValidation = false) {
        try {
            const url = '/api/stats/override_paycheck' + (clearValidation ? '?clear_validation=true' : '');
            await API.del(url);
            setDisplay('payOverrideModal', 'none');
            await this.refreshPayViews(true);
            this.showPayHistoryModal();
        } catch (e) {
            console.error("Échec de la suppression de correction", e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error'));
        }
    },

    onQuickPayTypeChange(save = false) {
        const isBimonthlyEnabled = this.config?.enable_bimonthly === 'true' || this.config?.enable_bimonthly === true;
        const isBimonthly = isBimonthlyEnabled && fieldValue('quickPayType') === 'bimonthly';
        const day2El = document.getElementById('quickPayDay2');
        if (day2El) day2El.style.display = isBimonthly ? 'block' : 'none';
        const lblEl = document.getElementById('lblQuickPayDay1');
        if (lblEl) lblEl.textContent = isBimonthly ? window.i18n.t('label_pay_days') : window.i18n.t('label_pay_day');
        if (save) this.saveQuickPay();
    },

    async saveQuickPay() {
        const isBimonthlyEnabled = this.config?.enable_bimonthly === 'true' || this.config?.enable_bimonthly === true;
        const rawType = fieldValue('quickPayType');
        const type = isBimonthlyEnabled ? rawType : 'monthly';
        const day = fieldValue('quickPayDay');
        const day2 = (isBimonthlyEnabled && type === 'bimonthly') ? fieldValue('quickPayDay2') : '';
        const payCat = fieldValue('quickPayCategory');
        const payThreshold = fieldValue('quickPayThreshold');

        if (!day) return;

        try {
            const settings = {base_pay_type:type, base_pay_day:day, base_pay_day_2:day2,
                pay_category:payCat, pay_threshold_percent:payThreshold || '30'};
            await API.post('/api/config/', settings);
            if (this.config) Object.assign(this.config, settings);
            await this.refreshPayViews();
        } catch (e) {
            console.error("Échec de la sauvegarde des paramètres de paie", e);
        }
    },

    async skipPayPeriod() {
        try {
            let url = '/api/stats/validate_pay_period';
            if (this.isPayValidated) {
                url += '?action=reset';
            }
            await API.post(url);
            await this.refreshPayViews();
        } catch (e) {
            console.error("Échec du changement de période", e);
        }
    }
});
