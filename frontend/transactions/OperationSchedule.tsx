import { frequencies, nextSecondDay, occurrenceLimit, type Frequency, type Schedule } from './recurrenceFields';

export interface ScheduleProps {
    value: Schedule;
    bimonthly: boolean;
    t(key: string): string;
    change(patch: Partial<Schedule>): void;
    separateDays?: boolean;
}

const inputStyle = { borderRadius:6, fontSize:12, border:'1px solid var(--border-color)', background:'var(--bg-input)' };
const dayInputStyle = { width:'100%', borderRadius:8, padding:8, border:'1px solid var(--border-color)', backgroundColor:'var(--bg-surface)' };

export function OperationScheduleDays({value, change, t}: Pick<ScheduleProps,'value'|'change'|'t'>) {
    return value.enabled && value.frequency === 'Bi-Monthly' && <div className="op-form-grid-2" style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:15}}>
        {(['firstDay', 'secondDay'] as const).map((field, i) => {
            const id = 'op_rec_day_' + (i + 1);
            return <div key={field}>
                <label htmlFor={id} className="input-label" style={{display:'block', fontSize:12, fontWeight:600, marginBottom:6}}>{t('label_day_' + (i + 1))}</label>
                <input id={id} type="number" className="inline-input" min={1} max={31} style={dayInputStyle} value={value[field]}
                    onChange={e => change(field === 'firstDay' ? {firstDay:e.target.value, secondDay:nextSecondDay(e.target.value, value.secondDay)} : {secondDay:e.target.value})}/>
            </div>;
        })}
    </div>;
}

export function OperationSchedule({value, bimonthly, t, change, separateDays}: ScheduleProps) {
    const limited = occurrenceLimit(value.limit) !== null;
    const badge = limited ? 'rec_limit_limited' : 'rec_limit_unlimited';
    const rgb = limited ? '245,158,11' : '16,185,129';
    const options = Object.keys(frequencies) as Frequency[];
    return <>
        <label style={{display:'flex', alignItems:'center', gap:10, fontSize:13, fontWeight:600, cursor:'pointer', margin:0, color:'var(--text-main)'}}>
            <span style={{position:'relative', width:36, height:20}}>
                <input type="checkbox" id="op_is_recurrent" checked={value.enabled} disabled={value.locked}
                    style={{opacity:0, width:0, height:0, position:'absolute'}} onChange={e => change({enabled:e.target.checked})}/>
                <span className="slider" style={{position:'absolute', cursor:'pointer', inset:0, backgroundColor:'var(--border-color)', transition:'.4s', borderRadius:34}}/>
                <span className="slider-knob" style={{position:'absolute', height:14, width:14, left:3, bottom:3, backgroundColor:'white', transition:'.4s', borderRadius:'50%'}}/>
            </span>
            <span data-i18n="label_recurring_op">{t('label_recurring_op')}</span>
        </label>
        <div id="op_rec_options" style={{display:value.enabled ? 'flex' : 'none', alignItems:'center', gap:8}}>
            <span id="op_rec_limit_badge" data-i18n={badge} style={{fontSize:12, padding:'4px 8px', borderRadius:6, fontWeight:'bold', backgroundColor:'rgba('+rgb+',0.15)',
                color:limited ? 'var(--warning)' : 'var(--success)', minWidth:60, textAlign:'center', border:'1px solid rgba('+rgb+',0.25)', whiteSpace:'nowrap'}}>{t(badge)}</span>
            <input type="number" id="op_rec_limit" className="inline-input" min={1} placeholder={t('ph_rec_limit')} title={t('tooltip_rec_limit')} style={{...inputStyle, width:100}}
                value={value.limit} onChange={e => change({limit:e.target.value})}/>
            <select id="op_rec_freq" className="inline-input" aria-label={t('label_recurring_op')} style={{...inputStyle, width:130}} value={value.frequency}
                onChange={e => change({frequency:e.target.value as Frequency})}>
                {bimonthly && <option value="Bi-Monthly">{t(frequencies['Bi-Monthly'])}</option>}
                {options.filter(f => f !== 'Bi-Monthly').map(f => <option key={f} value={f}>{t(frequencies[f])}</option>)}
            </select>
        </div>
        {!separateDays && <OperationScheduleDays value={value} t={t} change={change}/>}
    </>;
}
