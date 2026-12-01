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
