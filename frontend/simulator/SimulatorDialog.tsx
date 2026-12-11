import {EmojiIcon} from '../layout/IconText';
import { useState, type ReactNode } from 'react';
import type { SimulationEvent } from './ScenarioEvents';

export interface Preset {
    id: string; name: string; description: string; color: string; i18n_key: string;
    name_en?: string; name_fr?: string; desc_en?: string; desc_fr?: string; personal_only?: boolean;
}
export interface ScenarioInput { name: string; description: string; color: string }
export interface EventInput { label: string; event_type: string; amount: number; account_id: number | null; start_date: string;
    duration_months: number; notes: string; is_active: true }
export type Dialog =
    | { kind: 'scenario'; scenario: { name: string; description?: string; color?: string } | null; save(input: ScenarioInput): void | Promise<void> }
    | { kind: 'event'; event: (SimulationEvent & { notes?: string }) | null; accounts: { id: number; name: string }[]; today: string; save(input: EventInput): void | Promise<void> }
    | { kind: 'presets'; presets: Preset[]; org: boolean; lang: string; apply(id: string): void | Promise<void> };
export type SimulatorDialogProps = Dialog & { t(key: string): string; close(): void };

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
    return <div><label className="input-label" htmlFor={id}>{label}</label>{children}</div>;
}

function EventFields({ event, today, accounts, t }: Extract<SimulatorDialogProps, { kind: 'event' }>) {
    const [duration, setDuration] = useState(String(event?.duration_months || 1));
    const [dim, setDim] = useState(false);
    return <>
        <Field id="simEvLabel" label={t('sim_field_label') + ' *'}><input id="simEvLabel" name="label" className="inline-input" required defaultValue={event?.label} placeholder={t('sim_ph_event_label')} /></Field>
        <div className="sim-ev-grid">
            <Field id="simEvType" label={t('sim_field_type')}><select id="simEvType" name="event_type" className="inline-input" defaultValue={event?.event_type ?? 'one_off_expense'} onChange={e => {
                const once = e.target.value.startsWith('one_off_');
                setDim(once);
                if (once) setDuration('1');
            }}>{['one_off_expense', 'one_off_income', 'recurring_expense', 'recurring_income', 'percentage_adjustment'].map(type =>
                <option key={type} value={type}>{t('sim_event_type_' + type)}</option>)}</select></Field>
            <Field id="simEvAmount" label={t('sim_field_amount') + ' *'}><input id="simEvAmount" name="amount" className="inline-input" type="number" step="0.01" required defaultValue={event?.amount ?? 1000} /></Field>
        </div>
        <div className="sim-ev-grid">
            <Field id="simEvStartDate" label={t('sim_field_start_date') + ' *'}><input id="simEvStartDate" name="start_date" className="inline-input" type="date" required defaultValue={event?.start_date || today} /></Field>
            <div id="simEvDurationGroup" style={{ opacity: dim ? 0.4 : undefined }}>
                <Field id="simEvDuration" label={t('sim_field_duration')}><input id="simEvDuration" name="duration_months" className="inline-input" type="number" min={1} max={36} value={duration} onChange={e => setDuration(e.target.value)} /></Field>
            </div>
        </div>
        <Field id="simEvAccount" label={t('sim_field_account')}><select id="simEvAccount" name="account_id" className="inline-input" defaultValue={event?.account_id ?? ''}>
            <option value="">{t('sim_event_account_projected')}</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select></Field>
        <Field id="simEvNotes" label={t('sim_field_description')}><input id="simEvNotes" name="notes" className="inline-input" defaultValue={event?.notes ?? ''} placeholder={t('sim_ph_event_notes')} /></Field>
    </>;
}

function ScenarioFields({ scenario, t }: Extract<SimulatorDialogProps, { kind: 'scenario' }>) {
    return <>
        <Field id="simScName" label={t('sim_field_name') + ' *'}><input id="simScName" name="name" className="inline-input" required defaultValue={scenario?.name} placeholder={t('sim_ph_scenario_name')} /></Field>
        <Field id="simScDesc" label={t('sim_field_description')}><textarea id="simScDesc" name="description" className="inline-input" rows={2} defaultValue={scenario?.description || ''} placeholder={t('sim_ph_scenario_desc')} /></Field>
        <Field id="simScColor" label={t('sim_field_color')}><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input id="simScColor" name="color" type="color" defaultValue={scenario?.color || '#8b5cf6'} />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('sim_color_hint')}</span>
        </div></Field>
    </>;
}

