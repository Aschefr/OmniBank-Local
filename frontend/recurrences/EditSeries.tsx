import {useState, type ReactNode} from 'react';
import {mountSeriesDialog} from './recurrenceEffects';
import type {Category} from '../categories/types';
import type {Series} from './series';
import {SeriesDialogFrame} from './SeriesDialogFrame';
import {seriesPreview} from './seriesPreview';

const frequencies = [
    ['Weekly','rec_weekly'], ['Monthly','rec_monthly'], ['Quarterly','rec_quarterly'], ['Semi-Annually','rec_semi-annually'],
    ['Yearly','rec_yearly'], ['Bi-Weekly','rec_biweekly'], ['Bi-Monthly','rec_bimonthly'],
];
const types = ['expense_fixed','expense_var','income','transfer'];
// Fréquences qui reviennent chaque mois ou plus souvent : on peut y sauter des mois (taxe sur 10 mois, cantine l'été)
const monthlyFamily = ['Weekly','Bi-Weekly','Bi-Monthly','Monthly'];
const grid = {display:'grid',gridTemplateColumns:'1fr 1fr',gap:15};
const inputStyle = {padding:'8px 12px',borderRadius:6,border:'1px solid var(--border-color)',background:'var(--bg-base)',color:'inherit'};
const selectStyle = {...inputStyle,cursor:'pointer'};

export interface SeriesUpdate {
    description:string; amount:number; type:string; category:string|null; frequency:string;
    day_of_month:number; month_of_year:number|null; max_occurrences:number|null;
    from_account_id:number|null; to_account_id:number|null; is_closed:boolean; excluded_months:number[];
}
interface Props {
    series:Series; accounts:{id:number;name:string}[]; categories:Category[]; initiallyClosed:boolean;
    description:string; t(key:string):string; close():void; save(update:SeriesUpdate):Promise<boolean>;
}

function Field({id,label,children,hint,warning,disabled}:{
    id:string; label:string; children:ReactNode; hint?:string; warning?:boolean; disabled?:boolean;
}) {
    return <div id={id+'_container'} style={{display:'flex',flexDirection:'column',gap:5,opacity:disabled ? .5 : undefined}}>
        <label htmlFor={id} style={{fontSize:13,fontWeight:600,color:'var(--text-muted)'}}>{label}</label>{children}
        {hint && <span style={warning ? {fontSize:12,color:'#ff5630',fontWeight:500} : {fontSize:12,color:'var(--text-muted)',fontStyle:'italic'}}>{hint}</span>}
    </div>;
}

/** Les douze mois : un mois éteint n'a pas de prévision. Le dernier mois prélevé ne peut pas être éteint. */
function PaidMonths({excluded,change,t}:{excluded:number[]; change(next:number[]):void; t(key:string):string}) {
    const lang = window.i18n?.lang || 'fr';
    return <div id="edit_excluded_months_container" role="group" aria-labelledby="edit_excluded_months_label" style={{display:'flex',flexDirection:'column',gap:5}}>
        <span id="edit_excluded_months_label" style={{fontSize:13,fontWeight:600,color:'var(--text-muted)'}}>{t('edit_paid_months_label')}</span>
        <div style={{display:'grid',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gap:6}}>
            {Array.from({length:12},(_,i)=>i+1).map(m=>{
                const paid = !excluded.includes(m);
                const last = paid && excluded.length === 11;
                return <button key={m} type="button" aria-pressed={paid} disabled={last}
                    aria-label={new Date(2000,m-1,1).toLocaleDateString(lang,{month:'long'})}
                    onClick={()=>change(paid ? [...excluded,m].sort((a,b)=>a-b) : excluded.filter(x=>x!==m))}
                    style={{padding:'6px 0',minHeight:32,borderRadius:6,fontSize:12.5,fontWeight:600,cursor:last ? 'not-allowed' : 'pointer',
                        border:paid ? '1px solid rgba(var(--accent-rgb), .35)' : '1px dashed var(--border-color)',
                        background:paid ? 'rgba(var(--accent-rgb), .1)' : 'transparent',color:paid ? 'var(--accent,var(--accent))' : 'var(--text-muted)',
                        textDecoration:paid ? 'none' : 'line-through'}}>
                    {new Date(2000,m-1,1).toLocaleDateString(lang,{month:'short'}).replace('.','')}</button>;
            })}
        </div>
        <span style={{fontSize:12,color:'var(--text-muted)',fontStyle:'italic'}}>{t('edit_paid_months_hint')}</span>
    </div>;
}

