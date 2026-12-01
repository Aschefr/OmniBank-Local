import {controllerMethods} from '../controllerMethods';
import type {Action} from './messageContent';

interface Entity extends Record<string, unknown> {
    id: number;
    description?: string;
    name?: string;
    amount?: number;
    date_operation?: string;
}
type State = Record<string,unknown>;
interface Host {pendingActions: Record<string, Action>}

function normalize(value: unknown) {
    return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}
async function lookupNamedEntity(endpoint: string, id: unknown, key: 'name' | 'description', label: unknown) {
    const response = await fetch(endpoint);
    if (!response.ok) return;
    const list: Entity[] = await response.json();
    const byId = list.find(item => item.id === parseInt(String(id)));
    if (byId || !label) return byId;
    const target = normalize(label);
    return list.find(item => normalize(item[key]) === target) ||
        list.find(item => {
            const name = normalize(item[key]);
            return name && (name.includes(target) || target.includes(name));
        });
}

export function closestTransaction(txs: Entity[], params: State) {
    const description = normalize(params.description);
    const amount = parseFloat(String(params.amount));
    let best: Entity | undefined;
    let bestScore = 29;
    for (const tx of txs) {
        let score = 0;
        if (typeof tx.amount !== 'undefined' && Math.abs(Number(tx.amount) - amount) < 0.01) score += 50;
        const candidate = normalize(tx.description);
        if (description && candidate && (candidate.includes(description) || description.includes(candidate))) score += 40;
        if (params.date_operation && tx.date_operation === params.date_operation) score += 30;
        if (score > bestScore) {
            bestScore = score;
            best = tx;
        }
    }
    return best;
}