function Presets({ presets, org, lang, apply, t }: Extract<SimulatorDialogProps, { kind: 'presets' }>) {
    return <div className="sim-dialog-body">{presets.filter(p => !org || !p.personal_only).map(p => {
        const name = (lang === 'en' ? p.name_en : p.name_fr) || t(p.i18n_key) || p.name;
        const desc = (lang === 'en' ? p.desc_en : p.desc_fr) || t(p.i18n_key + '_desc') || p.description;
        return <div key={p.id} className="preset-card" onClick={() => apply(p.id)}>
            <div><div className="sim-preset-name"><span style={{ background: p.color }} />{name}</div>
                <div className="sim-preset-desc">{desc}</div></div>
            <button className="btn btn-primary btn-xs">{t('sim_btn_use_preset')} →</button>
        </div>;
    })}</div>;
}

const settings = { event: ['simEventModal', '➕', 520], scenario: ['simScenarioModal', '🔮', 500], presets: ['simPresetsModal', '✨', 600] } as const;

export function simulatorDialogId(kind: Dialog['kind']) {
    return settings[kind][0];
}

function submit(form: HTMLFormElement, props: Exclude<SimulatorDialogProps, { kind: 'presets' }>) {
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? '').trim();
    if (props.kind === 'scenario') {
        const name = value('name');
        if (name) return props.save({ name, description: value('description'), color: value('color') });
        return;
    }
    const label = value('label');
    const start_date = value('start_date');
    if (label && start_date) return props.save({
        label, start_date, event_type: value('event_type'), amount: Number(value('amount')) || 0,
        duration_months: Number.parseInt(value('duration_months'), 10) || 1,
        account_id: value('account_id') ? Number(value('account_id')) : null, notes: value('notes'), is_active: true,
    });
}

export function SimulatorDialog(props: SimulatorDialogProps) {
    const {t, kind} = props;
    const [pending, setPending] = useState(false);
    const close = () => { if (!pending) props.close(); };
    async function write(action: () => void | Promise<void>) {
        if (pending) return;
        setPending(true);
        try { await action(); }
        finally { setPending(false); }
    }
    const editing = props.kind === 'event' && props.event || props.kind === 'scenario' && props.scenario;
    const [id, icon, width] = settings[kind];
    const title = 'sim_modal_' + kind + (editing ? '_edit_title' : '_title');
    const footer = <div className="modal-footer-pinned">
        <button type="button" className="btn btn-secondary" onClick={close}>{t(kind === 'presets' ? 'btn_close' : 'btn_cancel')}</button>
        {kind !== 'presets' && <button type="submit" disabled={pending} className="btn btn-primary">{t('btn_save')}</button>}
    </div>;
    return <div className="modal-overlay" id={id} style={{ display: 'flex' }} role="dialog" aria-busy={pending} aria-modal="true" aria-labelledby={id + 'Title'}>
        <div className="modal sim-dialog" style={{ width: 'min(' + width + 'px, calc(100vw - 24px))' }}>
            <div className="modal-header">
                <div className="sim-dialog-heading"><div className="modal-header-icon-badge"><EmojiIcon emoji={icon}/></div>
                    <div className="modal-header-info"><h3 id={id + 'Title'} className="modal-header-title">{t(title)}</h3>
                        <div className="modal-header-desc">{t('sim_modal_' + kind + '_desc')}</div></div></div>
                <button type="button" className="modal-close-btn" disabled={pending} onClick={close} title={t('btn_close')} aria-label={t('btn_close')}>✕</button>
            </div>
            {props.kind === 'presets' ? <><Presets {...props} apply={id => write(() => props.apply(id))} />{footer}</> : <form onSubmit={e => { e.preventDefault(); const form = e.currentTarget; void write(() => submit(form, props)); }}>
                <div className="sim-dialog-body">{props.kind === 'scenario' ? <ScenarioFields {...props} /> : <EventFields {...props} />}</div>{footer}
            </form>}
        </div>
    </div>;
}
