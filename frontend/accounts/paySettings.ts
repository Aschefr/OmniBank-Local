import {controllerMethods} from '../controllerMethods';
import {payDialog, type PayCandidateList} from './PayDialogs';
import type {PayHistoryEntry} from './PayHistory';
interface Host {
    config:Record<string,unknown>; nextPayDate?:string; nextPayAmount?:number; isPayValidated?:boolean;
    payHistory:PayHistoryEntry[];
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
        payDialog.current?.history(this.payHistory ?? []);
    },

    async triggerSelectPaycheck(period:string) {
        if (!period) return;
        try {
            const data = await API.get<PayCandidateList>(`/api/stats/pay_candidates?period=${period}`);
            payDialog.current?.close();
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
            payDialog.current?.close();
            await this.refreshPayViews();

            // Fetch candidate paycheck replacements
            let candidatesData = null;
            try {
                candidatesData = await API.get<PayCandidateList>(`/api/stats/pay_candidates?rejected_tx_id=${txId}`);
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

    showPayCandidatesModal(data:PayCandidateList) {
        payDialog.current?.candidates(data);
    },

    async forceMissedPeriod(period:string) {
        try {
            await API.post(`/api/stats/validate_pay_period?action=force&period=${period}`);
            payDialog.current?.close();
            await this.refreshPayViews();
            showToast(window.i18n.t('msg_period_validated') || 'Période validée avec succès');
        } catch (e) {
            console.error("Échec de la validation de la période:", e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error') || 'Erreur lors de la validation');
        }
    },

    async selectPaycheckCandidate(txId:number) {
        if (!txId) return;
        try {
            await API.put(`/api/transactions/${txId}?propagate=false`, { is_salary: true });

            payDialog.current?.close();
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
