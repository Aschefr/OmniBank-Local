import {settingsState} from './settingsState';
export interface ExchangeRate {id: number; from_currency: string; to_currency: string; rate: number}
export const exchangeRates = {
    async saveBaseCurrency(val: string) {
        if (!val) return;
        try {
            await API.post('/api/config/', { base_currency: val });
            window.appBaseCurrency = val;
            settingsState.update({base_currency:val});
            showToast(window.i18n.t('toast_config_saved') || 'Devise de référence enregistrée', 'success');
            if (window.app && window.app.refreshAll) {
                window.app.refreshAll();
            }
        } catch (e) {
            console.error(e);
            showToast(window.i18n.t('msg_save_error'), 'error');
        }
    },

    ratesRequest: 0,

    async loadExchangeRates() {
        const revision = ++this.ratesRequest;
        try {
            const rates = await API.get<ExchangeRate[]>('/api/config/exchange-rates');
            if (revision === this.ratesRequest) settingsState.rates(rates ?? []);
        } catch (error) {
            console.error('Échec du chargement des taux de change', error);
            if (revision === this.ratesRequest) settingsState.rates([], true);
        }
    },

    async addExchangeRate(from: string, to: string, value: string) {
        const fromCurr = from.trim().toUpperCase();
        const toCurr = to.trim().toUpperCase();
        const rate = Number(value);

        if (!fromCurr || !toCurr || !Number.isFinite(rate) || rate <= 0) {
            showToast(window.i18n.t('config_rates_invalid'), 'error');
            return false;
        }

        try {
            await API.post('/api/config/exchange-rates', {
                from_currency: fromCurr,
                to_currency: toCurr,
                rate: rate
            });
            showToast(window.i18n.t('config_rates_saved'), 'success');
            await this.loadExchangeRates();
            return true;
        } catch (e) {
            console.error(e);
            showToast(e instanceof Error ? e.message : window.i18n.t('msg_save_error'), 'error');
        }
    },

    async deleteExchangeRate(id: number) {
        try {
            await API.del(`/api/config/exchange-rates/${id}`);
            showToast(window.i18n.t('config_rates_removed'), 'success');
            await this.loadExchangeRates();
        } catch (e) {
            console.error(e);
            showToast(window.i18n.t('config_rates_remove_error'), 'error');
        }
    },

    async fetchOnlineRates() {
        try {
            const res = await API.post<{updated: number}>('/api/config/exchange-rates/fetch-online', {});
            showToast(window.i18n.tp('config_toast_rates_updated', {count: res.updated}) || `${res.updated} taux de change mis à jour en ligne`, 'success');
            await this.loadExchangeRates();
        } catch (e) {
            console.error(e);
            showToast(window.i18n.t('config_rates_refresh_error'), 'error');
        }
    },

};