export function EditSeries({series, accounts, categories, initiallyClosed, description, t, close, save}:Props) {
    const [type,setType] = useState(types.includes(series.type ?? '') ? series.type! : types[0]);
    const [category,setCategory] = useState(series.category ?? '');
    const [frequency,setFrequency] = useState(frequencies.find(([value]) => value === series.frequency)?.[0] ?? frequencies[0][0]);
    const [day,setDay] = useState(String(series.day_of_month || 1));
    const [amount,setAmount] = useState(String(series.amount || 0));
    const [month,setMonth] = useState(String(series.month_of_year ?? ''));
    const [maximum,setMaximum] = useState(String(series.max_occurrences || ''));
    const [closed,setClosed] = useState(initiallyClosed);
    const [excluded,setExcluded] = useState<number[]>(series.excluded_months ?? []);
    const [saving,setSaving] = useState(false);
    const available = categories.filter(c => !c.is_closed && c.type === type);
    const selectedCategory = available.some(c => c.name === category) ? category : '';
    const annual = frequency === 'Yearly' || frequency === 'Semi-Annually';
    const limit = Number(maximum)>0 ? Math.min(parseInt(maximum) || 6,6) : 6;
    const skipsMonths = monthlyFamily.includes(frequency);
    const skipped = skipsMonths ? excluded : [];
    const dates = seriesPreview(frequency,parseInt(day) || 1,Number(month) || null,limit + 24)
        .filter(d => !skipped.includes(d.getMonth()+1)).slice(0,limit);
    const [prefix,suffix] = t('edit_preview_title').replace('6',String(limit)).split('{amount}');
    return <SeriesDialogFrame id="editRecurrenceModal" title={t('edit_recurrence_title')} description={description} closeLabel={t('btn_close')} close={close}>
        <form id="editRecurrenceForm" style={{display:'flex',flexDirection:'column',gap:15}} onSubmit={async event => {
            event.preventDefault();
            if (saving) return;
            const data = new FormData(event.currentTarget);
            setSaving(true);
            try {
                if (await save({
                    description:String(data.get('description') ?? '').trim(), amount:Number(amount),type,category:selectedCategory || null,frequency,
                    day_of_month:Number(day) || 1,month_of_year:Number(month) || null,max_occurrences:Number(maximum) || null,
                    from_account_id:Number(data.get('from_account_id')) || null,to_account_id:Number(data.get('to_account_id')) || null,is_closed:closed,
                    excluded_months:skipped,
                })) close();
            } finally {setSaving(false);}
        }}>
            <div className="op-form-grid-2" style={grid}>
                <Field id="edit_desc" label={t('col_description')}><input id="edit_desc" name="description" className="inline-input" style={inputStyle} required defaultValue={series.description}/></Field>
                <Field id="edit_amount" label={t('col_amount')} hint={t('edit_amount_hint')}><input id="edit_amount" className="inline-input" style={inputStyle} type="number" step=".01" required value={amount} onChange={e=>setAmount(e.target.value)}/></Field>
            </div>
            <div className="op-form-grid-2" style={grid}>
                <Field id="edit_type" label={t('col_type')}><select id="edit_type" className="inline-input" style={selectStyle} value={type} onChange={e=>{
                    const next=e.target.value;
                    if (!categories.some(c=>!c.is_closed && c.type===next && c.name===selectedCategory)) setCategory('');
                    setType(next);
                }}>{types.map(value=><option key={value} value={value}>{t('edit_type_option_'+value)}</option>)}</select></Field>
                <Field id="edit_category" label={t('col_category')}><select id="edit_category" className="inline-input" style={selectStyle} value={selectedCategory} onChange={e=>setCategory(e.target.value)}>
                    <option value="">{t('edit_category_option_none')}</option>{available.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select></Field>
            </div>
            <div className="op-form-grid-2" style={grid}>
                <Field id="edit_freq" label={t('wizard_th_frequency')} hint={t('edit_freq_hint')} warning><select id="edit_freq" className="inline-input" style={selectStyle} value={frequency} onChange={e=>{
                    setFrequency(e.target.value); if (!['Yearly','Semi-Annually'].includes(e.target.value)) setMonth('');
                }}>{frequencies.map(([value,key])=><option key={value} value={value}>{t(key)}</option>)}</select></Field>
                <Field id="edit_day" label={t('wizard_th_day')} hint={t('edit_day_hint')} warning><input id="edit_day" className="inline-input" style={inputStyle} type="number" min="1" max="31" required value={day} onChange={e=>setDay(e.target.value)}/></Field>
            </div>
            {skipsMonths && <PaidMonths excluded={excluded} change={setExcluded} t={t}/>}
            <div className="op-form-grid-2" style={grid}>
                <Field id="edit_month" label={t('col_month_of_year')} disabled={!annual}><select id="edit_month" className="inline-input" style={selectStyle} disabled={!annual} value={month} onChange={e=>setMonth(e.target.value)}>
                    <option value="">{t('edit_month_option_none')}</option>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{new Date(2000,i,1).toLocaleDateString('fr-FR',{month:'long'})}</option>)}</select></Field>
                <Field id="edit_max_occurrences" label={t('col_max_occurrences')}><input id="edit_max_occurrences" className="inline-input" style={inputStyle} type="number" min="1" placeholder={t('recurrence_unlimited')} value={maximum} onChange={e=>setMaximum(e.target.value)}/></Field>
            </div>
            <div className="op-form-grid-2" style={grid}>
                {(['from','to'] as const).map(side=><Field key={side} id={'edit_'+side+'_acc'} label={t('label_'+side)}><select id={'edit_'+side+'_acc'} name={side+'_account_id'} className="inline-input" style={selectStyle} defaultValue={series[`${side}_account_id`] ?? ''}>
                    <option value="">-- Aucun --</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>)}
            </div>
            <label style={{display:'flex',alignItems:'center',justifyContent:'space-between',borderTop:'1px solid var(--border-color)',paddingTop:15,marginTop:5,cursor:'pointer',userSelect:'none',gap:12}}>
                <div style={{display:'flex',flexDirection:'column',gap:3,flex:1,minWidth:0}}><span style={{fontSize:14,fontWeight:600,color:'var(--text-main)'}}>{t('edit_close_recurrence_label')}</span>
                    <span style={{fontSize:12,color:'var(--text-muted)',lineHeight:1.3}}>{t('edit_close_recurrence_hint')}</span></div>
                <input id="edit_is_closed" type="checkbox" checked={closed} onChange={e=>setClosed(e.target.checked)} style={{width:22,height:22,flexShrink:0,cursor:'pointer'}}/>
            </label>
            <div id="edit_preview_dates_container" style={{display:closed ? 'none' : 'flex',flexDirection:'column',gap:8,marginTop:5,padding:12,background:'rgba(var(--accent-rgb), .05)',borderRadius:8,border:'1px solid var(--border-color)'}}>
                <span id="edit_preview_dates_title" style={{fontSize:13,fontWeight:600,color:'var(--text-muted)'}}>{prefix}<span style={{color:'var(--accent,var(--accent))',fontWeight:700}}>{Number(amount).toFixed(2).replace('.',',')} €</span>{suffix}</span>
                <div id="edit_preview_dates_list" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(85px,1fr))',gap:8,fontSize:12.5,fontWeight:500,textAlign:'center'}}>
                    {dates.map(date=><div key={date.getTime()} style={{padding:6,background:'rgba(var(--accent-rgb), .08)',color:'var(--accent,var(--accent))',borderRadius:6,border:'1px solid rgba(var(--accent-rgb), .15)',fontWeight:600}}>
                        {date.toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'})}</div>)}</div>
            </div>
            <div className="modal-footer-pinned"><button type="button" className="btn btn-secondary" onClick={close}>{t('btn_cancel')}</button>
                <button type="submit" className="btn btn-primary" disabled={saving} style={{background:'var(--primary-color,var(--accent))',color:'#fff'}}>{saving ? '⏳ ...' : t('btn_save')}</button></div>
        </form>
    </SeriesDialogFrame>;
}

export function showEditSeries(props:Omit<Props,'close'>,signal?:AbortSignal) {
    return mountSeriesDialog(close=><EditSeries {...props} close={close}/>,signal);
}
