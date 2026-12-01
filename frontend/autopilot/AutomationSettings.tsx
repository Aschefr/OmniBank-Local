export const automationGroups = [
    { category: 'operations', icon: 'tray', keys: ['auto_reconcile_transactions', 'auto_commit_incoming_transactions',
        'auto_assign_chameleon_fallback', 'auto_close_empty_import_sas', 'bank_auto_sync_enabled'] },
    { category: 'merchants', icon: 'tag', keys: ['auto_create_missing_categories'] },
    { category: 'recurrences', icon: 'repeat', keys: ['auto_promote_recurrences', 'auto_link_deviant_recurrences',
        'auto_propagate_recurrence_hikes', 'auto_skip_unreconciled_recurrences', 'auto_close_unreconciled_recurrences'] },
    { category: 'budgets', icon: 'chart-bar', keys: ['enable_budget_creation_suggestions', 'enable_budget_recalibration_suggestions',
        'auto_create_budget_envelopes', 'auto_apply_budget_suggestions'] },
] as const;
export const automationKeys = automationGroups.flatMap(group => [...group.keys]);
export const automationCount = automationKeys.length;
export interface AutomationStatus { preset?: 'balanced' | 'full' | 'custom'; threshold?: number; bank_auto_sync_enabled?: boolean; is_enabled?: boolean; managed_subtoggles?: Record<string, boolean> }
export interface AutomationProps { status: AutomationStatus | null; change(key: string, enabled: boolean): void; t(key: string): string }

export function Icon({ name, size, className }: { name: string; size: number; className?:string }) {
    return <svg className={className ? `ico ${className}` : 'ico'} width={size} height={size} aria-hidden="true"><use href={'#ni-' + name} /></svg>;
}
export function AutomationSettings({ status, change, t }: AutomationProps) {
    const checked = status?.managed_subtoggles ?? {};
    return <>{automationGroups.map(group => <div className="ap-automation-group" key={group.category}>
        <div className="ap-automation-heading">
            <div><span><Icon name={group.icon} size={group.icon === 'tray' ? 16 : 15} /></span>
                <strong>{t('autopilot_cat_' + group.category)}</strong></div>
            <span className="badge">{group.keys.filter(key => checked[key]).length}/{group.keys.length}</span>
        </div>
        <div className="ap-automation-options">{group.keys.map(key => {
            const on = !!checked[key];
            const driven = on && status?.is_enabled;
            const label = t('autopilot_subtoggle_' + key);
            return <div className="ap-automation-option" key={key}>
                <div className="ap-automation-copy"><div className="ap-automation-label" style={{ color: on ? 'var(--text-main)' : 'var(--text-muted)' }}>
                    <span>{label}</span>{driven && <span className="badge ap-automation-driven"><Icon name="robot" size={13} /> {t('autopilot_badge_driven')}</span>}
                </div><div id={'ap-help-' + key} className="ap-automation-description">{t('autopilot_subtoggle_' + key + '_desc')}</div></div>
                <label className="switch"><input type="checkbox" aria-label={label} aria-describedby={'ap-help-' + key}
                    checked={on} onChange={e => change(key, e.target.checked)} /><span className={'slider round' + (driven ? ' ap-driven-slider' : '')} /></label>
            </div>;
        })}</div>
    </div>)}</>;
}
