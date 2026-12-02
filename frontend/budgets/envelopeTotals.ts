interface EnvelopeAmounts {
    budget_amount?: number | null;
    spent_to_date?: number | null;
    spent?: number | null;
    planned?: number | null;
}

export function envelopeTotals(envelopes: readonly EnvelopeAmounts[]) {
    let limit = 0;
    let spent = 0;
    let planned = 0;
    for (const envelope of envelopes) {
        limit += envelope.budget_amount ?? 0;
        spent += envelope.spent_to_date ?? envelope.spent ?? 0;
        planned += envelope.planned ?? 0;
    }
    return { limit, spent, planned, pct: limit > 0 ? spent / limit * 100 : 0,
        plannedPct: limit > 0 ? planned / limit * 100 : 0 };
}

export function gaugeWidths(used:number, planned:number) {
    const fill = Math.min(used,100);
    return {fill,preview:planned > 0.5 && used < 100 ? Math.min(planned,100-fill) : 0};
}

export function envelopeBarFill(used: number, planned: number) {
    const {fill,preview:width} = gaugeWidths(used,planned);
    const preview = width > 0
        ? `<span class="bv-env-planned" style="left:${fill}%;width:${width}%"></span>` : '';
    return `<span class="bv-env-fill" style="width:${fill}%"></span>${preview}`;
}

export interface SavingsOverflow {total_savings:number; overflow_amount:number}
export function savingsAfterOverflow(balance:number, overflow?:SavingsOverflow) {
    const withdrawn = overflow && overflow.total_savings > 0
        ? Math.min(balance, overflow.overflow_amount * (balance / overflow.total_savings)) : 0;
    return {withdrawn, effective:balance - withdrawn};
}
