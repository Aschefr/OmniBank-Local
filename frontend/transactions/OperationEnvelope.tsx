interface Budget { id: number; name: string; is_project?: boolean; is_closed?: boolean; envelope_type?: string }
export interface EnvelopeProps {
    budgets: Budget[];
    value?: string;
    change?(value: string): void;
    t(key: string): string;
}

export function OperationEnvelope({budgets, t, value, change}: EnvelopeProps) {
    const active = budgets.filter(budget => !budget.is_closed);
    const projects = active.filter(budget => budget.is_project);
    const savings = active.filter(budget => budget.envelope_type === 'savings');
    const group = (items: Budget[], title: string, prefix='') => items.length > 0 &&
        <optgroup label={prefix + t(title)}>{items.map(({id, name}) => <option key={id} value={id}>{prefix}{name}</option>)}</optgroup>;
    if (!projects.length && !savings.length) return null;
    return <>
        <label htmlFor="op_budget_id" className="input-label" style={{ display:'block', fontSize:12, fontWeight:600, marginBottom:6, color:'var(--text-color)' }}>{t('label_project_envelope')}</label>
        <select value={value} onChange={event => change?.(event.currentTarget.value)} id="op_budget_id" className="inline-input" style={{ width:'100%', borderRadius:8, padding:8, fontSize:13 }}>
            <option value="">{t('opt_no_envelope')}</option>
            {group(projects, 'budget_optgroup_projects')}
            {group(savings, 'budget_optgroup_savings', '🏦 ')}
        </select>
        <p style={{ fontSize:12, color:'var(--text-muted)', margin:'4px 0 0' }}>{t('form_budget_hint')}</p>
    </>;
}
