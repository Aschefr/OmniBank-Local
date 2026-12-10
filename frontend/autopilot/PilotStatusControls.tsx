import {switchedCount} from './automationRules';
import {createRef, useState, type ReactNode} from 'react';
import {automationCount, Icon} from './AutomationSettings';
import type {Status} from './status';

export const pilotPresentation = createRef<{
    setStatus(value: Status): void;
    setReviewCount(value: number): void;
    setSyncing(value: boolean): void;
    retryReview(retry: (() => void) | null): void;
    engage(): void;
}>();

type Translate = (key: string) => string;

export function LastCycle({status, t}: {status: Status | null; t: Translate}) {
    const iso = status?.last_bank_sync_at || status?.last_execution_at || status?.last_execution || status?.last_run_at;
    let text = status ? t('autopilot_kpi_no_sync') : '--';
    let title;
    if (iso) {
        const date = new Date(iso);
        if (Number.isNaN(date.valueOf())) text = t('autopilot_kpi_recently');
        else {
            const today = new Date();
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            const key = date.toDateString() === today.toDateString() ? 'today'
                : date.toDateString() === yesterday.toDateString() ? 'yesterday' : 'date';
            const time = date.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
            text = t('autopilot_kpi_' + key + '_at').replace('{time}', time)
                .replace('{date}', date.toLocaleDateString([], {day:'2-digit', month:'2-digit'}));
            title = date.toLocaleString();
        }
    }
    return <span id="apLastExecTime" className="ap-kpi-status-val" title={title}>{text}</span>;
}

export function MasterSwitch({status, t, engaged = false, change, children}: {
    status: Status | null;
    t: Translate;
    engaged?: boolean;
    change(enabled: boolean): Promise<void> | void;
    children?: ReactNode;
}) {
    const enabled = !!status?.is_enabled;
    const [pending, setPending] = useState(false);
    const [focused, setFocused] = useState(false);
    const toggles = status?.managed_subtoggles ?? status?.subtoggles ?? {};
    const active = Array.isArray(toggles) ? switchedCount(Object.fromEntries(toggles.flatMap(item => item.key ? [[item.key, !!item.enabled]] : []))) : switchedCount(toggles);
    const preset = status?.preset;
    const count = active || (preset === 'full' ? automationCount : preset === 'balanced' ? 5 : 0);
    const label = (short: boolean) => t('autopilot_state_' + (preset ?? 'custom') + (short ? '_short' : ''))
        .replace('{count}', String(count)).replace('{total}', String(automationCount));
    async function toggle() {
        if (!status || pending) return;
        setPending(true);
        try { await change(!enabled); }
        finally { setPending(false); }
    }
    return <div id="apHeroMasterSwitch" className={'ap-hero-master-switch ' + (enabled ? 'is-active preset-' + (preset ?? 'balanced') : 'is-inactive') + (engaged ? ' ap-switch-engaged' : '')}
        style={{position:'relative', outline:focused ? '2px solid var(--accent)' : undefined}}>
        <input type="checkbox" id="apMasterSwitch" role="switch" aria-label={t('autopilot_master_toggle')}
            title={t('autopilot_master_toggle_title')} checked={enabled} disabled={!status || pending} aria-busy={pending}
            onChange={() => void toggle()} onFocus={event => setFocused(event.currentTarget.matches(':focus-visible'))}
            onBlur={() => setFocused(false)} onKeyDown={event => {
                if (event.key === 'Enter') { event.preventDefault(); void toggle(); }
            }}
            style={{position:'absolute', inset:0, width:'100%', height:'100%', margin:0, opacity:0, zIndex:1, cursor:'pointer'}} />
        <div className="ap-hero-switch-knob">
            <span className="ap-hero-switch-icon-inactive"><Icon name="power" size={16} /></span>
            <span className="ap-hero-switch-icon-active"><Icon name="steering-wheel" size={18} /></span>
        </div>
        <div className="ap-hero-switch-content">
            <div className="ap-hero-switch-header">
                <span className="ap-hero-switch-title">{t('autopilot_master_toggle')}</span>
                <span className="ap-hero-switch-dot"/>
            </div>
            <div id="apHeroSwitchStateText" className="ap-hero-switch-state">{enabled ?
                <><span className="ap-state-full">{label(false)}</span><span className="ap-state-short">{label(true)}</span></>
                : t('autopilot_state_standby')}</div>
        </div>
        {children}
    </div>;
}
