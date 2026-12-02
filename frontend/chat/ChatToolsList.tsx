import {Fragment} from 'react';

const groups = [
    {
        emoji: '📊',
        key: 'analysis',
        access: 'readonly',
        tools: ['get_financial_summary', 'get_upcoming_expenses', 'get_spending_trends', 'get_dashboard_synthesis', 'get_monthly_overview', 'get_net_worth', 'get_account_balances', 'get_spending_analytics', 'get_budgets_status', 'get_recurrence_templates', 'get_net_worth_history', 'get_recent_transactions']
    },
    {
        emoji: '🔍',
        key: 'search',
        access: 'readonly',
        tools: ['search_transactions', 'search_similar_past_spends', 'suggest_transaction_category', 'detect_anomalies_and_subscriptions', 'audit_transactions_integrity', 'generate_csv_export_link']
    },
    {
        emoji: '📈',
        key: 'simulation',
        access: 'readonly',
        tools: ['forecast_balances_history', 'simulate_financial_scenario', 'get_envelopes_impact', 'simulate_loan_amortization', 'get_saving_recommendations']
    },
    {
        emoji: '📚',
        key: 'knowledge',
        access: 'readonly',
        tools: ['get_application_knowledge']
    },
    {
        emoji: '⚡',
        key: 'write',
        access: 'validation',
        tools: ['apply_transaction_correction', 'delete_transaction', 'create_planned_transfer', 'trigger_bank_sync', 'create_budget_envelope', 'update_budget_envelope', 'delete_budget_envelope', 'allocate_savings_funds', 'create_recurrence_template', 'update_recurrence_template', 'close_recurrence_template', 'delete_recurrence_template', 'create_category', 'delete_category', 'set_predicted_paycheck']
    },
    {
        emoji: '🧠',
        key: 'memory',
        access: 'memory',
        tools: ['store_financial_fact', 'forget_financial_fact']
    }
];

export function ChatToolsList({t}:{t:(key:string)=>string}) {
    return <div className="chat-info-groups-list">{groups.map(group=><div className="chat-info-group-card" key={group.key}>
        <div className="chat-info-group-header">
            <span className="chat-info-group-emoji">{group.emoji}</span>
            <div className="chat-info-group-meta"><strong className="chat-info-group-name">{t('chat_group_'+group.key+'_name')}</strong>
                <span className={'access-badge badge-'+group.access}>{t('chat_info_access_'+group.access)}</span></div>
        </div>
        <p className="chat-info-group-desc">{t('chat_group_'+group.key+'_desc')}</p>
        <div className="chat-info-group-tools">{group.tools.map((tool,index)=>{
            const label=t('tool_'+tool) || tool;
            return <Fragment key={tool}>{index>0 && ' '}<code title={t('tool_'+tool+'_desc') || label} className="chat-info-tool-code">{label}</code></Fragment>;
        })}</div>
    </div>)}</div>;
}
