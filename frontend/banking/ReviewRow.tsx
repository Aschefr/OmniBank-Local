import {useLayoutEffect,useReducer,useRef} from 'react';
import {renderContainer} from '../containerRoot';
import {CategoryTrigger} from '../categories/CategoryTrigger';
import {categoryPicker} from '../categories/categoryPicker';
import {reviewStatus,SmartBadge,type ReviewLabels} from './ReviewBadges';
import type {ReviewOperation,bankReview} from './review';

type Actions=Pick<typeof bankReview,'onSmartBadgeClick'|'updateTxDate'|'onSyncDescInput'|'updateTxAmount'|'updateTxCat'|
    'toggleTxCheck'|'unlinkReviewRow'|'openLinkFromReview'|'restoreReviewRow'|'removeTxRow'|'viewTransactionInApp'|'classifyRowWithAI'>;
interface Props {
    tx:ReviewOperation; index:number; statement:boolean; aiEnabled:boolean; scores:boolean; actions:Actions; labels:ReviewLabels; money(amount:number):string;
}

function AmountInput({amount,color,commit}:{amount:number;color:string;commit(value:string):void}) {
    const input=useRef<HTMLInputElement>(null);
    // Native change commits after editing. Persisting partial numbers can lose the original debit sign.
    useLayoutEffect(()=>{
        const el=input.current!;
        const change=()=>commit(el.value);
        el.addEventListener('change',change);
        return ()=>el.removeEventListener('change',change);
    },[commit]);
    useLayoutEffect(()=>{input.current!.value=amount.toFixed(2);},[amount]);
    return <input ref={input} type="number" step="0.01" className="input-styled review-amount-input"
        defaultValue={amount.toFixed(2)} style={{width:80,textAlign:'right',padding:4,fontWeight:700,color}}/>;
}

function Score({value,labels}:{value:number;labels:ReviewLabels}) {
    const [color,bg,icon]=value<50 ? ['#ef4444','rgba(239,68,68,0.15)','🔴'] : value<65 ? ['#d97706','rgba(245,158,11,0.15)','🟡'] : ['#10b981','rgba(16,185,129,0.15)','🟢'];
    return <div className="review-score-wrap"><span className="badge" style={{background:bg,color,border:'1px solid '+color+'40',fontSize:12,fontWeight:700,display:'inline-flex',alignItems:'center',gap:2,marginLeft:4,padding:'2px 5px',borderRadius:4}}
        title={labels.tp('bank_sync_score_tooltip',{score:value})}><span>{icon}</span> <span>{value}</span></span></div>;
}

function RowActions({tx,statement,actions,labels}:Props) {
    const t=(key:string)=>labels.t(key);
    const id=tx.csv_id;
    if(statement) {
        const inspect=tx.audit_matched_id || tx.audit_created_id || tx.matched_db_id;
        return inspect ? <button className="btn-action-icon" style={{color:'var(--accent)',padding:'3px 6px',fontSize:13}} title={t('bank_sync_view_tx_tooltip')} onClick={()=>actions.viewTransactionInApp(inspect)}><span>👁️</span></button> : null;
    }
    const dismissed=tx.is_dismissed || tx.is_auto_dismissed;
    return <>
        {!tx.already_reconciled && (tx.is_reconciled ?
            <button className="btn-action-icon" style={{color:'#f59e0b'}} onClick={()=>actions.unlinkReviewRow(id)} title={t('bank_sync_unlink_tooltip')}><span>⛓️‍💥</span></button> :
            !dismissed && <button className="btn-action-icon" style={{color:'var(--accent, #6366f1)'}} onClick={()=>actions.openLinkFromReview(id)} title={t('bank_sync_relink_tooltip')}><span>🔗</span></button>)}
        {dismissed || tx._excluded ? <button className="btn btn-secondary review-restore-btn" style={{fontSize:12,padding:'2px 8px',borderRadius:6,height:24,display:'inline-flex',alignItems:'center',gap:4,color:'var(--accent)'}}
            onClick={()=>actions.restoreReviewRow(id)} title={t('bank_sync_btn_restore')}><span>↩️</span> <span>{t('bank_sync_btn_restore')}</span></button> :
            <button className="btn-action-del" onClick={()=>actions.removeTxRow(id)} title={t('bank_sync_ignore_row_tooltip')}>✕</button>}
    </>;
}

