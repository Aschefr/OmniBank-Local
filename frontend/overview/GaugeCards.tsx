import type { ReactNode } from 'react';
import { renderContainer } from '../containerRoot';
import { AnalogGauge, useGaugeAnimation, type GaugeLabels } from './GaugeGraphics';

export interface GaugeNote { text: string; title: string }
export interface InstallmentLink extends GaugeNote { group: 'late' | 'skip' }
interface Gauge { color: string; label: string; tooltip: string; amount: string; detail: string; provisional?: GaugeNote }
interface Ring extends Gauge {
    percent: number; planned: number | null; variant: string; plannedTitle: string; privateDetail: boolean; negative?: boolean;
    sub?: string; note?: GaugeNote; links?: InstallmentLink[];
    /** Grand Reste à vivre : « jusqu'à la paie du …, soit … par jour » et le jour du cycle */
    until?: string; day?: string;
    /** Tuile Dépenses : « sur … prévus » sans répéter le montant */
    scope?: string;
}
interface Cadence extends Gauge {
    angle: number; labels: GaugeLabels | null; unit: string; center: string; status: string; statusClass: string; cycle: string; privateCycle: boolean;
}
type Key = 'rav' | 'expenses' | 'cadence';
interface Props { rav: Ring; expenses: Ring; cadence: Cadence; open(key: Key): void; installments(group: 'late' | 'skip'): void }
function Provisional({ note }: { note?: GaugeNote }) {
    return note && <div className="cockpit-gauge-provisional" title={note.title}>{note.text}</div>;
}
function detailClass(privateValue: boolean) { return 'cockpit-gauge-detail' + (privateValue ? ' privacy-blur' : ''); }
/** Montant en deux tailles : la partie entière porte le chiffre, les centimes et la devise restent discrets. */
export function SplitAmount({ text, unit }: { text: string; unit?: string }) {
    const match = /^(.*?)([.,]\d{2})(\D*)$/.exec(text);
    return <>{match ? match[1] : text}<span className="sx-amount-small">{match ? match[2] + match[3] : ''}{unit}</span></>;
}
function Tile({ id, model, open, className, children }: { id: Key; model: Gauge; open: Props['open']; className: string; children: ReactNode }) {
    return <div className={'sx-card sx-tile clickable ' + className} data-gauge={id} aria-label={model.label} title={model.tooltip}
        tabIndex={0} role="button" onClick={() => open(id)}
        onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(id); } }}>
        <div className="sx-tile-label">{model.label}</div>{children}</div>;
}
const tone: Record<string, string> = { 'gauge-red': 'is-danger', 'gauge-orange': 'is-warning' };
function Hero({ model, open }: { model: Ring; open: Props['open'] }) {
    const planned = model.planned != null && model.planned > model.percent ? model.planned : null;
    return <Tile id="rav" model={model} open={open} className={'sx-hero ' + (tone[model.color] ?? '')}>
        <div className={'sx-hero-amount privacy-blur' + (model.negative ? ' is-negative' : '')}><SplitAmount text={model.amount} /></div>
        <div className="sx-hero-until privacy-blur">{model.until ?? model.detail}</div>
        <div className="sx-bar sx-hero-bar" title={model.plannedTitle || undefined}>
            {planned != null && <span className="sx-bar-planned" style={{ width: planned + '%' }} />}
            <span className="sx-bar-fill" style={{ width: model.percent + '%' }} /></div>
        <div className="sx-hero-foot"><span className={detailClass(model.privateDetail)}>{model.percent} % {model.until ? model.detail : ''}</span>
            {model.day && <span>{model.day}</span>}</div>
        {model.note && <div className="sx-tile-sub privacy-blur" title={model.note.title}>{model.note.text}</div>}
        <Provisional note={model.provisional} />
    </Tile>;
}
export function GaugeCards({ rav, expenses, cadence, open }: Props) {
    const ready = useGaugeAnimation();
    return <><Hero model={rav} open={open} />
        <Tile id="expenses" model={expenses} open={open} className="sx-tile-expenses">
            <div className="sx-tile-value privacy-blur"><SplitAmount text={expenses.amount} /></div>
            <div className={detailClass(expenses.privateDetail)}>{expenses.scope ?? expenses.detail}</div>
            <div className="sx-bar sx-tile-bar">{expenses.planned != null && <span className="sx-bar-planned" style={{ width: expenses.planned + '%' }} />}
                <span className="sx-bar-fill" style={{ width: expenses.percent + '%' }} /></div>
            <Provisional note={expenses.provisional} />
        </Tile>
        <Tile id="cadence" model={cadence} open={open} className="sx-tile-cadence">
            <div className="sx-tile-gauge" aria-hidden="true"><AnalogGauge needleAngle={cadence.angle} id="cadenceTile" labels={cadence.labels} animated={ready} compact /></div>
            <div className="sx-tile-value privacy-blur"><SplitAmount text={cadence.amount} unit={cadence.unit} /></div>
            <div className="cockpit-gauge-detail privacy-blur">{cadence.center}</div>
            <div className={'sx-status ' + cadence.statusClass}>{cadence.status}</div>
            <Provisional note={cadence.provisional} />
        </Tile></>;
}
export function mountGaugeCards(host: HTMLElement, props: Props) { renderContainer(host, <GaugeCards {...props} />); }
