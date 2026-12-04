import {automationGroups} from './automationRules';
export {automationCount, automationGroups, automationKeys} from './automationRules';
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
        {group.category === 'always' && <div className="ap-always-note">{t('autopilot_cat_always_desc')}</div>}
        <div className="ap-automation-options">{group.keys.map(key => {
            const on = !!checked[key];
            const driven = on && status?.is_enabled && group.category !== 'always';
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
