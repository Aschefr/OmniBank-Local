export const periods = ['monthly','yearly','indefinite','custom'] as const;
export type Filter = typeof periods[number] | 'all';
export function calendarMonth(now: Date) {
    const month = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2, '0');
    const last = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
    return {firstDay:month+'-01', endDay:month+'-'+last};
}
export function budgetStatusUrl(type: Filter, custom: {enabled: boolean; start: string | null; end: string | null}, offset: number, year: number) {
    let url = `/api/budgets/status?period_filter=${type}`;
    if (type === 'monthly' || type === 'all') {
        if (custom.enabled && custom.start && custom.end) {
            url += `&date_start=${custom.start}&date_end=${custom.end}`;
        } else {
            url += `&cycle_offset=${offset || 0}`;
        }
    } else if (type === 'yearly') {
        url += `&year=${year}`;
    }
    return url;
}
