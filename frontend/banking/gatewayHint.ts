// static/js/components/gateway_hint.js — Paiement via un intermédiaire (PayPal, SumUp…) dans les fenêtres de correction.
// Le libellé de la banque ne dit pas qui a été payé : aucune règle n'est créée. La case « Mémoriser cette règle » laisse
// place à une explication ; le nom donné reste sur l'opération et sera proposé aux paiements suivants du même montant.
export const gatewayHint = {
    _cache: new Map<string,boolean>(),

    async isGateway(rawLabel: string | null | undefined) {
        const raw = (rawLabel || '').trim();
        if (!raw) return false;
        if (!this._cache.has(raw)) {
            try {
                const res = await API.post<{is_gateway?: boolean}>('/api/smart-labels/simulate', { raw_label: raw, use_ai_fallback: false });
                this._cache.set(raw, Boolean(res && res.is_gateway));
            } catch (e) {
                return false;
            }
        }
        return this._cache.get(raw) ?? false;
    },
};
