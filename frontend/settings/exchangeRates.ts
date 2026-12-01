interface ExchangeRate {id: number; from_currency: string; to_currency: string; rate: number}
export const exchangeRates = {
    async saveBaseCurrency() {
        const val = document.querySelector<HTMLSelectElement>('#conf_base_currency')?.value;
        if (!val) return;
        try {
            await API.post('/api/config/', { base_currency: val });
            window.appBaseCurrency = val;
            showToast(window.i18n.t('toast_config_saved') || 'Devise de référence enregistrée', 'success');
            if (window.app && window.app.refreshAll) {
                window.app.refreshAll();
            }
        } catch (e) {
            console.error(e);
            showToast('Erreur lors de la sauvegarde de la devise', 'error');
        }
    },

    ratesData: [] as ExchangeRate[],

    async loadExchangeRates() {
        const tbody = document.getElementById('exchangeRatesBody');
        if (!tbody) return;

        try {
            this.ratesData = await API.get<ExchangeRate[]>('/api/config/exchange-rates') || [];
            this.filterExchangeRates();
        } catch (e) {
            console.error(e);
            tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--danger); padding:10px;">Erreur de chargement des taux de change</td></tr>`;
        }
    },

    filterExchangeRates() {
        const tbody = document.getElementById('exchangeRatesBody');
        const countBadge = document.getElementById('rateCountBadge');
        if (!tbody) return;

        const query = (document.querySelector<HTMLInputElement>('#rateSearchInput')?.value || '').trim();
        const filtered = this.ratesData.filter(r =>
            window.permissiveMatch([r.from_currency, r.to_currency, `${r.from_currency}/${r.to_currency}`, `${r.from_currency} ${r.to_currency}`], query)
        );

        if (countBadge) {
            countBadge.textContent = `${this.ratesData.length} devises`;
        }

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--text-muted); padding:14px;">${this.ratesData.length === 0 ? 'Aucun taux de change enregistré' : 'Aucun résultat trouvé'}</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(r => `
            <tr style="border-bottom: 1px solid var(--border-color);">
                <td style="padding: 7px 10px; white-space: nowrap;">
                    <span style="font-weight: 700; color: var(--accent); font-size: 12px;">${escapeHtml(r.from_currency)}</span>
                    <span style="color: var(--text-muted); font-size: 12px; margin: 0 3px;">➔</span>
                    <span style="font-weight: 700; color: var(--text-main); font-size: 12px;">${escapeHtml(r.to_currency)}</span>
                </td>
                <td style="padding: 7px 10px; font-weight: 600; color: var(--text-main); font-family: monospace; font-size: 12px;">
                    1 <span style="font-weight: 400; color: var(--text-muted);">${escapeHtml(r.from_currency)}</span> = <strong style="color: var(--accent);">${r.rate}</strong> <span style="font-weight: 400; color: var(--text-muted);">${escapeHtml(r.to_currency)}</span>
                </td>
                <td style="text-align: center; padding: 4px 6px;">
                    <button class="btn-delete-rate" onclick="window.ConfigView.deleteExchangeRate(${r.id})" title="Supprimer" aria-label="Supprimer">✕</button>
                </td>
            </tr>
        `).join('');
    },

    async addExchangeRate() {
        const fromEl = document.querySelector<HTMLInputElement>('#rate_from');
        const toEl = document.querySelector<HTMLInputElement>('#rate_to');
        const valEl = document.querySelector<HTMLInputElement>('#rate_value');

        if (!fromEl || !toEl || !valEl) return;
        const fromCurr = fromEl.value.trim().toUpperCase();
        const toCurr = toEl.value.trim().toUpperCase();
        const rate = parseFloat(valEl.value);

        if (!fromCurr || !toCurr || isNaN(rate) || rate <= 0) {
            return showToast('Veuillez saisir des devises valides et un taux positif', 'error');
        }

        try {
            await API.post('/api/config/exchange-rates', {
                from_currency: fromCurr,
                to_currency: toCurr,
                rate: rate
            });
            fromEl.value = '';
            toEl.value = '';
            valEl.value = '';
            showToast('Taux de change enregistré', 'success');
            await this.loadExchangeRates();
        } catch (e) {
            console.error(e);
            showToast(e instanceof Error ? e.message : 'Erreur lors de l\'enregistrement du taux', 'error');
        }
    },

    async deleteExchangeRate(id: number) {
        try {
            await API.del(`/api/config/exchange-rates/${id}`);
            showToast('Taux de change supprimé', 'success');
            await this.loadExchangeRates();
        } catch (e) {
            console.error(e);
            showToast('Erreur lors de la suppression', 'error');
        }
    },

    async fetchOnlineRates() {
        const btn = document.querySelector<HTMLButtonElement>('#btnFetchOnlineRates');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Actualisation...'; }

        try {
            const res = await API.post<{updated: number}>('/api/config/exchange-rates/fetch-online', {});
            showToast(window.i18n.tp('config_toast_rates_updated', {count: res.updated}) || `${res.updated} taux de change mis à jour en ligne`, 'success');
            await this.loadExchangeRates();
        } catch (e) {
            console.error(e);
            showToast('Impossible d\'actualiser les taux (vérifiez votre connexion)', 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = '🌐 Actualiser en ligne';
            }
        }
    },

};
