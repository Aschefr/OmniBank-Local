import { useState } from 'react';

export interface LearnedRule { id?: number; raw_pattern?: string; clean_label?: string; clean_description?: string; category?: string; is_manual?: boolean }
export interface WorkshopProps {
    rules: LearnedRule[] | null; failed?: boolean; initiallyCollapsed: boolean; persist(collapsed: boolean): void; t(key: string): string;
}

export function RulesWorkshop({ rules, failed, initiallyCollapsed, persist, t }: WorkshopProps) {
    const [collapsed, setCollapsed] = useState(initiallyCollapsed);
    const toggle = () => { persist(!collapsed); setCollapsed(!collapsed); };
    const count = rules?.length ?? 0;
    return <div id="apWorkshopSection" className={'ap-collapsible-card' + (collapsed ? ' collapsed' : '')}>
        <div className="ap-collapsible-header" role="button" tabIndex={0} onClick={toggle} aria-expanded={!collapsed} aria-controls="apWorkshopContent"
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
            <div className="ap-collapsible-title-group">
                <span className="ap-collapsible-icon" style={{ color: 'var(--accent)' }}><svg className="ico" width="16" height="16" aria-hidden="true"><use href="#ni-brain" /></svg></span>
                <div><h3 className="ap-collapsible-title">{t('autopilot_workshop_title')}</h3><p className="ap-collapsible-subtitle">{t('autopilot_workshop_subtitle')}</p></div>
            </div>
            <div className="ap-collapsible-actions"><span id="apWorkshopSummaryPill" className="ap-summary-pill">{t('autopilot_workshop_active_rules').replace('{count}', String(count)).replaceAll('{s}', count > 1 ? 's' : '')}</span>
                <span id="apWorkshopChevron" className="ap-chevron">▾</span></div>
        </div>
        <div id="apWorkshopContent" className="ap-collapsible-content"><div id="apLearnedRulesList" style={{ maxHeight: 320, overflowY: 'auto' }}>
            {rules?.length ? <table className="table" style={{ width: '100%', fontSize: 12, marginTop: 6 }}>
                <thead><tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)' }}>
                    {['raw','clean','category','confidence'].map(key => <th key={key} style={{ padding: '6px 8px', textAlign: key === 'confidence' ? 'right' : 'left' }}>{t('autopilot_workshop_th_' + key)}</th>)}</tr></thead>
                <tbody>{rules.slice(0, 15).map((r,i) => <tr key={r.id ?? i} style={{ borderBottom: '1px solid rgba(255,255,255,.03)' }}>
                    <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>{r.raw_pattern ?? ''}</td>
                    <td style={{ fontWeight: 600 }}>{r.clean_label || r.clean_description || '—'}</td>
                    <td><span className="badge" style={{ fontSize: 12 }}>{r.category || '—'}</span></td>
                    <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{t(r.is_manual ? 'autopilot_rule_manual' : 'autopilot_rule_learned')}</td>
                </tr>)}</tbody>
            </table> : (rules || failed) && <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)', fontSize: failed ? undefined : 12.5 }}>
                {t(failed ? 'autopilot_workshop_empty' : 'autopilot_workshop_empty_sub')}</div>}
        </div></div>
    </div>;
}
