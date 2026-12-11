import {EmojiIcon} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
import {AutomationSwitch, useAutomationMaster} from '../autopilot/AutomationSwitch';
import {useState, type ReactNode} from 'react';
import {AutomationDialog, DrivenBadge} from '../AutomationDialog';
import {mountSeriesDialog} from './recurrenceEffects';

const switches = {
    promote: ['auto_promote_recurrences','rec_auto_promote','🔄'],
    link: ['auto_link_deviant_recurrences','rec_auto_link_deviant','⚡'],
    hike: ['auto_propagate_recurrence_hikes','rec_auto_propagate_hikes','📈'],
    skip: ['auto_skip_unreconciled_recurrences','rec_auto_skip','⏭️'],
    closeSeries: ['auto_close_unreconciled_recurrences','rec_auto_close','🛑'],
} as const;
type Option = keyof typeof switches;
type Translate = (key:string)=>string;
interface Props {
    config:Record<string,string>; since:string; t:Translate;
    close():void; save(config:Record<string,string>):Promise<boolean>;
}
const primary = 'var(--primary-color,var(--accent))';

function OptionCard({option,checked,driven,standby,disabled=false,change,t,children}:{
    option:Option; checked:boolean; driven:boolean; standby:boolean; disabled?:boolean; change():void; t:Translate; children?:ReactNode;
}) {
    const [key,prefix,icon] = switches[option];
    const nested = option === 'closeSeries';
    return <div id={'box_'+key} style={{...(nested ? {marginTop:10,marginLeft:'clamp(6px,1.8vw,14px)',borderLeft:'2px dashed var(--border-color)',paddingLeft:'clamp(6px,1.5vw,10px)'} :
        {padding:option === 'skip' || option === 'hike' ? '11px 12px' : 12,borderRadius:8,border:driven ? '1.5px solid color-mix(in srgb, var(--success) 45%, transparent)' : '1px solid var(--border-color)',
            background:driven ? 'color-mix(in srgb, var(--success) 5%, transparent)' : 'var(--bg-base)',boxShadow:driven ? '0 0 12px color-mix(in srgb, var(--success) 8%, transparent)' : 'none'}),
        transition:'all .2s ease',opacity:disabled ? .45 : 1,pointerEvents:disabled ? 'none' : 'auto'}}>
        <div style={{display:'flex',alignItems:'flex-start',gap:nested ? 10 : 12}}>
            <input type="checkbox" id={'cfg_'+key} checked={checked} disabled={disabled} onChange={change}
                style={{marginTop:3,width:nested ? 17 : 18,height:nested ? 17 : 18,flexShrink:0,accentColor:driven ? 'var(--success)' : primary,cursor:'pointer'}}/>
            <div style={{flex:1,minWidth:0}}>
                <label htmlFor={'cfg_'+key} style={{opacity:standby ? 0.6 : undefined,display:'block',margin:0,cursor:'pointer'}}>
                    <span style={{fontSize:nested ? 12.5 : 13,fontWeight:700,color:'var(--text-main)',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6}}>
                        <span style={{display:'flex',alignItems:'center',gap:6}}><EmojiIcon emoji={icon}/> <span>{t('autopilot_subtoggle_'+key)}</span></span>
                        <span style={{display:'flex',alignItems:'center',gap:6}}>{driven && <DrivenBadge t={t} size={12}/>}
                            {option==='link' && <span style={{fontSize:12,fontWeight:600,padding:'2px 7px',borderRadius:4,background:'rgba(var(--accent-rgb), .15)',color:'var(--accent)',whiteSpace:'nowrap'}}>{t('rec_auto_master_badge')}</span>}</span>
                    </span>
                    <span style={{display:'block',fontSize:12,color:'var(--text-muted)',marginTop:nested ? 2 : 3,lineHeight:nested ? 1.35 : 1.4}}>{t(prefix+'_desc')}</span>
                </label>
                {option==='promote' && children}
            </div>
        </div>
        {option!=='promote' && children}
    </div>;
}

