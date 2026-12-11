import {IconText} from '../layout/IconText';
import {SeriesDialogFrame} from './SeriesDialogFrame';
import {useRef, useState} from 'react';
import {mountSeriesDialog} from './recurrenceEffects';

interface Props {
    description: string;
    today: string;
    monthEnd: string;
    t(key: string): string;
    close(): void;
    save(date: string): Promise<boolean>;
}

export function CloseSeries({description, today, monthEnd, t, close, save}: Props) {
    const [choice, setChoice] = useState('today');
    const [custom, setCustom] = useState(today);
    const [saving, setSaving] = useState(false);
    const pending=useRef(false);
    const cancel=()=>{if(!pending.current) close();};
    const choices = [
        ['today', t('rec_close_option_today').replace('{date}', today)],
        ['end_month', t('rec_close_option_end_month').replace('{date}', monthEnd)],
        ['custom', t('rec_close_option_custom')],
    ];
    return <SeriesDialogFrame id="closeSubscriptionModal" danger title={t('rec_close_title')} description={description} closeLabel={t('btn_close')} close={cancel}>
            <div style={{fontSize:13,color:'var(--text-main)',lineHeight:1.5,background:'color-mix(in srgb, var(--warning) 8%, transparent)',borderLeft:'4px solid var(--warning)',padding:12,borderRadius:6}}>{t('rec_close_explanation')}</div>
            <form id="closeSubscriptionForm" style={{display:'flex',flexDirection:'column',gap:15}} onSubmit={async event => {
                event.preventDefault();
                if (pending.current) return;
                pending.current=true;
                setSaving(true);
                try {
                    if (await save(choice === 'end_month' ? monthEnd : choice === 'custom' ? custom || today : today)) close();
                } finally {
                    pending.current=false;
                    setSaving(false);
                }
            }}>
                <div style={{display:'flex',flexDirection:'column',gap:8}}>
                    <div style={{fontSize:13,fontWeight:600,color:'var(--text-muted)'}}>{t('rec_close_date_label')}</div>
                    {choices.map(([value,label]) => <label key={value} style={{display:'flex',alignItems:'center',gap:10,cursor:'pointer',fontSize:13,padding:10,borderRadius:6,border:'1px solid var(--border-color)',background:'var(--bg-base)'}}>
                        <input type="radio" name="close_date_type" value={value} checked={choice === value} disabled={saving} onChange={() => setChoice(value)}/><span>{label}</span>
                    </label>)}
                    <div id="close_custom_date_container" style={{display:choice === 'custom' ? 'block' : 'none',marginTop:5,paddingLeft:28}}>
                        <input type="date" id="close_custom_date_input" aria-label={t('rec_close_option_custom')} value={custom} disabled={saving} onChange={e => setCustom(e.target.value)}
                            className="inline-input" style={{padding:'8px 12px',borderRadius:6,width:'100%'}}/>
                    </div>
                </div>
                <div className="modal-footer-pinned"><button type="button" className="btn btn-secondary" disabled={saving} onClick={cancel}>{t('btn_cancel')}</button>
                    <button type="submit" className="btn btn-danger" disabled={saving} style={{background:'var(--danger,#ff5630)',color:'#fff'}}><IconText text={saving ? '⏳ ...' : t('rec_close_confirm_btn')}/></button></div>
            </form>
    </SeriesDialogFrame>;
}

export function showCloseSeries(props: Omit<Props, 'close'>,signal?:AbortSignal) {
    return mountSeriesDialog(close => <CloseSeries {...props} close={close}/>,signal);
}
