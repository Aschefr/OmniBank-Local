import { useEffect, useState } from 'react';
export interface GaugeLabels { avg?: string; zero?: string; max?: string; isRunway?: boolean }
/** compact : petite jauge de tuile, sans graduations écrites, couleurs d'état du thème et aiguille sobre */
export function AnalogGauge({ needleAngle, id = 'cadence', labels, animated = true, compact = false }: { needleAngle: number; id?: string; labels?: GaugeLabels | null; animated?: boolean; compact?: boolean }) {
    const avgLabel = (labels && labels.avg) || window.i18n.t('cockpit_cadence_scale_avg') || 'Moy.';
    const zeroLabel = (labels && labels.zero) || window.i18n.t('cockpit_cadence_scale_zero') || '0';
    const maxLabel = (labels && labels.max) || window.i18n.t('cockpit_cadence_scale_max') || '2×';
    const isRunway = !!(labels && labels.isRunway);
    const gradId = (isRunway ? 'cockpitRunwayGrad' : 'cockpitAnalogGrad') + (compact ? '_' + id : '');
    const states = ['var(--success)', 'var(--warning)', 'var(--danger)'];
    return (
        <svg className={'cockpit-gauge-svg cockpit-analog-svg' + (compact ? ' is-compact' : '')} viewBox={compact ? '14 30 152 86' : '0 0 180 132'} xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                    {compact ? (isRunway ? [...states].reverse() : states).map((color, i) => <stop key={i} offset={i * 50 + '%'} stopColor={color} />)
                    : isRunway ? <>
                        <stop offset="0%" stopColor="#ef4444" />
                        <stop offset="25%" stopColor="#f59e0b" />
                        <stop offset="50%" stopColor="#10b981" />
                        <stop offset="75%" stopColor="#06b6d4" />
                        <stop offset="100%" stopColor="var(--accent)" />
                    </> : <>
                        <stop offset="0%" stopColor="#10b981" />
                        <stop offset="35%" stopColor="#06b6d4" />
                        <stop offset="50%" stopColor="#3b82f6" />
                        <stop offset="75%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#ef4444" />
                    </>}
                </linearGradient>
            </defs>
            <path className="cockpit-analog-bg"
                d="M 24 108 A 66 66 0 0 1 156 108"
                fill="none" strokeWidth="10" strokeLinecap="round" />
            <path className="cockpit-analog-arc"
                d="M 24 108 A 66 66 0 0 1 156 108"
                fill="none" stroke={'url(#' + gradId + ')'} strokeWidth="10" strokeLinecap="round" />
            {!compact && <>
            <line x1="16" y1="108" x2="22" y2="108" className="cockpit-gauge-tick" />
            <text x="18" y="125" textAnchor="middle" className="cockpit-gauge-scale-txt">{zeroLabel}</text>
            <line x1="90" y1="34" x2="90" y2="40" className="cockpit-gauge-tick" />
            <text x="90" y="27" textAnchor="middle" className="cockpit-gauge-scale-txt">{avgLabel}</text>
            <line x1="158" y1="108" x2="164" y2="108" className="cockpit-gauge-tick" />
            <text x="162" y="125" textAnchor="middle" className="cockpit-gauge-scale-txt">{maxLabel}</text></>}
            <g id={'cockpitNeedle_' + id} className="cockpit-gauge-needle" style={{ transformOrigin: '90px 108px', transform: 'rotate(' + (animated ? needleAngle : -90) + 'deg)' }} data-target-angle={needleAngle}>
                <polygon points="87.5,108 92.5,108 91,48 89,48" fill="#f43f5e" />
                <line x1="90" y1="108" x2="90" y2="46" stroke="#f43f5e" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="90" cy="46" r="3" fill="#fb7185" />
                <circle cx="90" cy="108" r="7.5" className="cockpit-needle-pivot-bg" strokeWidth="2" />
                <circle cx="90" cy="108" r="4" fill="#f43f5e" />
            </g>
        </svg>);
}
const radius = 84;
const circumference = 2 * Math.PI * radius;
export function DonutGauge({ id, percent, planned, tooltip = '', variant = 'planned-green', animated = true }: {
    id: string; percent: number; planned?: number | null; tooltip?: string; variant?: string; animated?: boolean;
}) {
    function arc(value: number, secondary: boolean) {
        return <circle className={secondary ? 'cockpit-gauge-arc-planned ' + variant : 'cockpit-gauge-arc'}
            id={'cockpitArc_' + id + (secondary ? '_planned' : '')} cx={90} cy={90} r={radius} strokeWidth={12}
            strokeDasharray={circumference} strokeDashoffset={circumference} transform="rotate(-90 90 90)"
            style={animated ? { strokeDashoffset: circumference * (1 - Math.max(0, value) / 100), opacity: value > 0 ? (secondary ? 0.45 : 1) : 0 } : undefined}>
            {secondary && tooltip && <title>{tooltip}</title>}</circle>;
    }
    return <svg className="cockpit-gauge-svg" viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg">
        <circle className="cockpit-gauge-bg" cx={90} cy={90} r={radius} strokeWidth={12} />
        {planned != null && planned > percent && arc(planned, true)}{arc(percent, false)}
    </svg>;
}
export function useGaugeAnimation() {
    const [ready, setReady] = useState(false);
    useEffect(() => { const frame = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(frame); }, []);
    return ready;
}
