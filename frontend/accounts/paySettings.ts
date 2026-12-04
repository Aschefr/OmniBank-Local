import type {PayDraft} from './QuickPaySettings';
import {controllerMethods} from '../controllerMethods';
import {payDialog, type PayCandidateList} from './PayDialogs';
import type {PayHistoryEntry} from './PayHistory';
interface Host {
    config:Record<string,unknown>; nextPayDate?:string; nextPayAmount?:number; isPayValidated?:boolean;
    payHistory:PayHistoryEntry[];
    currentView:string; refreshSidebar():Promise<void>;
}
export const paySettings = controllerMethods<Host>()({
    async refreshPayViews(includeBudgets = false) {
        await this.refreshSidebar();
        if (this.currentView === 'dashboard') window.TimelineView?.loadData?.();
        if (includeBudgets) window.BudgetsView?.loadStatus?.();
    },
    showPayOverrideModal() {
        const date = this.nextPayDate ?? '';
        const bound = (days:number) => {
            if (!date) return '';
            const shifted = new Date(date);
            shifted.setUTCDate(shifted.getUTCDate()+days);
            return shifted.toISOString().slice(0,10);
        };
        payDialog.current?.override({date,amount:String(this.nextPayAmount ?? ''),min:bound(-45),max:bound(45)});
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

    async savePayOverride({date,amount,min,max}:{date:string;amount:number;min:string;max:string}) {
        if (!date) return;

        // Ensure date is within the allowed min/max range
        const selectedDate = new Date(date);
        const minDate = new Date(min);
        const maxDate = new Date(max);

        if (selectedDate < minDate || selectedDate > maxDate) {
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_date_out_of_bounds'));
            return;
        }

        try {
            await API.post('/api/stats/override_paycheck', { date, amount });
            payDialog.current?.close();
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
            payDialog.current?.close();
            await this.refreshPayViews(true);
            this.showPayHistoryModal();
        } catch (e) {
            console.error("Échec de la suppression de correction", e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error'));
        }
    },

    async saveQuickPay({type, day, second, category, threshold}: PayDraft) {
        if (!day) return;

        try {
            const settings = {base_pay_type:type, base_pay_day:day, base_pay_day_2:second,
                pay_category:category, pay_threshold_percent:threshold || '30'};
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
