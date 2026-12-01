interface FilterAccount { id: number; name: string; type?: string }
interface DatedOperation { date_operation?: string | null }
export interface HistoryFilterChoices {
    accounts: { value: string; label: string }[];
    years: [string, { value: string; label: string }[]][];
}

export function historyFilterChoices(accounts: FilterAccount[], transactions: DatedOperation[], locale: string): HistoryFilterChoices {
    const months = new Set<string>();
    for (const tx of transactions) {
        if (tx.date_operation) months.add(tx.date_operation.slice(0, 7));
    }
    const years = new Map<string, { value: string; label: string }[]>();
    const monthName = new Intl.DateTimeFormat(locale, {month:'long'});
    for (const value of [...months].sort().reverse()) {
        const [year, month] = value.split('-');
        const date = new Date(Number(year), Number(month) - 1, 1);
        if (Number.isNaN(date.getTime())) continue;
        const group = years.get(year) ?? [];
        group.push({ value, label:monthName.format(date) });
        years.set(year, group);
    }
    return {
        accounts:accounts.map(({id, name, type = ''}) => {
            const icon = /livret|epargne|saving/i.test(type) ? '🏦' : /prêt|pret|emprunt|loan/i.test(type) ? '📑' : '💳';
            return { value:String(id), label:icon + ' ' + name };
        }),
        years:[...years],
    };
}

export function transactionBudgetMaps(budgets: { id: number; name: string; is_project?: boolean; categories?: string[] }[]) {
    const budgetsMap: Record<number, string> = {};
    const categoryToBudgetMap: Record<string, string> = Object.create(null);
    for (const budget of budgets) {
        budgetsMap[budget.id] = budget.name;
        if (!budget.is_project) {
            for (const category of budget.categories ?? []) categoryToBudgetMap[category] = budget.name;
        }
    }
    return { budgetsMap, categoryToBudgetMap };
}
