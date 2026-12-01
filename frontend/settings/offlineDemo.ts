export function initialDemoState() {
    const today = new Date().toISOString().slice(0, 10);
    const ym = today.slice(0, 7);
    return {
        accounts: [
            { id: 1, name: 'Compte Courant Principal', initial_balance: 2450.0, current_balance: 3185.5, is_savings: false, is_archived: false, currency: 'EUR' },
            { id: 2, name: 'Livret A Épargne', initial_balance: 8500.0, current_balance: 8800.0, is_savings: true, is_archived: false, currency: 'EUR' }
        ],
        categories: [
            { id: 1, name: 'Revenus & Salaires', type: 'income', parent_id: null, icon: '💰', color: '#10b981' },
            { id: 2, name: 'Logement & Charges', type: 'expense_fixed', parent_id: null, icon: '🏠', color: '#6366f1' },
            { id: 3, name: 'Alimentation & Courses', type: 'expense_var', parent_id: null, icon: '🛒', color: '#f59e0b' },
            { id: 4, name: 'Loisirs & Sorties', type: 'expense_var', parent_id: null, icon: '🎬', color: '#ec4899' }
        ],
        transactions: [
            { id: 101, date: `${ym}-01`, description: 'Virement Salaire Mensuel', amount: 2850.0, type: 'income', category_id: 1, category_name: 'Revenus & Salaires', from_account_id: null, to_account_id: 1, is_checked: true },
            { id: 102, date: `${ym}-05`, description: 'Loyer & Charges', amount: 890.0, type: 'expense_fixed', category_id: 2, category_name: 'Logement & Charges', from_account_id: 1, to_account_id: null, is_checked: true },
            { id: 103, date: `${ym}-12`, description: 'Supermarché Bio', amount: 142.5, type: 'expense_var', category_id: 3, category_name: 'Alimentation & Courses', from_account_id: 1, to_account_id: null, is_checked: true },
            { id: 104, date: `${ym}-15`, description: 'Épargne Mensuelle Livret A', amount: 300.0, type: 'transfer', category_id: null, category_name: 'Virement interne', from_account_id: 1, to_account_id: 2, is_checked: true },
            { id: 105, date: today, description: 'Restaurant & Cinéma', amount: 82.0, type: 'expense_var', category_id: 4, category_name: 'Loisirs & Sorties', from_account_id: 1, to_account_id: null, is_checked: false }
        ],
        budgets: [
            { id: 1, name: 'Alimentation', amount: 450.0, spent: 142.5, remaining: 307.5, period: 'monthly', category_ids: [3] },
            { id: 2, name: 'Loisirs & Sorties', amount: 250.0, spent: 82.0, remaining: 168.0, period: 'monthly', category_ids: [4] }
        ]
    };
}

export async function demoResponse(urlStr:string, config:RequestInit, state:ReturnType<typeof initialDemoState>) {
    const method = (config && config.method) ? config.method.toUpperCase() : 'GET';
    const path = urlStr.replace(/^https?:\/\/[^/]+/, '').split('?')[0];

    const jsonResponse = (data:unknown, status = 200) => new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' }
    });

    if (path === '/api/version' || path === '/api/system/discovery') {
        return jsonResponse({ app: 'OmniBank-Local', name: 'OmniBank Démo', version: '1.2.11', status: 'ok' });
    }
    if (path === '/api/health') {
        return jsonResponse({ status: 'ok' });
    }
    if (path.startsWith('/api/profiles')) {
        return jsonResponse({
            active_profile_id: 'demo',
            profiles: [{ id: 'demo', name: 'Espace Démo', color: '#6366f1', icon: '✨', has_pin: false }]
        });
    }
    if (path.startsWith('/api/config')) {
        return jsonResponse({ base_currency: 'EUR', enable_ai: 'false', enable_org_mode: 'false' });
    }
    if (path.startsWith('/api/setup/status')) {
        return jsonResponse({ needs_setup: false, has_accounts: true });
    }
    if (path.startsWith('/api/accounts')) {
        return jsonResponse(state.accounts);
    }
    if (path.startsWith('/api/categories')) {
        return jsonResponse(state.categories);
    }
    if (path.startsWith('/api/transactions')) {
        if (method === 'POST' && config && config.body) {
            try {
                const body = JSON.parse(String(config.body));
                const newTx = Object.assign({ id: Date.now(), is_checked: true }, body);
                state.transactions.unshift(newTx);
                return jsonResponse(newTx, 201);
            } catch (_) {}
        }
        return jsonResponse({ items: state.transactions, total: state.transactions.length, transactions: state.transactions });
    }
    if (path.startsWith('/api/budgets')) {
        return jsonResponse(state.budgets);
    }
    if (path.startsWith('/api/recurrences')) {
        return jsonResponse([]);
    }
    if (path.startsWith('/api/notifications')) {
        return jsonResponse([]);
    }
    if (path.startsWith('/api/history')) {
        return jsonResponse({ can_undo: false, can_redo: false, items: [] });
    }
    if (path.startsWith('/api/license')) {
        return jsonResponse({ active: false });
    }
    if (path.startsWith('/api/stats')) {
        return jsonResponse({
            total_balance: 11985.5,
            checking_balance: 3185.5,
            savings_balance: 8800.0,
            monthly_income: 2850.0,
            monthly_expenses: 1114.5,
            remaining_to_live: 1735.5,
            accounts: state.accounts,
            recent_transactions: state.transactions
        });
    }
    return jsonResponse({});
}
