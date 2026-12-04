import type {OperationAutomationProps} from './OperationAutomations';

type Config=OperationAutomationProps['config'];
export interface AutomationDialog {
    open(): Promise<void>;
    close(): void;
}
export const automationDialog: {current:AutomationDialog|null} = {current:null};
export interface AutomationServices {
    load(): Promise<Config>;
    history: OperationAutomationProps['history'];
    save: OperationAutomationProps['save'];
    t: OperationAutomationProps['t'];
}
export const operationAutomationServices:AutomationServices = {
    t:key=>window.i18n.t(key),
    async load() {
        try {
            return await API.get<Config>('/api/config/');
        } catch (error) {
            console.error('[AllOperations] Erreur chargement config automatismes:',error);
            return window.app.config || {};
        }
    },
    history:()=>API.get('/api/transactions/autopilot/history?limit=5'),
    async save(payload) {
        try {
            await API.post('/api/config/',payload);
            if (window.app.config) Object.assign(window.app.config,payload);
            showToast(window.i18n.t('op_auto_save_success'),'success');
            return true;
        } catch (error) {
            console.error('[AllOperations] Erreur sauvegarde config automatismes:',error);
            showToast(window.i18n.t('op_auto_save_error'),'error');
            return false;
        }
    },
};
