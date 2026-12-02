import {useEffect, useState} from 'react';
import {mountDialog} from '../mountDialog';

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
    useEffect(() => {
        const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
        document.addEventListener('keydown', key);
        return () => document.removeEventListener('keydown', key);
    }, [close]);
    const choices = [
        ['today', t('rec_close_option_today').replace('{date}', today)],
        ['end_month', t('rec_close_option_end_month').replace('{date}', monthEnd)],
        ['custom', t('rec_close_option_custom')],
    ];
    return <div id="closeSubscriptionModal" className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="closeSeriesTitle"
        onClick={event => { if (event.target === event.currentTarget) close(); }}
        style={{position:'fixed',inset:0,zIndex:10000,background:'rgba(15,23,42,.85)',backdropFilter:'blur(6px)',display:'flex',alignItems:'center',justifyContent:'center',
            overflowY:'auto',padding:'clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px)',boxSizing:'border-box'}}>
        <div className="modal" style={{width:'100%',maxWidth:520,minWidth:0,maxHeight:'calc(100dvh - 32px)',overflowY:'auto',boxSizing:'border-box',background:'var(--bg-surface)',
            color:'var(--text-main)',border:'1px solid var(--border-color)',borderRadius:14,boxShadow:'0 20px 50px rgba(0,0,0,.3)',padding:'clamp(16px, 3.5vw, 24px)',
            display:'flex',flexDirection:'column',gap:18,animation:'modalFadeIn .3s ease'}}>
            <div className="modal-header" style={{background:'linear-gradient(135deg,rgba(239,68,68,.12) 0%,rgba(239,68,68,.02) 100%),var(--bg-surface)'}}>
                <div style={{display:'flex',alignItems:'center',gap:12,flex:1,minWidth:0}}>
                    <div className="modal-header-icon-badge badge-danger">🛑</div>
                    <div className="modal-header-info"><h3 id="closeSeriesTitle" className="modal-header-title">{t('rec_close_title')}</h3>
                        <div className="modal-header-desc">{description}</div></div>
                </div>
                <button type="button" className="modal-close-btn" aria-label={t('btn_close')} title={t('btn_close')} onClick={close}>✕</button>
            </div>
            <div style={{fontSize:13,color:'var(--text-main)',lineHeight:1.5,background:'rgba(245,158,11,.08)',borderLeft:'4px solid #f59e0b',padding:12,borderRadius:6}}>{t('rec_close_explanation')}</div>
            <form id="closeSubscriptionForm" style={{display:'flex',flexDirection:'column',gap:15}} onSubmit={async event => {
                event.preventDefault();
                if (saving) return;
                setSaving(true);
                try {
                    if (await save(choice === 'end_month' ? monthEnd : choice === 'custom' ? custom || today : today)) close();
                } finally { setSaving(false); }
            }}>
                <div style={{display:'flex',flexDirection:'column',gap:8}}>
                    <div style={{fontSize:13,fontWeight:600,color:'var(--text-muted)'}}>{t('rec_close_date_label')}</div>
                    {choices.map(([value,label]) => <label key={value} style={{display:'flex',alignItems:'center',gap:10,cursor:'pointer',fontSize:13,padding:10,borderRadius:6,border:'1px solid var(--border-color)',background:'var(--bg-base)'}}>
                        <input type="radio" name="close_date_type" value={value} checked={choice === value} onChange={() => setChoice(value)}/><span>{label}</span>
                    </label>)}
                    <div id="close_custom_date_container" style={{display:choice === 'custom' ? 'block' : 'none',marginTop:5,paddingLeft:28}}>
                        <input type="date" id="close_custom_date_input" aria-label={t('rec_close_option_custom')} value={custom} onChange={e => setCustom(e.target.value)}
                            className="inline-input" style={{padding:'8px 12px',borderRadius:6,border:'1px solid var(--border-color)',background:'var(--bg-base)',color:'inherit',width:'100%'}}/>
                    </div>
                </div>
                <div className="modal-footer-pinned"><button type="button" className="btn btn-secondary" onClick={close}>{t('btn_cancel')}</button>
                    <button type="submit" className="btn btn-danger" disabled={saving} style={{background:'var(--danger,#ff5630)',color:'#fff'}}>{saving ? '⏳ ...' : t('rec_close_confirm_btn')}</button></div>
            </form>
        </div>
    </div>;
}

export function showCloseSeries(props: Omit<Props, 'close'>) {
    return mountDialog(close => <CloseSeries {...props} close={close}/>);
}
