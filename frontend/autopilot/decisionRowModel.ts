import { decisionAmount, type DecisionRowData } from './DecisionRow';
import { decisionButtons } from './DecisionActions';
import { amountChange, decisionHistory, type AuditDecision } from './DecisionDetails';

interface FeedDecision extends AuditDecision {
    id: number;
    confidence_score?: number | null;
    account_color?: string;
    entity_type?: string;
    details?: AuditDecision['details'] & {
        decision_reason?: string;
        linked_to_forecast_id?: number;
        manual_linked_forecast?: boolean;
        template_description?: string;
    };
}

const shortLabels: Record<string, string> = {
    reconciled_confirmed: 'reconciled',
    linked_coming: 'linked_coming',
    budget_created: 'budget_created',
    deviant_confirmed: 'deviant',
    promoted: 'promoted',
    recurrence_attached: 'recurrence_attached',
};

// Propositions budgétaires : l'étiquette suit l'état réel (appliquée, proposée, écartée, expirée)
const budgetProposals: Record<string, [string, string]> = {
    budget_creation_suggestion: ['budget_created', 'budget_proposal'],
    budget_recalibration: ['budget_recalibrated', 'budget_recalib'],
    budget_suggestion: ['budget_recalibrated', 'budget_recalib'],
    budget_adjustment: ['budget_recalibrated', 'budget_recalib'],
    budget: ['budget_recalibrated', 'budget_recalib'],
};
export function budgetProposalKind(d: Pick<AuditDecision, 'decision_type' | 'action'>): string | null {
    const kinds = budgetProposals[d.decision_type];
    if (!kinds) return null;
    if (d.action === 'SUGGESTED') return kinds[1] + '_pending';
    if (d.action === 'DISMISSED') return kinds[1] + '_dismissed';
    if (d.action === 'EXPIRED') return kinds[1] + '_expired';
    return kinds[0];
}

function classify(d: FeedDecision): [string, string] {
    const { action, decision_type: type, details } = d;
    if (action === 'LINKED_MANUAL' || details?.manual_linked_forecast) return ['emerald', 'linked_forecast_done'];
    if (action === 'AUTO_COMMIT_SUSPECTED_DUPLICATE_PENDING_REVIEW') return ['amber', 'suspected_dup_pending'];
    if (['AUTO_COMMIT_PENDING_REVIEW', 'AUTO_COMMIT_COMING_PENDING_REVIEW', 'AUTO_RECONCILED_DEVIANT_PENDING_REVIEW'].includes(action))
        return ['amber', 'pending_review'];
    if (['reconciliation', 'reconcile'].includes(type)) {
        if (details?.linked_to_forecast_id || details?.decision_reason === 'linked_forecast')
            return ['emerald', 'linked_forecast_done'];
        if (action === 'LINKED_COMING') return ['emerald', 'linked_coming'];
        if (action === 'LINKED_COMING_PENDING_REVIEW') return ['amber', 'pending_review'];
        return ['emerald', action === 'AUTO_RECONCILED_DEVIANT' ? 'deviant_confirmed' : 'reconciled_confirmed'];
    }
    if (action === 'AUTO_SKIPPED_UNRECONCILED' || type === 'recurrence_skip') return ['slate', 'recurrence_skipped'];
    if (action === 'AUTO_CLOSED_SKIPPED' || type === 'recurrence_close') return ['slate', 'recurrence_closed'];
    if (type === 'recurrence_attach') return ['purple', 'recurrence_attached'];
    if (type === 'recurrence_promotion' && details?.decision_reason === 'first_month_fixed')
        return ['purple', 'first_month_recurrence'];
    if (['recurrence', 'recurrence_promoted', 'recurrence_promotion'].includes(type)) return ['purple', 'promoted'];
    if (type === 'recurrence_hike') return ['purple', 'hike'];
    if (type === 'budget_recurrence_sync') return ['amber', 'budget_synced'];
    if (type === 'budget_enrichment_suggestion') return ['amber', 'budget_enriched'];
    const proposal = budgetProposalKind(d);
    if (proposal) return [/_(dismissed|expired)$/.test(proposal) ? 'slate' : 'amber', proposal];
    if (type === 'transfer_link' || details?.decision_reason === 'internal_transfer_same_statement')
        return ['blue', 'transfer_linked'];
    return ['blue', action === 'AUTO_COMMIT_COMING' ? 'coming_detected' : 'committed'];
}

function amountColor(d: FeedDecision, paired: boolean, struck: boolean) {
    const normal = 'var(--text-main)';
    const positive = 'var(--success)';
    const { decision_type: type, details } = d;
    if (type === 'budget_suggestion' && details?.suggested_amount !== undefined) {
        const delta = details.delta_pct ?? 0;
        return delta > 0 ? positive : delta < 0 ? 'var(--warning)' : normal;
    }
    if (type === 'recurrence_hike' && details?.new_amount !== undefined) return positive;
    if (
        (type === 'budget_recurrence_sync' && details?.old_amount !== undefined && details.new_amount !== undefined) ||
        type === 'transfer_link' ||
        paired
    )
        return normal;
    if (struck || Math.abs(d.amount) < 0.005) return 'var(--text-muted)';
    const proposal = budgetProposalKind(d);
    if (proposal && proposal !== 'budget_created' && proposal !== 'budget_recalibrated')
        return /_(dismissed|expired)$/.test(proposal) ? 'var(--text-muted)' : normal;
    return d.amount < 0 ? normal : positive;
}

export function decisionRow(
    d: FeedDecision,
    lang: string,
    t: (key: string) => string,
    format: (value: number) => string,
): DecisionRowData {
    const [color, kind] = classify(d);
    const key = 'autopilot_action_' + kind;
    const full = t(key);
    const desc = t(key + '_desc');
    const paired = d.details?.decision_reason === 'internal_transfer_same_statement';
    const history = decisionHistory(d, t, lang);
    const amount = decisionAmount(d, format);
    const override = d.user_override?.is_overridden ? d.user_override : undefined;
    const shortKey = shortLabels[kind] && 'autopilot_short_' + shortLabels[kind];
    const short = shortKey && t(shortKey);
    return {
        id: d.id,
        label: d.label || t('autopilot_feed_no_label'),
        account: d.account_name,
        originalLabel: override?.description_changed ? override.original_description : undefined,
        category: d.category || '—',
        color: d.account_color || '#3366ff',
        status: d.is_undone ? t('autopilot_feed_badge_undone') : short && short !== shortKey ? short : full,
        badge: d.is_undone ? 'badge-slate' : 'badge-' + color,
        tooltip:
            desc === key + '_desc' ||
            ['committed', 'promoted', 'hike', 'budget_recalibrated', 'budget_created'].includes(kind) || kind.startsWith('budget_proposal') || kind.startsWith('budget_recalib_')
                ? full
                : desc.replace('{name}', d.details?.template_description ?? ''),
        score: paired || d.confidence_score == null ? null : Math.round(d.confidence_score),
        amount,
        amountColor: amountColor(d, paired, amount.struck),
        undone: !!d.is_undone,
        edited: !!override,
        buttons: decisionButtons(d),
        details: { d, lang, changes: amountChange(d, format), events: history.events },
        followup: history.summary,
    };
}
