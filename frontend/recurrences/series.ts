import type {TimelineProps} from './RecurrenceTimeline';
type TimelineTransaction = TimelineProps['transactions'][number];
export interface Occurrence extends TimelineTransaction {
    category?: string | null; _original_amount?: number; _original_date?: string; comment?: string; confidence_score?: number; type?: string;
}
export interface Series {
    id: number; description: string; amount: number; frequency: string; type?: string;
    category?: string; is_closed?: boolean; from_account_id?: number | null; to_account_id?: number | null;
    month_of_year?: number | null; displayAmount?: number; day_of_month?: number; max_occurrences?: number | null;
}

export interface SeriesEditorHost {
    templates: Series[]; lastDisplayTemplates?: Series[]; allTransactions: Occurrence[];
    categories: import('../categories/types').Category[]; selectedYear: number; loadData(): Promise<void>;
}
