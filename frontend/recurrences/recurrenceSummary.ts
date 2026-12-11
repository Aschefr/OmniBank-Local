interface Template { id: number | string; amount: number }
interface Occurrence {
    recurrence_id?: number | string | null;
    amount: number;
    date_operation?: string | null;
    reconciliation_date?: string | null;
    is_skipped?: boolean | string;
}

function percent(part: number, total: number) {
    return total ? Math.round(part / total * 100) : 0;
}

export function recurrenceSummary<T extends Template>(templates: T[], occurrences: Occurrence[], year: number, focused?: number | string) {
    const totals = new Map<string, { annual: number; count: number; reconciled: number; amounts: Set<number> }>();
    const latest = new Map<string, Occurrence>();
    for (const tx of occurrences) {
        if (tx.recurrence_id == null || !tx.date_operation) continue;
        const txYear = Number(tx.date_operation.slice(0, 4));
        const key = String(tx.recurrence_id);
        if (txYear <= year && tx.reconciliation_date != null && tx.date_operation > (latest.get(key)?.date_operation ?? '')) {
            latest.set(key, tx);
        }
        if (txYear !== year) continue;
        const group = totals.get(key) ?? { annual: 0, count: 0, reconciled: 0, amounts: new Set<number>() };
        group.annual += tx.amount;
        group.amounts.add(tx.amount);
        group.count++;
        if (tx.reconciliation_date != null || tx.is_skipped === true) group.reconciled++;
        totals.set(key, group);
    }
    let annual = 0, instances = 0, reconciled = 0;
    const rows = templates.filter(row => totals.has(String(row.id)) || String(row.id) === String(focused)).map(row => {
        const key = String(row.id);
        const group = totals.get(key) ?? { annual: 0, count: 0, reconciled: 0, amounts: new Set<number>() };
        annual += group.annual;
        instances += group.count;
        reconciled += group.reconciled;
        return { ...row, totalAnnualAmount: group.annual, displayAmount: latest.get(key)?.amount ?? row.amount,
            totalCount: group.count, reconciledCount: group.reconciled, progressPct: percent(group.reconciled, group.count),
            yearAmounts: [...group.amounts] };
    });
    return { rows, annual, monthly: annual / 12, count: rows.length, instances, reconciled, percent: percent(reconciled, instances) };
}

/** Ce que la recherche de la page Récurrences parcourt : un montant cherché (« 14 ») trouve aussi une série dont
 *  un mois de l'année affichée a eu ce montant, pas seulement son dernier montant. */
export function seriesSearchFields(row: { description: string; category?: string | null; frequency: string;
    displayAmount?: number | null; yearAmounts?: number[] }) {
    const amounts = [...new Set([...(row.displayAmount != null ? [row.displayAmount] : []), ...(row.yearAmounts ?? [])])];
    return [row.description, row.category ?? '', row.frequency, ...amounts.flatMap(a => [a.toString(), a.toFixed(2)])];
}