export function ReviewRow(props:Props) {
    const {tx,index,statement,aiEnabled,scores,actions,labels,money}=props;
    const t=(key:string)=>labels.t(key);
    const [,refresh]=useReducer(n=>n+1,0);
    const id=tx.csv_id, rec=tx.is_reconciled, debit=Number(tx.raw_amount)<0;
    const muted=tx._excluded || tx.is_dismissed || tx.is_auto_dismissed;
    const amount=typeof tx.amount==='number' && !Number.isNaN(tx.amount) ? tx.amount : Math.abs(parseFloat(String(tx.raw_amount)) || 0);
    const color=debit ? 'var(--text-main)' : '#10b981';
    const status=reviewStatus(tx,statement,labels);
    const pad={padding:'10px 14px'};
    const raw=tx.raw_description && tx.raw_description!==tx.description;
    const smart=tx.smart_suggested || tx._ai_analyzing;
    const coming=tx.is_coming && <span className="review-coming-icon" title={t('bank_sync_coming_badge')} style={{color:'#f59e0b',fontWeight:700,marginRight:4,cursor:'help'}}>⏳</span>;
    const classes=['review-tx-row',tx._excluded && 'is-excluded',tx.is_coming && 'is-coming',tx.already_reconciled && 'is-already-rec',
        tx._ai_analyzing ? 'is-ai-analyzing' : tx._ai_just_updated && 'is-ai-updated'].filter(Boolean).join(' ');
    return <tr id={'syncRow_'+id} className={classes} style={{borderBottom:'1px solid var(--border-color)',transition:'opacity 0.2s ease, filter 0.2s ease, background 0.3s ease',
        ...(muted ? {opacity:0.4,filter:'grayscale(0.7)'} : tx.is_coming ? {background:'rgba(245,158,11,0.05)',borderLeft:'3px solid #f59e0b'} : tx.already_reconciled ? {opacity:0.6} : {})}}>
        <td className="review-cell-check" style={{...pad,textAlign:'center'}}>{statement ? <span style={{opacity:0.7,fontSize:14}} title={t('bank_sync_mode_statement')}>📋</span> :
            <input type="checkbox" className="sync-row-check" checked={!tx._excluded} title={t('bank_sync_row_check_tooltip')} style={{cursor:'pointer',transform:'scale(1.15)'}}
                onChange={e=>{actions.toggleTxCheck(index,id,e.currentTarget.checked);refresh();}}/>}</td>
        <td className="review-cell-date" style={{...pad,whiteSpace:'nowrap'}}><div className="review-date-wrap" style={statement ? {fontWeight:500,color:'var(--text-main)'} : undefined}>
            {coming}{statement ? tx.date_operation : <input key={tx.date_operation} type="date" className="input-styled sync-date" defaultValue={tx.date_operation}
                style={{width:120,padding:4}} disabled={rec} onChange={e=>actions.updateTxDate(index,id,e.currentTarget.value)}/>}</div></td>
        <td className="review-cell-desc" style={pad}>
            {tx.db_description && tx.db_description!==tx.description && <div className="review-db-desc" style={{fontSize:12,color:'var(--text-muted)',marginBottom:3}}>{t('bank_sync_in_db')} {tx.db_description}</div>}
            {statement ? <span className="sync-desc" style={{display:'block',fontWeight:500,color:'var(--text-main)',padding:'4px 0'}}>{tx.description}</span> :
                <input key={tx.description} type="text" aria-label={t('col_description')} className="sync-desc input-styled" list={rec ? undefined : 'bankSyncDescList'} defaultValue={tx.description} readOnly={rec}
                    style={{width:'100%',padding:4,...(rec && {border:'1px solid transparent',background:'transparent',color:'var(--text-muted)'})}}
                    onInput={e=>actions.onSyncDescInput(index,id,e.currentTarget)}/>}
            {(raw || smart) && <div className="review-desc-subline" style={{fontSize:12,marginTop:4,display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}>
                {raw ? <div className="review-raw-desc" style={{color:'var(--text-muted)',fontStyle:'italic',opacity:0.85,display:'inline-flex',alignItems:'center',gap:4,maxWidth:250,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}
                    title={t('bank_raw_label_tooltip')+' : '+tx.raw_description}><span>🏛️</span> <span>{tx.raw_description}</span></div> : <span/>}
                {smart && <div className="review-smart-badge-wrap"><SmartBadge labels={labels} tx={tx} onHelp={()=>actions.onSmartBadgeClick(id)}/></div>}
            </div>}
        </td>
        <td className="review-cell-cat" style={pad}>{statement ? <span className="badge" style={{background:'rgba(255,255,255,0.06)',border:'1px solid var(--border-color)',color:'var(--text-main)',fontSize:12,padding:'3px 8px',borderRadius:6}}>{tx.category || tx.audit_category || tx.db_category || '--'}</span>
            : rec ? <span className="review-cat-auto" style={{color:'var(--text-muted)',fontSize:12,fontStyle:'italic'}}>{t('bank_sync_auto_cat')}</span>
            : <div className="review-cat-wrap" style={{display:'flex',gap:4,alignItems:'center'}}><span className="review-picker-host" style={{display:'contents'}}>
                <CategoryTrigger key={tx.category} picker={categoryPicker} options={{id:'catSel_'+id,value:tx.category || '',allowedTypes:debit ? ['expense_var','expense_fixed'] : ['income'],
                    direction:debit ? 'debit' : 'credit',inputClass:'input-styled sync-cat',placeholder:t('bank_sync_select_category'),onChange:v=>actions.updateTxCat(index,id,v)}}/></span>
                <button className="btn btn-secondary review-ai-btn" style={{padding:'3px 6px',fontSize:12,borderRadius:6}} onClick={e=>actions.classifyRowWithAI(id,e.currentTarget)}
                    title={t(aiEnabled ? 'smart_label_ai_classify_tooltip' : 'smart_label_auto_classify_tooltip')}>✨</button></div>}</td>
        <td className="review-cell-amount" style={{...pad,textAlign:'right'}}><div style={{display:'flex',flexDirection:'column',alignItems:'flex-end'}}>
            {statement || rec ? <span className="review-amount-text" style={{fontWeight:700,color}}>{debit ? '-' : '+'} {money(amount)}</span> :
                <AmountInput amount={amount} color={color} commit={value=>actions.updateTxAmount(index,id,value)}/>}
            <span className={'direction-pill '+(debit ? 'direction-debit' : 'direction-credit')} style={{fontSize:12,padding:'1px 6px',marginTop:3}}>{debit ? '🔴 '+t('review_money_out') : '🟢 '+t('review_money_in')}</span>
        </div></td>
        <td className="review-cell-status"><div className="review-status-wrap"><div className="review-status-badges">{status.badge}
            {tx._resolves_diff && <span className="badge resolves-badge" style={{background:'rgba(16,185,129,0.15)',color:'#10b981',border:'1px solid rgba(16,185,129,0.35)',fontWeight:700,padding:'2px 6px',borderRadius:4,fontSize:12,whiteSpace:'nowrap',display:'inline-flex',alignItems:'center',gap:3}}
                title={t('bank_sync_resolves_diff_tooltip')}><span>🎯</span> <span>{t('bank_sync_resolves_diff')}</span></span>}</div>
            {scores && rec && (tx.match_score ?? 0)>0 && <Score labels={labels} value={tx.match_score!}/>}</div></td>
        <td className="review-cell-actions"><div className="review-actions-wrap"><span className="review-action-text" style={status.actionStyle}>{status.actionText}</span><div className="review-action-btns"><RowActions {...props}/></div></div></td>
    </tr>;
}

export function mountReviewRows(host:HTMLElement,rows:ReviewOperation[],props:Omit<Props,'tx'>,empty?:{text:string;columns:number}) {
    renderContainer(host,empty ? <tr><td colSpan={empty.columns} style={{textAlign:'center',padding:40,color:'var(--text-muted)'}}>{empty.text}</td></tr> :
        rows.map(tx=><ReviewRow key={props.index+'-'+tx.csv_id} tx={tx} {...props}/>));
}
