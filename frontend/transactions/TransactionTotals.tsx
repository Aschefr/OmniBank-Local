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
export function TransactionTotals({ totals, t, money }: { totals: Totals; t(key: string): string; money(value: number): string }) {
    const netColor = totals.net > 0 ? 'var(--color-income)' : totals.net < 0 ? 'var(--color-expense)' : 'inherit';
    const fields = [
        { key: 'allops_label_operations', value: totals.count, color: 'inherit' },
        { key: 'allops_label_expenses', value: money(totals.expense), color: 'var(--color-expense)' },
        { key: 'type_income', value: money(totals.income), color: 'var(--color-income)' },
        { key: 'allops_label_total_shown', value: money(totals.net), color: netColor },
    ];
    return <div className="history-totals-grid" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', width: '100%', alignItems: 'center' }}>
        {fields.map(({ key,value,color }, index) => <div key={key} className={index === 3 ? 'total-affiche-box' : undefined}
            style={{ flex: 1, minWidth: index ? 100 : 70, textAlign: index === 3 ? 'right' : undefined }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{t(key)}</span> <br /> <strong style={{ fontSize: index === 3 ? 15 : 14, color, whiteSpace: 'nowrap' }}>{value}</strong>
        </div>)}
    </div>;
}
