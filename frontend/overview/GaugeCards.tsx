import type { ReactNode } from 'react';
import { renderContainer } from '../containerRoot';
import { AnalogGauge, DonutGauge, useGaugeAnimation, type GaugeLabels } from './GaugeGraphics';

export interface GaugeNote { text: string; title: string }
export interface InstallmentLink extends GaugeNote { group: 'late' | 'skip' }
interface Gauge { color: string; label: string; tooltip: string; amount: string; detail: string; provisional?: GaugeNote }
interface Ring extends Gauge {
    percent: number; planned: number | null; variant: string; plannedTitle: string; privateDetail: boolean; negative?: boolean;
    sub?: string; note?: GaugeNote; links?: InstallmentLink[];
}
interface Cadence extends Gauge {
    angle: number; labels: GaugeLabels | null; unit: string; center: string; status: string; statusClass: string; cycle: string; privateCycle: boolean;
}
type Key = 'rav' | 'expenses' | 'cadence';
interface Props { rav: Ring; expenses: Ring; cadence: Cadence; open(key: Key): void; installments(group: 'late' | 'skip'): void }
function Provisional({ note }: { note?: GaugeNote }) {
    return note && <div className="cockpit-gauge-provisional" title={note.title}>{note.text}</div>;
}
function GaugeCard({ id, model, open, children }: { id: Key; model: Gauge; open: Props['open']; children: ReactNode }) {
    return <div className={['cockpit-gauge-card', id === 'cadence' && 'cockpit-analog-card', model.color, 'clickable'].filter(Boolean).join(' ')}
        data-gauge={id} aria-label={model.label} title={model.tooltip} tabIndex={0} role="button" onClick={() => open(id)}
        onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(id); } }}>
        {children}</div>;
}
const detailStyle = { fontWeight: 600, color: 'var(--text-main)', marginTop: 3 };
const subStyle = { color: 'var(--text-muted)', fontSize: 11, marginTop: 2 };
function detailClass(privateValue: boolean) { return 'cockpit-gauge-detail' + (privateValue ? ' privacy-blur' : ''); }
function RingCard({ id, model, open, installments, animated }: { id: 'rav' | 'expenses'; model: Ring; open: Props['open']; installments: Props['installments']; animated: boolean }) {
    const expenses = id === 'expenses';
    return <GaugeCard id={id} model={model} open={open}>
        <div className="cockpit-gauge-wrapper"><DonutGauge id={id} percent={model.percent} planned={model.planned}
            variant={model.variant} tooltip={model.plannedTitle} animated={animated} />
            <div className="cockpit-gauge-center"><div className="cockpit-gauge-percent">{model.percent}%</div>
                <div className="cockpit-gauge-sublabel">{model.label}</div></div></div>
        <div className="cockpit-gauge-caption">
            <div className="cockpit-gauge-amount privacy-blur" style={model.negative ? { color: '#ef4444' } : undefined}>{model.amount}</div>{' '}
            {model.note && <div className="cockpit-gauge-planned privacy-blur" style={expenses ? { color: '#a78bfa' } : undefined} title={model.note.title}>{model.note.text}</div>}{' '}
            <div className={detailClass(model.privateDetail)} style={expenses ? detailStyle : undefined}>{model.detail}</div>{' '}
            {expenses && <div className={detailClass(model.privateDetail)} style={subStyle}>{model.sub}</div>}{' '}
            {model.links?.map(link => <div key={link.group} className="cockpit-gauge-detail cockpit-gauge-link privacy-blur"
                role="link" tabIndex={0} title={link.title} onClick={e => { e.stopPropagation(); installments(link.group); }}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); installments(link.group); } }}>{link.text} →</div>)}{' '}
            <Provisional note={model.provisional} /></div>
    </GaugeCard>;
}
export function GaugeCards({ rav, expenses, cadence, open, installments }: Props) {
    const animated = useGaugeAnimation();
    return <><RingCard id="rav" model={rav} {...{ open, installments, animated }} />
        <RingCard id="expenses" model={expenses} {...{ open, installments, animated }} />
        <GaugeCard id="cadence" model={cadence} open={open}>
            <div className="cockpit-gauge-wrapper cockpit-analog-wrapper"><AnalogGauge needleAngle={cadence.angle} labels={cadence.labels} animated={animated} />
                <div className="cockpit-analog-center">
                    <div className="cockpit-gauge-amount privacy-blur">{cadence.amount}<span className="cockpit-gauge-unit">{cadence.unit}</span></div>{' '}
                    <div className="cockpit-gauge-sublabel privacy-blur">{cadence.center}</div></div></div>
            <div className="cockpit-gauge-caption"><div className={'cockpit-cadence-status ' + cadence.statusClass}>{cadence.status}</div>
                <div className="cockpit-gauge-detail" style={detailStyle}>{cadence.detail}</div>
                <div className={detailClass(cadence.privateCycle)} style={subStyle}>{cadence.cycle}</div>
                <Provisional note={cadence.provisional} /></div>
        </GaugeCard></>;
}
export function mountGaugeCards(host: HTMLElement, props: Props) { renderContainer(host, <GaugeCards {...props} />); }
