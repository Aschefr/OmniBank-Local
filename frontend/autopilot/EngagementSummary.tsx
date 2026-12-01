import { useEffect, useRef, useState } from 'react';
import { Icon, type AutomationStatus } from './AutomationSettings';
import { describePreset } from './presets';

interface Props {
    status: AutomationStatus | null;
    t(key: string): string;
    close(): void;
}

export function EngagementSummary({ status, t, close }: Props) {
    const { active, count, label } = describePreset(status, t);
    const [paused, setPaused] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const remaining = useRef(3000);
    const progress = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (leaving) {
            const timeout = window.setTimeout(close, 320);
            return () => window.clearTimeout(timeout);
        }
        if (paused) return;
        const start = performance.now();
        const duration = remaining.current;
        const tick = window.setInterval(() => {
            const left = Math.max(0, duration - (performance.now() - start));
            if (progress.current) progress.current.style.width = left / 30 + '%';
            if (left === 0) setLeaving(true);
        }, 40);
        return () => {
            window.clearInterval(tick);
            remaining.current = Math.max(0, duration - (performance.now() - start));
        };
    }, [paused, leaving, close]);
    const pills = [
        t('autopilot_hud_mode_' + active.key),
        t(status?.bank_auto_sync_enabled ? 'autopilot_hud_pill_sync' : 'autopilot_hud_pill_sync_import'),
        t('autopilot_hud_pill_reconcile_threshold').replace('{threshold}', String(status?.threshold ?? 85)),
        t('autopilot_hud_pill_automations_count').replace('{count}', String(count)),
    ];
    return <div id="apEngagementHud" className={'ap-engagement-hud' + (leaving ? ' ap-hud-leaving' : '')} style={{display:'flex'}} onClick={() => setLeaving(true)}>
        <div className="ap-hud-backdrop-glow"/><div className="ap-hud-scan-beam"/>
        <div className="ap-hud-banner" onClick={e => e.stopPropagation()} onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => { remaining.current = Math.max(1500, remaining.current); setPaused(false); }}>
            <div className="ap-hud-gyro-wrap"><div className="ap-hud-gyro-ring ring-1"/><div className="ap-hud-gyro-ring ring-2"/>
                <div className="ap-hud-gyro-icon"><Icon name="steering-wheel" size={24}/></div></div>
            <div className="ap-hud-info"><div className="ap-hud-tag-row"><span className="ap-hud-status-badge" id="apHudStatusBadge"
                style={{background:'rgba('+active.rgb+',0.2)', color:active.color, borderColor:active.color}}>{label}</span>
                <span className="ap-hud-live-indicator"><span className="ap-hud-live-dot"/> <span id="apHudLiveText">{t('autopilot_hud_status_mission')}</span></span></div>
                <h3 className="ap-hud-title" id="apHudTitle">{t('autopilot_hud_title')}</h3>
                <p className="ap-hud-desc" id="apHudDesc">{t('autopilot_hud_desc_' + active.key).replace('{active}', String(count))}</p>
                <div className="ap-hud-pills-row" id="apHudPillsRow">{pills.map((pill, i) => <span className="ap-hud-pill" key={i}><span>✓</span> {pill}</span>)}</div></div>
            <button type="button" className="ap-hud-close-btn" onClick={() => setLeaving(true)} aria-label={t('autopilot_hud_close_title')} title={t('autopilot_hud_close_title')}>✕</button>
            <div className="ap-hud-progress-track"><div id="apHudProgressBar" className="ap-hud-progress-bar" ref={progress}/></div>
        </div></div>;
}
