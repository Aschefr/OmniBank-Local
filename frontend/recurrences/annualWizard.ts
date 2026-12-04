import {controllerMethods} from '../controllerMethods';
import type {Category} from '../categories/types';
import type {SeriesEditorHost} from './series';
import {showRenewalWizard, type RenewalRequest} from './RenewalWizard';

export const annualWizard = controllerMethods<SeriesEditorHost>()({
    async showWizard() {
        const signal=this.effects?.signal;
        let categories:Category[] = [];
        try {
            categories = await API.get<Category[]>('/api/categories/');
            this.categories = categories;
        } catch (error) {
            console.error("Échec du chargement des catégories de renouvellement",error);
        }
        const enabled = window.app.config?.enable_bimonthly;
        showRenewalWizard({
            initialYear:this.selectedYear,series:structuredClone(this.templates),transactions:this.allTransactions || [],
            categories,bimonthly:enabled===true || enabled==='true',t:key=>window.i18n.t(key),
            createCategory:async()=>{
                const name = (await showInlinePrompt(window.i18n.t('wizard_prompt_new_category_title')))?.trim();
                if (!name) return;
                try {
                    const created=await API.post<{name:string}>('/api/categories/',{name,type:'expense_fixed'});
                    this.categories=await API.get<Category[]>('/api/categories/');
                    showToast(window.i18n.t('msg_category_added'));
                    return {name:created.name,categories:this.categories};
                } catch (error) {
                    console.error('Échec de la création de catégorie',error);
                    showToast(window.i18n.t('msg_category_create_error'),'error');
                }
            },
            save:request=>this.saveWizard(request),
        },signal);
    },

    async saveWizard(request:RenewalRequest) {
        try {
            await API.post('/api/recurrences/wizard_generate',request);
        } catch (error) {
            console.error(error);
            await showInlineMessage(window.i18n.t('error_title'),window.i18n.t('rec_generate_error'));
            return false;
        }
        if (request.generate_instances) {
            await showInlineMessage(window.i18n.t('title_success'),window.i18n.t('wizard_msg_success'));
            this.selectedYear=request.target_year;
        }
        window.app.refreshSidebar();
        await this.loadData();
        return true;
    },
});
