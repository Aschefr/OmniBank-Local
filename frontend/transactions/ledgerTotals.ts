interface Transaction {
    type?: string; amount: number; from_account_id?: number; to_account_id?: number;
}
export function transactionTotals(items: Transaction[], account: number | null) {
    let income = 0, expense = 0;
    for (const item of items) {
        const incoming = account != null && item.to_account_id === account && item.from_account_id !== account;
        const outgoing = account != null && item.from_account_id === account && item.to_account_id !== account;
        if (incoming || (!outgoing && item.type === 'income')) income += item.amount || 0;
        else if (outgoing || item.type?.startsWith('expense_')) expense += item.amount || 0;
    }
    return { count: items.length, income, expense, net: income - expense };
}

export type Totals = ReturnType<typeof transactionTotals>;