export function SeriesAutomations({config,since,t,close,save}:Props) {
    const [values,setValues] = useState(() => Object.fromEntries(Object.entries(switches).map(([option,[key]])=>[option,config[key]==='true'])) as Record<Option,boolean>);
    const [date,setDate] = useState(since);
    const [saving,setSaving] = useState(false);
    const master = useAutomationMaster(config.auto_pilot_enabled==='true', close, t);
    const {active} = master;
    const enabled = (option:Option) => {
        if (option==='closeSeries') return values.link && values.skip;
        return (option!=='skip' && option!=='hike') || values.link;
    };
    const card = (option:Option,children?:ReactNode) => <OptionCard option={option} standby={!active} checked={values[option]} driven={active && config[switches[option][0]]==='true'}
        disabled={!enabled(option)} change={()=>setValues(previous=>({...previous,[option]:!previous[option]}))} t={t}>{children}</OptionCard>;
    return <AutomationDialog id="recurrenceAutomationsModal" panelClass="rec-automations-modal" titleId="seriesAutomationTitle"
        title={t('rec_automations_title')} description={t('rec_automations_desc')} active={active} badgeSize={12} t={t} close={close}>
        <form id="recurrenceAutomationsForm" style={{display:'flex',flexDirection:'column',flex:'1 1 auto',minHeight:0,overflow:'hidden',margin:0}} onSubmit={async event=>{
            event.preventDefault();
            if (saving) return;
            setSaving(true);
            const payload:Record<string,string> = {auto_promote_recurrences_since:date};
            for (const option of Object.keys(switches) as Option[]) payload[switches[option][0]] = String(enabled(option) && values[option]);
            try {if (await save(payload)) close();} finally {setSaving(false);}
        }}>
            <div className="automations-body" style={{flex:'1 1 auto',minHeight:0,overflowY:'auto',padding:'clamp(14px,3vw,20px) clamp(16px,3.5vw,24px)',display:'flex',flexDirection:'column',gap:14,scrollbarWidth:'thin'}}>
                <AutomationSwitch {...master}/>
                {card('promote',<div style={{marginTop:10,display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
                    <label htmlFor="cfg_auto_promote_recurrences_since" style={{fontSize:12,fontWeight:600,color:'var(--text-muted)',margin:0}}><LineIcon name="calendar-blank"/> {t('rec_auto_promote_since_label')}</label>
                    <input id="cfg_auto_promote_recurrences_since" type="date" value={date} disabled={values.promote} onChange={e=>setDate(e.target.value)} style={{padding:'4px 8px',fontSize:12,borderRadius:6,border:'1px solid var(--border-color)',background:'var(--bg-surface)',color:'var(--text-main)',transition:'all .2s ease',opacity:values.promote ? .6 : 1,cursor:values.promote ? 'not-allowed' : 'pointer'}}/>
                    <span id="cfg_auto_promote_since_hint" style={{fontSize:12,color:'var(--text-muted)',fontStyle:'italic'}}>{t(values.promote ? 'rec_auto_promote_since_locked' : 'rec_auto_promote_since_editable')}</span>
                </div>)}
                {card('link')}
                <div id="subAutomationsBranch" style={{marginLeft:'clamp(6px,2vw,16px)',borderLeft:'2px solid '+(values.link ? primary : 'var(--border-color)'),paddingLeft:'clamp(6px,1.8vw,12px)',display:'flex',flexDirection:'column',gap:12,transition:'opacity .2s ease,border-color .2s ease'}}>
                    {card('hike')}{card('skip',card('closeSeries'))}
                </div>
            </div>
            <div className="modal-footer-pinned"><button type="button" className="btn btn-secondary" onClick={close}>{t('btn_cancel')}</button>
                <button type="submit" className="btn btn-primary" style={{fontWeight:600}} disabled={saving}>{t('btn_save')}</button></div>
        </form>
    </AutomationDialog>;
}

let dismiss:(()=>void)|undefined;
export function showSeriesAutomations(props:Omit<Props,'close'>,signal?:AbortSignal) {
    dismiss?.();
    dismiss = mountSeriesDialog(close=><SeriesAutomations {...props} close={close}/>,signal);
}
