import {useState, type ReactNode} from 'react';
import {mountSeriesDialog} from './recurrenceEffects';
import type {Category} from '../categories/types';
import type {Series} from './series';
import {SeriesDialogFrame} from './SeriesDialogFrame';
import {seriesPreview} from './seriesPreview';
import {LineIcon} from '../layout/LineIcon';
import {formatCurrency} from '../common/format';

const frequencies = [
    ['Weekly','rec_weekly'], ['Monthly','rec_monthly'], ['Quarterly','rec_quarterly'], ['Semi-Annually','rec_semi-annually'],
    ['Yearly','rec_yearly'], ['Bi-Weekly','rec_biweekly'], ['Bi-Monthly','rec_bimonthly'],
];
const types = ['expense_fixed','expense_var','income','transfer'];
// Fréquences qui reviennent chaque mois ou plus souvent : on peut y sauter des mois (taxe sur 10 mois, cantine l'été)
const monthlyFamily = ['Weekly','Bi-Weekly','Bi-Monthly','Monthly'];

export interface SeriesUpdate {
    description:string; amount:number; type:string; category:string|null; frequency:string;
    day_of_month:number; month_of_year:number|null; max_occurrences:number|null;
    from_account_id:number|null; to_account_id:number|null; is_closed:boolean; excluded_months:number[];
}
interface Props {
    series:Series; accounts:{id:number;name:string}[]; categories:Category[]; initiallyClosed:boolean;
    description:string; t(key:string):string; close():void; save(update:SeriesUpdate):Promise<boolean>;
}

/** Une ligne de groupe : libellé à gauche, champ à droite (comme les Réglages). */
function Row({id,label,children}:{id:string; label:string; children:ReactNode}) {
    return <div id={id+'_container'} className="sxe-row"><label htmlFor={id} className="sxe-row-label">{label}</label><div className="sxe-row-ctl">{children}</div></div>;
}

