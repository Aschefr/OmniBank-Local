import {EmojiIcon, IconText} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
import type {CSSProperties} from 'react';
import {CommittedInput} from '../CommittedInput';
import {occurrenceFlags,type Occurrence} from './series';
import {usePhoneLayout} from '../layout/usePhoneLayout';
import {OccurrencesPhone} from './OccurrencesPhone';
type T=(key:string)=>string;
type AutoSkip={detailedTip:string;shortBadgeText:string}|null;
export interface OccurrenceDetailsProps {
    id:number;transactions:Occurrence[];closed:boolean;modified:Set<number>;saved?:'saving'|'saved';last?:{txId:number;oldAmount:number}|null;
    auto(tx:Occurrence):AutoSkip;save():void;edit():void;toggleClosed():void;remove():void;segment(tx:number,el:HTMLElement):void;
    change(id:number,patch:Partial<Pick<Occurrence,'amount'|'date_operation'>>):void;
    propagate(id:number):void;undo():void;restore(id:number):void;t:T;
    /** Actions de la fiche téléphone (mêmes que le menu de l'échéance) */
    skip?(id:number):void;reconcile?(id:number):void;confirm?(id:number):void;openOperation?(id:number):void;
}
const badges={
    adjusted:['⚡','rec_status_auto_adjusted','rgba(var(--accent-rgb), 0.18)','var(--accent)','rgba(var(--accent-rgb), 0.3)'],
    autoSkipped:['⏭️','rec_status_auto_skipped','color-mix(in srgb, var(--warning) 18%, transparent)','var(--warning)','color-mix(in srgb, var(--warning) 30%, transparent)'],
    review:['⚠️','rec_gantt_status_needs_review','color-mix(in srgb, var(--warning) 18%, transparent)','var(--warning)','color-mix(in srgb, var(--warning) 35%, transparent)'],
    reconciled:['✅','rec_gantt_status_reconciled','rgba(54,179,126,0.15)','var(--success)'],
    skipped:['⏭️','rec_gantt_status_skipped','rgba(145,158,171,0.15)','var(--text-muted)'],
    auto:['⚙️','','rgba(139,92,246,0.15)','#8b5cf6','rgba(139,92,246,0.35)'],
    pending:['⏳','rec_gantt_status_pending','rgba(51,102,255,0.12)','var(--accent)'],
};
const inputStyle:CSSProperties={textAlign:'center',fontSize:13};
const rowButton:CSSProperties={padding:5,fontSize:12,width:'100%',whiteSpace:'normal'};
const grid:CSSProperties={display:'grid',gridTemplateColumns:'1fr 1fr 110px 140px',gap:10};
/** État d'une échéance : le même calcul sert au tableau (ordinateur) et à la liste du téléphone. */
export function occurrenceStatus(tx:Occurrence,props:Pick<OccurrenceDetailsProps,'auto'|'t'>) {
    const {skipped,reconciled,adjusted,autoSkipped}=occurrenceFlags(tx);
    const disabled=skipped || reconciled;
    const auto=!disabled && !adjusted ? props.auto(tx) : null;
    const status:keyof typeof badges=adjusted ? 'adjusted' : autoSkipped ? 'autoSkipped' : reconciled ? (tx.needs_review ? 'review' : 'reconciled') : skipped ? 'skipped' : auto ? 'auto' : 'pending';
    const confidence=Math.round(tx.confidence_score || 0);
    const label=auto ? auto.shortBadgeText : props.t(badges[status][1])+(status==='review' ? ' ('+confidence+'%)' : '');
    const tip=adjusted || autoSkipped ? tx.comment : status==='review' ? props.t('autopilot_review_reconciled_tip').replace('{conf}',String(confidence)) : auto?.detailedTip;
    return {status,label,tip,disabled,skipped,reconciled,adjusted};
}
function OccurrenceRow({tx,props}:{tx:Occurrence;props:OccurrenceDetailsProps}) {
    const {status,label,tip,disabled,skipped,reconciled,adjusted}=occurrenceStatus(tx,props);
    const modified=props.modified.has(tx.id);
    const [icon,,background,color,border]=badges[status];
    const old=props.last?.txId===tx.id ? props.last.oldAmount : undefined;
    return <div className="rec-instance-row" style={{...grid,alignItems:'center',background:skipped ? 'rgba(100,116,139,0.05)' : modified ? 'rgba(51,102,255,0.05)' : reconciled ? 'var(--bg-base)' : 'var(--bg-surface)',
        padding:8,borderRadius:8,border:'1px solid var(--border-color)',opacity:disabled ? 0.6 : undefined}}>
        <CommittedInput type="date" id={'rec_date_'+tx.id} className="inline-input" value={tx.date_operation.split('T')[0]} style={inputStyle}
            aria-label={props.t('rec_col_date')} disabled={disabled || props.saved==='saving'} readOnly={disabled} onCommit={value=>{props.change(tx.id,{date_operation:value});}}/>
        <CommittedInput type="number" id={'rec_amount_'+tx.id} className="inline-input" value={String(tx.amount)} step="0.01" style={inputStyle}
            aria-label={props.t('rec_col_amount')} disabled={disabled || props.saved==='saving'} readOnly={disabled} onCommit={value=>{props.change(tx.id,{amount:parseFloat(value) || 0});}}/>
        <div style={{textAlign:'center',display:'flex',justifyContent:'center',alignItems:'center'}}>
            <span className="badge" title={tip} role="button" tabIndex={0} onClick={e=>{e.stopPropagation();props.segment(tx.id,e.currentTarget);}}
                onKeyDown={e=>{if(e.key==='Enter' || e.key===' '){e.stopPropagation();e.preventDefault();props.segment(tx.id,e.currentTarget);}}}
                style={{background,color,border:border && '1px solid '+border,padding:'4px 8px',borderRadius:6,fontSize:12,cursor:'pointer',
                    textDecoration:skipped ? 'line-through' : undefined,whiteSpace:'nowrap'}}><EmojiIcon emoji={icon}/> {label}</span></div>
        <div>{old!==undefined ? <button className="btn btn-danger" style={rowButton} onClick={props.undo}>Annuler (Retour à {new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(old)})</button> :
            modified && !reconciled ? <button className="btn btn-primary" style={rowButton} onClick={()=>props.propagate(tx.id)} data-i18n="btn_propagate_down">{props.t('btn_propagate_down')}</button> :
            adjusted && <button className="btn btn-secondary" style={{...rowButton,color:'var(--accent)',fontWeight:600}} onClick={()=>props.restore(tx.id)}><LineIcon name="arrow-counter-clockwise"/> {props.t('rec_action_restore_short')}</button>}</div></div>;
}
export function OccurrenceDetails(props:OccurrenceDetailsProps) {
    const {transactions,t,closed,saved}=props;
    const phone=usePhoneLayout(768);
    if(phone) return <OccurrencesPhone {...props}/>;
    if(!transactions.length) return <div style={{textAlign:'center',padding:20,color:'var(--text-muted)'}}>{t('msg_no_operations_this_year')}</div>;
    const dirty=transactions.some(tx=>props.modified.has(tx.id));
    return <><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:15}}>
        <h4 style={{margin:0,color:'var(--text-muted)',fontSize:14,fontWeight:'bold'}}>{t('rec_year_details_title')}</h4>
        <div style={{display:'flex',alignItems:'center',gap:10}}><button id={'save_btn_'+props.id} className="btn btn-primary" onClick={props.save} disabled={saved==='saving'}
            style={{display:dirty || saved ? 'inline-block' : 'none',padding:'6px 15px',fontSize:13,fontWeight:'bold',background:saved==='saved' ? 'var(--success, #2ecc71)' : undefined}}>
            <IconText text={saved==='saving' ? '⏳ ...' : saved==='saved' ? '✅ '+t('btn_saved') : t('btn_save_changes')}/></button>
            <div className="rec-detail-actions"><button className="btn btn-secondary" title={t('tooltip_edit')} onClick={props.edit}><LineIcon name="pencil-simple"/></button>
                <button className={'btn btn-secondary '+(closed ? 'reopen' : 'close-series')} title={t(closed ? 'tooltip_reopen' : 'tooltip_close')} onClick={props.toggleClosed}>{closed ? <LineIcon name="lock-simple-open"/> : <LineIcon name="x-circle"/>}</button>
                <button className="btn btn-secondary btn-delete" title={t('tooltip_delete')} onClick={props.remove}><LineIcon name="trash"/></button></div></div></div>
        <div className="rec-instance-header" style={{...grid,marginBottom:10,padding:'0 10px',fontWeight:'bold',color:'var(--text-muted)',textAlign:'center',fontSize:13}}>
            {['rec_col_date','rec_col_amount','rec_col_status'].map(key=><div key={key} data-i18n={key}>{t(key)}</div>)}<div/></div>
        <div className="rec-instances-list" style={{display:'flex',flexDirection:'column',gap:8,maxHeight:380,overflowY:'auto',paddingRight:4}}>
            {transactions.map(tx=><OccurrenceRow key={tx.id} tx={tx} props={props}/>)}</div></>;
}
