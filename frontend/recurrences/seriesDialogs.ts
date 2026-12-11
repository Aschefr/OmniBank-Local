import {showSeriesAutomations} from './SeriesAutomations';
import {showCloseSeries} from './CloseSeries';
import {showReopenSeries} from './ReopenSeries';
import {showEditSeries, type SeriesUpdate} from './EditSeries';
import {controllerMethods} from '../controllerMethods';
import type {SeriesEditorHost, Series, Occurrence} from './series';
import type {Category} from '../categories/types';
// static/js/views/recurrences/recurrences_modals.js — Modales d'ajout, édition, clôture mid-year et réouverture
export const seriesDialogs = controllerMethods<SeriesEditorHost>()({
    async showCloseModal(templateId: number) {
        const tpl = this.lastDisplayTemplates?.find(t => t.id === templateId) ?? this.templates?.find(t => t.id === templateId);
        if (!tpl) {
            showToast("Récurrence introuvable", "error");
            return;
        }

        const now = new Date();
        const y = now.getFullYear();
        const m = now.getMonth();
        const lastDayNum = new Date(y, m + 1, 0).getDate();
        const todayStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const endOfMonthStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`;

        showCloseSeries({
            description: `${tpl.description} (${formatCurrency(tpl.displayAmount || tpl.amount)})`,
            today: todayStr, monthEnd: endOfMonthStr, t: key => window.i18n.t(key),
            save: async date => {
                try {
                    const res = await API.post<{action_id?: number}>(`/api/recurrences/${templateId}/close`, {closure_date: date});
                    await window.app.refreshSidebar();
                    await this.loadData();
                    showUndoToast(window.i18n.t('rec_closed_success'), res.action_id, () => this.loadData());
                    return true;
                } catch (error) {
                    console.error(error);
                    showToast("Erreur lors de la clôture de l'abonnement", "error");
                    return false;
                }
            },
        },this.effects?.signal);
    },

    async reopenTemplate(templateId: number) {
        await showReopenSeries({
            t:key => window.i18n.t(key),
            save:async () => {
                try {
                    const res = await API.post<{action_id?: number}>(`/api/recurrences/${templateId}/reopen`);
                    await window.app.refreshSidebar();
                    await this.loadData();
                    showUndoToast(window.i18n.t('rec_reopened_success') || 'Abonnement rouvert avec succès !', res.action_id, () => this.loadData());
                    return true;
                } catch (e) {
                    console.error(e);
                    showToast("Erreur lors de la réouverture de l'abonnement", "error");
                    return false;
                }
            },
        },this.effects?.signal);
    },

    // Rétablie : disparue lors du découpage des modules (v1.0.83), le bouton Supprimer l'appelait sans effet
    async deleteTemplate(templateId: number) {
        if (!await showInlineConfirm(window.i18n.t('title_deletion'), window.i18n.t('confirm_delete_template'))) return;
        try {
            const res = await API.del<{action_id?: number}>(`/api/recurrences/${templateId}`);
            await window.app.refreshSidebar();
            await this.loadData();
            showUndoToast(window.i18n.t('msg_template_deleted'), res.action_id, () => this.loadData());
        } catch (e) {
            console.error(e);
            showToast(window.i18n.t('rec_delete_error'), "error");
        }
    },
    

    async openEditModal(templateId: number, forceIsClosedState?: boolean) {
        const signal=this.effects?.signal;
        if (!this.templates || this.templates.length === 0 || !this.allTransactions || this.allTransactions.length === 0) {
            try {
                this.templates = await API.get<Series[]>('/api/recurrences/?include_closed=true');
                this.categories = await API.get<Category[]>('/api/categories/');
                this.allTransactions = await API.get<Occurrence[]>('/api/transactions/?has_recurrence=true&limit=5000');
            } catch (e) {
                console.error("Failed to load dependency data for edit modal", e);
            }
        }
        const tpl = this.lastDisplayTemplates?.find(t => t.id === templateId) ?? this.templates?.find(t => t.id === templateId);
        if (!tpl) {
            showToast("Récurrence introuvable", "error");
            return;
        }

        const initialIsClosed = (forceIsClosedState !== undefined) ? forceIsClosedState : (tpl.is_closed || false);

        // Auto-infer month_of_year from existing transactions if not set
        if (tpl.month_of_year == null && ['Yearly', 'Semi-Annually'].includes(tpl.frequency)) {
            const tplTxs = (this.allTransactions || []).filter(tx => tx.recurrence_id === templateId && tx.date_operation);
            if (tplTxs.length > 0) {
                // Use the month from the most recent transaction
                const sorted = tplTxs.sort((a, b) => b.date_operation.localeCompare(a.date_operation));
                const dateStr = sorted[0].date_operation;
                const inferredMonth = parseInt(dateStr.substring(5, 7)); // 1-12
                tpl.month_of_year = inferredMonth;
            }
        }

        // Fetch accounts
        let accounts: {id:number; name:string}[] = [];
        try {
            accounts = await API.get('/api/accounts/');
        } catch (e) {
            console.error("Failed to load accounts", e);
        }

        showEditSeries({
            series:tpl, initiallyClosed:initialIsClosed, accounts, categories:this.categories,
            description:`${tpl.description} (${formatCurrency(tpl.displayAmount || tpl.amount)})`,
            t:key => window.i18n.t(key), save:update => this.saveEditModal(templateId, update),
        },signal);
    },

    async saveEditModal(templateId: number, payload: SeriesUpdate) {
        try {
            // 1. Put updates to DB
            const res = await API.put<{action_id?: number}>(`/api/recurrences/${templateId}`, payload);

            // 2. Trigger automatic recurrence generation to regenerate future instances
            await API.post('/api/recurrences/generate_to_end_of_year');


            // Refresh UI
            window.app.refreshSidebar();
            await this.loadData();
            
            // Notification réactive globale (Règle Zero F5)
            window.dispatchEvent(new CustomEvent('transactions:refresh'));
            window.dispatchEvent(new CustomEvent('timeline:refresh'));
            window.dispatchEvent(new CustomEvent('budgets:refresh'));
            window.dispatchEvent(new CustomEvent('recurrences:updated'));
            if (window.BankSyncView && typeof window.BankSyncView.refreshActiveViews === 'function') {
                window.BankSyncView.refreshActiveViews();
            }

            showUndoToast(window.i18n.t('msg_saved') || 'Enregistré avec succès !', res.action_id, () => {
                this.loadData();
                window.dispatchEvent(new CustomEvent('transactions:refresh'));
                window.dispatchEvent(new CustomEvent('timeline:refresh'));
                if (window.BankSyncView && typeof window.BankSyncView.refreshActiveViews === 'function') {
                    window.BankSyncView.refreshActiveViews();
                }
            });
            return true;
        } catch (e) {
            console.error(e);
            showToast("Erreur lors de la mise à jour de la récurrence", "error");
            return false;
        }
    },

    async openAutomationsModal() {
        const signal=this.effects?.signal;

        let cfg: Record<string,string> = {};
        try {
            cfg = await API.get<Record<string,string>>('/api/config/');
        } catch (err) {
            console.error('Erreur chargement config automatismes:', err);
        }

        let promoteSince = cfg.auto_promote_recurrences_since || '';
        if (!promoteSince) {
            const d = new Date();
            d.setDate(d.getDate() - 45);
            promoteSince = d.toISOString().split('T')[0];
        }
        showSeriesAutomations({config:cfg, since:promoteSince, t:key=>window.i18n.t(key), save:update=>this.saveAutomationsConfig(update)},signal);
    },

    async saveAutomationsConfig(update:Record<string,string>) {
        try {
            await API.post('/api/config/',update);
            showToast(window.i18n.t('rec_toast_automations_saved', 'Paramètres des automatismes enregistrés avec succès'), 'success');
            return true;
        } catch (err) {
            console.error('Erreur sauvegarde config automatismes:', err);
            showToast(window.i18n.t('rec_toast_automations_error', (err instanceof Error ? err.message : String(err)) || 'Erreur de sauvegarde'), 'error');
            return false;
        }
    }
});