/** Les douze mois : un mois éteint n'a pas de prévision. Le dernier mois prélevé ne peut pas être éteint. */
function PaidMonths({excluded,change,t}:{excluded:number[]; change(next:number[]):void; t(key:string):string}) {
    const lang = window.i18n?.lang || 'fr';
    return <div id="edit_excluded_months_container" className="sxe-months-wrap" role="group" aria-labelledby="edit_excluded_months_label">
        <span id="edit_excluded_months_label" className="sxe-row-label">{t('edit_paid_months_label')}</span>
        <div className="sxe-months">
            {Array.from({length:12},(_,i)=>i+1).map(m=>{
                const paid = !excluded.includes(m);
                const last = paid && excluded.length === 11;
                return <button key={m} type="button" aria-pressed={paid} disabled={last}
                    aria-label={new Date(2000,m-1,1).toLocaleDateString(lang,{month:'long'})}
                    onClick={()=>change(paid ? [...excluded,m].sort((a,b)=>a-b) : excluded.filter(x=>x!==m))}>
                    {new Date(2000,m-1,1).toLocaleDateString(lang,{month:'short'}).replace('.','')}</button>;
            })}
        </div>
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
    const value = Number(amount) || 0;
    const incoming = type === 'income';
    // Le compte qui compte : d'où part une dépense, où arrive un revenu ; un virement a les deux.
    const showFrom = type !== 'income', showTo = type === 'income' || type === 'transfer';
    const account = (side:'from'|'to', shown:boolean) => shown
        ? <Row key={side} id={'edit_'+side+'_acc'} label={t('edit_rec_'+side)}><select id={'edit_'+side+'_acc'} name={side+'_account_id'} className="inline-input" defaultValue={series[`${side}_account_id`] ?? ''}>
            <option value="">{t('edit_month_option_none')}</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></Row>
        : <input key={side} type="hidden" name={side+'_account_id'} value={series[`${side}_account_id`] ?? ''}/>;
    const frequencyLabel = t(frequencies.find(([v]) => v === frequency)?.[1] ?? 'rec_monthly');
    return <SeriesDialogFrame id="editRecurrenceModal" title={t('edit_recurrence_title')} description={series.description || description} closeLabel={t('btn_close')} close={close}>
        <form id="editRecurrenceForm" className="sxe-form" onSubmit={async event => {
            event.preventDefault();
            if (saving) return;
            const data = new FormData(event.currentTarget);
            setSaving(true);
            try {
                if (await save({
                    description:String(data.get('description') ?? '').trim(), amount:Number(amount),type,category:selectedCategory || null,frequency,
                    day_of_month:Number(day) || 1,month_of_year:annual ? Number(month) || null : null,max_occurrences:Number(maximum) || null,
                    from_account_id:Number(data.get('from_account_id')) || null,to_account_id:Number(data.get('to_account_id')) || null,is_closed:closed,
                    excluded_months:skipped,
                })) close();
            } finally {setSaving(false);}
        }}>
            <div className="sxe-hero">
                <div className={'sxe-hero-amount privacy-blur' + (incoming ? ' is-in' : '')}>{(incoming ? '+' : type === 'transfer' ? '' : '−') + formatCurrency(Math.abs(value))}</div>
                <div className="sxe-chips"><span>{frequencyLabel}</span><span>{t('edit_rec_on_day').replace('{day}',day || '1')}</span>
                    {selectedCategory && <span>{selectedCategory}</span>}</div>
            </div>

            <div className="sxe-group-label">{t('edit_rec_section_operation')}</div>
            <div className="sxe-group">
                <Row id="edit_desc" label={t('edit_rec_label')}><input id="edit_desc" name="description" className="inline-input" required defaultValue={series.description}/></Row>
                <Row id="edit_amount" label={t('col_amount')}><input id="edit_amount" className="inline-input sxe-num" type="number" step=".01" required value={amount} onChange={e=>setAmount(e.target.value)}/>
                    {type !== 'transfer' && <span className="sxe-io">{t(incoming ? 'review_sheet_in' : 'review_sheet_out')}</span>}</Row>
                <Row id="edit_type" label={t('col_type')}><select id="edit_type" className="inline-input" value={type} onChange={e=>{
                    const next=e.target.value;
                    if (!categories.some(c=>!c.is_closed && c.type===next && c.name===selectedCategory)) setCategory('');
                    setType(next);
                }}>{types.map(v=><option key={v} value={v}>{t('edit_type_option_'+v)}</option>)}</select></Row>
                {account('from',showFrom)}
                {account('to',showTo)}
                <Row id="edit_category" label={t('col_category')}><select id="edit_category" className="inline-input" value={selectedCategory} onChange={e=>setCategory(e.target.value)}>
                    <option value="">{t('edit_category_option_none')}</option>{available.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select></Row>
            </div>

            <div className="sxe-group-label">{t('edit_rec_section_schedule')}</div>
            <div className="sxe-group">
                <div id="edit_freq_container" className="sxe-row"><label htmlFor="edit_freq" className="sxe-row-label">{t('edit_rec_repeats')}</label>
                    <div className="sxe-row-ctl sxe-pair">
                        <select id="edit_freq" aria-label={t('wizard_th_frequency')} className="inline-input" value={frequency} onChange={e=>{
                            setFrequency(e.target.value); if (!['Yearly','Semi-Annually'].includes(e.target.value)) setMonth('');
                        }}>{frequencies.map(([v,key])=><option key={v} value={v}>{t(key)}</option>)}</select>
                        <input id="edit_day" aria-label={t('wizard_th_day')} className="inline-input sxe-num" type="number" min="1" max="31" required value={day} onChange={e=>setDay(e.target.value)}/>
                    </div></div>
                {annual && <Row id="edit_month" label={t('col_month_of_year')}><select id="edit_month" className="inline-input" value={month} onChange={e=>setMonth(e.target.value)}>
                    <option value="">{t('edit_month_option_none')}</option>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{new Date(2000,i,1).toLocaleDateString(window.i18n?.lang || 'fr',{month:'long'})}</option>)}</select></Row>}
                <Row id="edit_max_occurrences" label={t('edit_rec_limit')}><input id="edit_max_occurrences" className="inline-input sxe-num" type="number" min="1" placeholder={t('recurrence_unlimited')} value={maximum} onChange={e=>setMaximum(e.target.value)}/></Row>
                {skipsMonths && <PaidMonths excluded={excluded} change={setExcluded} t={t}/>}
                {!closed && <div id="edit_preview_dates_container" className="sxe-row sxe-row-top">
                    <span id="edit_preview_dates_title" className="sxe-row-label">{t('edit_rec_next')}</span>
                    <div id="edit_preview_dates_list" className="sxe-next">
                        {dates.map(date=><div key={date.getTime()}>{date.toLocaleDateString(window.i18n?.lang || 'fr',{day:'numeric',month:'short'})}</div>)}</div>
                </div>}
                <label className="sxe-row sxe-switch-row">
                    <span className="sxe-switch-text"><span>{t('edit_rec_closed_label')}</span><small>{t('edit_rec_closed_hint')}</small></span>
                    <input id="edit_is_closed" type="checkbox" role="switch" className="sxe-switch" checked={closed} onChange={e=>setClosed(e.target.checked)}/>
                </label>
            </div>
            <p className="sxe-note"><LineIcon name="info"/><span>{t('edit_rec_note')}</span></p>

            <div className="modal-footer-pinned"><button type="button" className="btn btn-secondary" onClick={close}>{t('btn_cancel')}</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? '…' : t('btn_save')}</button></div>
        </form>
    </SeriesDialogFrame>;
}

export function showEditSeries(props:Omit<Props,'close'>,signal?:AbortSignal) {
    return mountSeriesDialog(close=><EditSeries {...props} close={close}/>,signal);
}
