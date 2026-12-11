export const frequencies = {
    Weekly: 'opt_freq_weekly',
    Monthly: 'opt_freq_monthly',
    Quarterly: 'opt_freq_quarterly',
    'Semi-Annually': 'opt_freq_semi_annually',
    Yearly: 'opt_freq_yearly',
    'Bi-Monthly': 'opt_freq_bimonthly',
};
export type Frequency = keyof typeof frequencies;
export interface Schedule {
    enabled: boolean;
    locked: boolean;
    frequency: Frequency;
    limit: string;
    firstDay: string;
    secondDay: string;
}
interface ScheduledTransaction {
    recurrence_id?: number | null;
    is_yearly?: boolean;
    is_bimonthly?: boolean;
    is_monthly?: boolean;
    recurrence_day_1?: number | null;
    recurrence_day_2?: number | null;
}

// Mensuel par défaut, comme pour une opération existante rendue récurrente (le dernier choix est ensuite gardé)
export function initialSchedule(tx: ScheduledTransaction | undefined, previous: Frequency = 'Monthly', bimonthly = false): Schedule {
    const linked = Boolean(tx?.recurrence_id);
    let frequency = previous;
    if (tx?.is_bimonthly) frequency = 'Bi-Monthly';
    else if (tx?.is_monthly) frequency = 'Monthly';
    else if (tx?.is_yearly) frequency = 'Yearly';
    else if (tx && !linked) frequency = 'Monthly';
    if (!bimonthly && frequency === 'Bi-Monthly') frequency = 'Monthly';
    return { enabled:linked, locked:linked, frequency, limit:'',
        firstDay:String(tx?.recurrence_day_1 || ''), secondDay:String(tx?.recurrence_day_2 || '') };
}

export function occurrenceLimit(value: string) {
    const parsed = Number.parseInt(value, 10);
    return parsed > 0 ? parsed : null;
}

export function nextSecondDay(value: string, previous: string) {
    const first = Number.parseInt(value, 10);
    return first >= 1 && first <= 31 ? String((first + 14) % 30 + 1) : previous;
}

export function recurrenceFields(schedule: Schedule, date: string) {
    if (!schedule.enabled) return {};
    const frequency = schedule.frequency;
    const twiceMonthly = frequency === 'Bi-Monthly';
    const limit = occurrenceLimit(schedule.limit);
    const defaultDay = Number(date.split('-')[2]);
    const day = twiceMonthly ? Number.parseInt(schedule.firstDay, 10) || defaultDay : defaultDay;
    return {
        frequency, is_monthly:frequency === 'Monthly', is_yearly:frequency === 'Yearly',
        is_bimonthly:twiceMonthly, day_of_month:day,
        ...(limit ? { max_occurrences:limit } : {}),
        ...(twiceMonthly ? { recurrence_day_1:day, recurrence_day_2:Number.parseInt(schedule.secondDay, 10) || null } : {}),
    };
}
