import type {RecurrenceEffects} from './recurrenceEffects';
import type {TimelineProps} from './RecurrenceTimeline';
type TimelineTransaction = TimelineProps['transactions'][number];
export interface Occurrence extends TimelineTransaction {
    category?: string | null; comment?: string; confidence_score?: number; type?: string;
}
export interface Series {
    id: number; description: string; amount: number; frequency: string; type?: string;
    category?: string; is_closed?: boolean; from_account_id?: number | null; to_account_id?: number | null;
    month_of_year?: number | null; displayAmount?: number; day_of_month?: number; max_occurrences?: number | null;
    excluded_months?: number[];
}

export interface SeriesEditorHost {
    effects?:RecurrenceEffects;
    templates: Series[]; lastDisplayTemplates?: Series[]; allTransactions: Occurrence[];
    categories: import('../categories/types').Category[]; selectedYear: number; loadData(): Promise<void>;
}

export function occurrenceFlags(tx:Pick<Occurrence,'is_skipped'|'reconciliation_date'|'comment'>) {
    const skipped=tx.is_skipped===true || tx.is_skipped==='true';
    const comment=tx.comment || '';
    return {skipped,reconciled:!skipped && tx.reconciliation_date!=null,
        adjusted:comment.includes('Auto-ajusté') || comment.includes('Auto-adjusted'),
        autoSkipped:skipped && (comment.includes('Auto-sauté') || comment.includes('Auto-skipped'))};
}
