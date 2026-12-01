interface Transaction {
    description?: string; category?: string | null; amount?: number; type?: string; attachments?: string | null;
    from_account_id?: number; to_account_id?: number; budget_id?: number; check_slip_number?: string; date_operation: string;
}
interface Filters {
    view: 'timeline' | 'history';
    query: string; type: string; categories: string[]; withAttachments: boolean;
    account?: number | null;
    budgets: Record<number,string>;
    accounts: Record<number,string>;
    uncategorized?: string;
    match(fields: (string | undefined | null)[], query: string): boolean;
}

export function filterTransactions<T extends Transaction>(items: T[], filters: Filters): T[] {
    const {query, type, categories, withAttachments, account, uncategorized} = filters;
    if (!query && !type && !categories.length && !withAttachments && !account) return items;
    const history = filters.view === 'history';
    const matchesEmpty = history && [uncategorized || 'Sans catégorie', 'Sans catégorie', 'Uncategorized'].some(c => categories.includes(c));
    return items.filter(tx => {
        if (type && tx.type !== type) return false;
        if (account && tx.from_account_id !== account && tx.to_account_id !== account) return false;
        if (withAttachments && !tx.attachments) return false;
        if (categories.length) {
            const categoryMatches = tx.category ? categories.includes(tx.category) : matchesEmpty || (!history && tx.category === '' && categories.includes(''));
            if (!categoryMatches) return false;
        }
        if (!query) return true;
        const fields = [tx.description, tx.category, tx.amount?.toString(), tx.amount?.toFixed(2), tx.check_slip_number,
            tx.budget_id != null ? filters.budgets[tx.budget_id] : undefined,
            tx.from_account_id != null ? filters.accounts[tx.from_account_id] : undefined,
            tx.to_account_id != null ? filters.accounts[tx.to_account_id] : undefined];
        if (history) fields.push(tx.date_operation);
        return filters.match(fields, query);
    });
}
