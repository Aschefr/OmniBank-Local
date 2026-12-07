// static/js/components/gateway_hint.js — Paiement via un intermédiaire (PayPal, SumUp…) dans les fenêtres de correction.
// Le libellé de la banque ne dit pas qui a été payé : aucune règle n'est créée. La case « Mémoriser cette règle » laisse
// place à une explication ; le nom donné reste sur l'opération et sera proposé aux paiements suivants du même montant.
// Enseigne généraliste (Amazon, Carrefour…) : la case reste proposée mais décochée, avec une mise en garde.
interface LabelKind {gateway: boolean; generalist: boolean}

export const gatewayHint = {
    _cache: new Map<string,LabelKind>(),

    async labelKind(rawLabel: string | null | undefined): Promise<LabelKind> {
        const raw = (rawLabel || '').trim();
        if (!raw) return {gateway: false, generalist: false};
        if (!this._cache.has(raw)) {
            try {
                const res = await API.post<{is_gateway?: boolean; is_generalist_merchant?: boolean}>('/api/smart-labels/simulate', { raw_label: raw, use_ai_fallback: false });
                this._cache.set(raw, {gateway: Boolean(res && res.is_gateway), generalist: Boolean(res && res.is_generalist_merchant)});
            } catch (e) {
                return {gateway: false, generalist: false};
            }
        }
        return this._cache.get(raw) ?? {gateway: false, generalist: false};
    },

    async isGateway(rawLabel: string | null | undefined) {
        return (await this.labelKind(rawLabel)).gateway;
    },
};