export const chatActionPreviews = controllerMethods<Host>()({
    /**
     * Mini-diff « Avant ➔ Après » affiché directement sur les cartes d'action en attente (audit #7).
     * Ne liste que les champs réellement modifiés ; silencieux si l'état actuel est introuvable.
     */
    async hydrateActionDiffs() {
        const nodes = document.querySelectorAll<HTMLElement>('.ai-action-diff[data-diff-action-id]:not([data-diff-done])');
        const labels: Record<string,string> = {
            category: window.i18n.t('field_label_category') || 'Catégorie',
            description: window.i18n.t('field_label_description') || 'Libellé',
            amount: window.i18n.t('field_label_amount') || 'Montant',
            monthly_amount: window.i18n.t('field_label_amount') || 'Montant',
            new_limit: window.i18n.t('field_label_new_limit') || 'Nouvelle limite',
            date_operation: window.i18n.t('field_label_date') || 'Date',
            name: window.i18n.t('field_label_name') || 'Nom',
            period: window.i18n.t('field_label_period') || 'Période',
            frequency: window.i18n.t('field_label_frequency') || 'Fréquence',
            type: window.i18n.t('field_label_type') || 'Type',
            day_of_month: window.i18n.t('field_label_day_of_month') || 'Jour du mois',
            date_override: window.i18n.t('field_label_date_override') || 'Date spécifique',
            is_active: window.i18n.t('field_label_is_active') || 'Est actif',
            is_closed: window.i18n.t('field_label_is_closed') || 'Est clôturé',
            categories: window.i18n.t('field_label_categories') || 'Catégories'
        };
        const moneyKeys = ['amount', 'monthly_amount', 'new_limit'];
        const skipKeys = ['id', 'budget_id', 'template_id', 'transaction_id', 'force_write'];
        const fmt = (k: string, v: unknown) => {
            if (v === null || v === undefined || v === '') return '—';
            if (Array.isArray(v)) v = v.join(', ');
            if (typeof v === 'boolean') return v ? (window.i18n.t('val_true') || 'Oui') : (window.i18n.t('val_false') || 'Non');
            if (moneyKeys.includes(k) && !isNaN(parseFloat(String(v)))) return `${parseFloat(String(v)).toFixed(2)} €`;
            return String(v);
        };
        for (const node of nodes) {
            node.setAttribute('data-diff-done', '1');
            try {
                const actionObj = this.pendingActions?.[node.dataset.diffActionId || ''];
                if (!actionObj) continue;
                let current: State | undefined;
                let changes: State = {};
                if (actionObj.action === undefined && actionObj.id !== undefined) {
                    const r = await fetch(`/api/transactions/${actionObj.id}`);
                    if (r.ok) current = await r.json();
                    changes = actionObj.updates || {};
                } else {
                    current = await this.resolveActionCurrentState(actionObj);
                    const p = actionObj.params || {};
                    changes = (p.updates && typeof p.updates === 'object') ? { ...p, ...p.updates } : p;
                }
                if (!current) continue;
                const rows = [];
                for (const [k, newVal] of Object.entries(changes)) {
                    if (skipKeys.includes(k) || k === 'updates' || newVal === null || newVal === undefined) continue;
                    let oldVal = current[k];
                    if (oldVal === undefined && k === 'new_limit') oldVal = current.monthly_amount;
                    if (oldVal === undefined && k === 'categories' && Array.isArray(current.categories)) oldVal = current.categories;
                    const a = fmt(k, oldVal), b = fmt(k, newVal);
                    if (a === b) continue;
                    rows.push(`<div style="display:flex; gap:8px; align-items:baseline; flex-wrap:wrap; font-size:12px; margin-bottom:4px;">
                        <span style="font-weight:600; min-width:90px;">${window.escapeHtml(labels[k] || k)}</span>
                        <span style="color:var(--text-muted); text-decoration:line-through;">${window.escapeHtml(a)}</span>
                        <span aria-hidden="true">➔</span>
                        <span style="color:var(--accent); font-weight:600;">${window.escapeHtml(b)}</span>
                    </div>`);
                }
                if (rows.length) {
                    node.style.cssText = 'margin-bottom:12px; padding:8px 10px; background:rgba(255,255,255,0.04); border-radius:6px;';
                    node.innerHTML = rows.join('');
                }
            } catch (e) { /* le diff est un confort : jamais bloquant */ }
        }
    },

    async resolveActionCurrentState(action: Action): Promise<State | undefined> {
        const params = action.params ??= {};
        try {
            switch (action.action) {
                case 'update_budget_envelope':
                case 'delete_budget_envelope':
                case 'allocate_savings_funds': {
                    const budget = await lookupNamedEntity('/api/budgets', params.budget_id || params.id, 'name', params.name);
                    if (budget && budget.id !== parseInt(String(params.budget_id || params.id))) params.budget_id = budget.id;
                    return budget;
                }
                case 'update_recurrence_template':
                case 'delete_recurrence_template':
                case 'close_recurrence_template': {
                    const template = await lookupNamedEntity('/api/recurrences', params.template_id || params.id, 'description', params.description);
                    if (template) {
                        params.template_id = template.id;
                        if (!params.description && template.description) params.description = template.description;
                    }
                    return template;
                }
                case 'delete_transaction':
                case 'apply_transaction_correction': {
                    const id = parseInt(String(params.transaction_id || params.id));
                    if (!Number.isNaN(id)) {
                        const response = await fetch(`/api/transactions/${id}`);
                        if (response.ok) {
                            const transaction: Entity | null = await response.json();
                            if (transaction) return transaction;
                        }
                    }
                    const query = params.description ? '&search=' + encodeURIComponent(String(params.description)) : '';
                    const response = await fetch('/api/transactions/?limit=100' + query);
                    if (!response.ok) return;
                    const result: Entity[] | {items?:Entity[];transactions?:Entity[]} = await response.json();
                    const best = closestTransaction(Array.isArray(result) ? result : result.items || result.transactions || [], params);
                    if (best) params.transaction_id = best.id;
                    return best;
                }
                case 'set_predicted_paycheck': {
                    const response = await fetch('/api/config/');
                    if (!response.ok) return;
                    const config: State = await response.json();
                    return {
                        amount: parseFloat(String(config.override_paycheck_amount)) || null,
                        day_of_month: parseInt(String(config.base_pay_day)) || null,
                        date_override: config.override_paycheck_date || null
                    };
                }
            }
        } catch { /* Les détails facultatifs peuvent manquer quand le serveur est indisponible. */ }
    }
});
