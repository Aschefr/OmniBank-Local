export const accountColors = ['#3366ff', '#36b37e', '#ff5630', '#ffab00', '#00b8d9', '#6554c0', '#ff8a65', '#e91e8a', '#8bc34a', '#795548'];
export function accountGroup(type: string) {
    if (/prêt|pret|emprunt|loan|crédit|credit/i.test(type)) return 'loans';
    if (/livret|saving|epargne|épargne|pea|assurance|per|titres/i.test(type)) return 'savings';
    return 'checking';
}

export function loanPaymentParts(balance: number, rate: number, payment: number) {
    const interest = rate > 0 ? Math.round(Math.abs(balance) * (rate / 100) / 12 * 100) / 100 : 0;
    const capital = Math.round(Math.max(0, payment - interest) * 100) / 100;
    return {interest, capital};
}

export function accountTotals(rows: {currency?: string; is_closed: boolean; balance: number}[], base: string) {
    const totals: Record<string, number> = {};
    for (const row of rows) {
        const currency = row.currency || 'EUR';
        if (!row.is_closed) totals[currency] = (totals[currency] || 0) + row.balance;
    }
    if (!Object.keys(totals).length) totals[base] = 0;
    return Object.keys(totals).sort((a,b) => a === base ? -1 : b === base ? 1 : a.localeCompare(b))
        .map(currency => ({currency, total: Math.round(totals[currency] * 100) / 100}));
}
