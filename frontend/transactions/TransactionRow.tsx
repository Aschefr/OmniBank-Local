import {useRef, useState} from 'react';
import type { ComponentPropsWithoutRef, MouseEvent } from 'react';
import {LineIcon} from '../layout/LineIcon';

export interface LedgerTransaction {
    id:number; amount:number; type:string; date_operation:string; date_saisie?:string; description?:string; category?:string;
    reconciliation_date?:string; is_skipped?:boolean; is_monthly?:boolean; is_yearly?:boolean; is_bimonthly?:boolean; recurrence_id?:number;
    from_account_id?:number; to_account_id?:number; budget_id?:number; attachments?:string; slip_number?:string; check_slip_number?:string;
    created_by?:string; created_at?:string; modified_by?:string; modified_at?:string; cross_profile_label?:string; cross_profile_status?:string;
    original_currency?:string; original_amount?:number; needs_review?:boolean; confidence_score?:number;
}
interface Account { name:string; color?:string }
export interface RowServices {
    view:'timeline' | 'all_operations';
    t(key:string):string;
    date(value?:string):string;
    money(value:number,currency?:string):string;
    typeLabel(value:string):string;
    overdue(tx:LedgerTransaction):boolean;
    account(id:number):Account | undefined;
    budget(tx:LedgerTransaction):string | undefined;
    reconciliationState(tx:LedgerTransaction):string;
    budgetOpen(name:string):void;
    attachmentsOpen(value:string):void;
    review(id:number,event:MouseEvent):void;
    reconcile(id:number):void; fast(id:number):void;
    edit(id:number):void; duplicate(id:number):void; remove(id:number):void; skip(id:number):void;
}

function AccountBadge({account,fallback}: {account?:Account; fallback?:string}) {
    if (!account && !fallback) return <>-</>;
    const color = account ? account.color || '#3366ff' : '#818cf8';
    return <span className="account-badge" title={account ? undefined : fallback} style={{background:account ? color+'18' : 'rgba(99,102,241,0.15)',
        color, borderColor:account ? color+'40' : 'rgba(99,102,241,0.3)'}}><span className="acc-badge-dot" style={{background:color}}/>{account?.name ?? fallback}</span>;
}
function AuditName({name,at}: {name?:string; at?:string}) {
    return name ? <>{name}{at && <><br/><span style={{fontSize:10,color:'var(--text-muted)'}}>{at}</span></>}</> : <>-</>;
}
function InlineRowAction(props: ComponentPropsWithoutRef<'span'>) {
    return <span {...props} role="button" tabIndex={0} onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.currentTarget.click();
        }
    }}/>;
}

function Reconciliation({tx,s}: {tx:LedgerTransaction;s:RowServices}) {
    const state = s.reconciliationState(tx);
    const { t } = s;
    if (state === 'skipped') return <span className="recon-badge recon-skipped">{t('rec_status_skipped')}</span>;
    const confidence = Math.round(tx.confidence_score || 0);
    if (tx.reconciliation_date) {
        const review = state === 'reconciled_needs_review';
        const discrepancy = state === 'reconciled_discrepancy';
        const date = <InlineRowAction className="recon-date-link" onClick={() => s.reconcile(tx.id)}
            title={t('tooltip_cancel_reconciliation')}>
            {!discrepancy && <span style={{color:review ? '#f59e0b' : '#10b981',fontWeight:700,marginRight:4,fontSize:11}}>{review ? '⚠️' : '✔'}</span>}{s.date(tx.reconciliation_date)}</InlineRowAction>;
        if (!review && !discrepancy) return date;
        return <div className={'recon-cell-stack'+(review ? ' ledger-review-stack' : '')}>{date}{review
            ? <button className="recon-btn recon-btn-review ledger-review-small" onClick={e => s.review(tx.id,e)} title={t('autopilot_review_reconciled_tip').replace('{conf}',String(confidence))}>⚠️ <span>{t('autopilot_review_reconciled_badge')} ({confidence}%)</span></button>
            : <span className="recon-badge recon-discrepancy" title={t('bank_badge_discrepancy_tooltip')}>⏳ <span>{t('bank_badge_discrepancy')}</span></span>}</div>;
    }
    if (state === 'match_coming' || state === 'match_confirmed') {
        const coming = state === 'match_coming';
        return <button className={'recon-btn recon-btn-'+(coming ? 'coming' : 'matched')} onClick={() => s.fast(tx.id)}
            title={t(coming ? 'bank_sync_coming_tooltip' : 'bank_badge_found_online_tooltip')}>{coming ? '⏳' : '⚡'} <span>{t(coming ? 'bank_sync_coming_badge' : 'bank_badge_found_online')}</span></button>;
    }
    if (state === 'needs_review') return <button className="recon-btn recon-btn-review ledger-review" onClick={e => s.review(tx.id,e)} title={t('autopilot_review_btn_tooltip')}><LineIcon name="magnifying-glass" size={14} /> <span>{t('autopilot_review_action_btn')}</span></button>;
    return <button className="recon-btn recon-btn-unmatched" onClick={() => s.reconcile(tx.id)} title={t('btn_reconcile')}>{t('btn_reconcile')}</button>;
}

export function TransactionRow({tx,anchor,s,highlight}: {tx:LedgerTransaction;anchor?:string;s:RowServices;highlight?:string}) {
    const {t} = s;
    const [pending,setPending]=useState(false);
    const running=useRef(false);
    async function perform(action:(id:number)=>unknown) {
        if (running.current) return;
        running.current=true;
        setPending(true);
        try { await action(tx.id); }
        finally { running.current=false; setPending(false); }
    }
    const journal = s.view === 'timeline';
    const recurring = Boolean(tx.recurrence_id || tx.is_monthly || tx.is_yearly);
    const label = s.typeLabel(tx.type) || (journal ? '-' : '');
    const confidence = Math.round(tx.confidence_score || 0);
    const from = tx.from_account_id ? s.account(tx.from_account_id) : undefined;
    const to = tx.to_account_id ? s.account(tx.to_account_id) : undefined;
    const fallback = journal ? undefined : tx.cross_profile_label;
    const budget = s.budget(tx);
    const frequency = tx.is_bimonthly ? t('rec_bimonthly') : tx.is_yearly ? t('rec_yearly') : tx.is_monthly ? t('rec_monthly') : '-';
    const amountColor = tx.type === 'income' ? 'var(--color-income)' : tx.type === 'transfer' ? 'var(--color-transfer)' : 'inherit';
    const crossStatus = !journal && tx.cross_profile_status;
    const openAttachment = () => { if (tx.attachments) s.attachmentsOpen(tx.attachments); };
    const singleAttachment = tx.attachments && !tx.attachments.includes(',');
    return <tr aria-busy={pending || undefined} style={pending ? {opacity:.5} : undefined} onClick={event => {
        if (!pending && window.matchMedia('(max-width: 768px)').matches && event.target instanceof Element &&
            !event.target.closest('button, a, input, select, label, [role="button"]')) s.edit(tx.id);
    }} data-id={tx.id} id={anchor} className={[highlight, tx.reconciliation_date && 'reconciled-row', tx.is_skipped && 'skipped-row', recurring ? 'recurrent-row' : 'non-recurrent-row'].filter(Boolean).join(' ')}>
        <td className="row-marker"/><td className="col-dateSaisie" data-label={t('dl_date_entry')}>{s.date(tx.date_saisie)}</td>
        <td className="col-date" data-label={t('dl_date_op')}>{s.overdue(tx) ? <span className="date-past-unreconciled" title={t('ledger_overdue')}>{s.date(tx.date_operation)}</span> : s.date(tx.date_operation)}</td>
        <td className="col-desc" data-label={t('dl_description')} title={tx.description || ''}><span className="desc-text">{tx.description}</span>
            {(crossStatus === 'pending' || crossStatus === 'rejected') && <div className={'ledger-cross ledger-'+crossStatus}>{crossStatus === 'pending' ? '⏳' : '❌'} {t('cross_profile_'+crossStatus)}</div>}
            {tx.needs_review && <InlineRowAction className="badge ledger-review ledger-review-label" title={t('ledger_review_score').replace('{score}', String(confidence))}
                onClick={e => s.review(tx.id,e)}><LineIcon name="magnifying-glass" size={14} /> {t('autopilot_review_action_btn')} ({confidence}%)</InlineRowAction>}</td>
        <td className="col-type" data-label={t('dl_type')} title={label}>{label}</td>
        <td className="col-cat" data-label={t('dl_category')} title={tx.category || ''} style={journal ? {whiteSpace:'nowrap'} : undefined}><span className="cat-badge">{tx.category || '-'}</span></td>
        <td className="col-amount" data-label={t('dl_amount')}><span className="privacy-blur" style={{color:amountColor,fontWeight:'bold'}}>{s.money(tx.amount)}</span>
            {!!tx.original_amount && tx.original_currency && <div className="ledger-original">🌐 {s.money(tx.original_amount,tx.original_currency)}</div>}</td>
        <td className="col-recon" data-label={t('dl_reconciled')} style={{textAlign:'center'}}><Reconciliation tx={tx} s={{...s, reconcile:() => perform(s.reconcile), fast:() => perform(s.fast)}}/></td>
        <td className="col-budget" data-label={t('dl_envelope')}>{budget ? <InlineRowAction className="budget-badge" title={budget} onClick={() => s.budgetOpen(budget)}><LineIcon name="folder-simple" size={14} /> {budget}</InlineRowAction> : <span style={{color:'var(--text-muted)',fontSize:11}}>—</span>}</td>
        <td className="col-depuis" data-label={t('dl_from')} title={from?.name || fallback || ''}><AccountBadge account={from} fallback={fallback}/></td>
        <td className="col-vers" data-label={t('dl_to')} title={to?.name || fallback || ''}><AccountBadge account={to} fallback={fallback}/></td>
        <td className="col-recurrence" data-label={t('dl_recurrence')} title={frequency}>{frequency}</td>
        <td className="col-slip" data-label={t('dl_slip')}>{journal ? tx.check_slip_number || '-' : tx.slip_number ? <span className="ledger-slip">{tx.slip_number}</span> : '-'}</td>
        <td className="col-attachments" data-label={t('dl_attachments')}>{tx.attachments ? <InlineRowAction style={{cursor:'pointer'}} title={tx.attachments} onClick={openAttachment}>📎</InlineRowAction> : '-'}</td>
        <td className="col-createdBy" data-label={t('dl_created_by')}><AuditName name={tx.created_by} at={tx.created_at}/></td>
        <td className="col-modifiedBy" data-label={t('dl_modified_by')}><AuditName name={tx.modified_by} at={tx.modified_at}/></td>
        <td className="col-mflags"><span className="mflag" title={recurring ? t('col_recurrence') : ''}>{recurring && <LineIcon name="repeat" size={15} />}</span>
            <span className="mflag" title={tx.attachments ? t('col_attachments') : ''} style={singleAttachment ? {cursor:'pointer'} : undefined}
                onClick={singleAttachment ? e => { e.stopPropagation(); openAttachment(); } : undefined}>{tx.attachments && <LineIcon name="paperclip" size={15} />}</span>
            <span className="mflag" title={tx.budget_id ? t('col_envelope') : ''}>{!!tx.budget_id && <LineIcon name="folder-simple" size={15} />}</span></td>
        <td className="col-actions mobile-card-actions"><div className="row-actions-group">
            {tx.recurrence_id && (tx.is_skipped || !tx.reconciliation_date) ? <button className="btn-action-icon btn-action-skip" disabled={pending} onClick={() => perform(s.skip)}
                title={t(tx.is_skipped ? 'tooltip_unskip' : 'tooltip_skip')}>{tx.is_skipped ? '↩️' : '⏭️'}</button> : <span className="btn-action-placeholder"/>}
            <button className="btn-action-icon btn-action-dup" onClick={() => s.duplicate(tx.id)} title={t('tooltip_duplicate')}>📋</button>
            <button className="btn-action-edit" onClick={() => s.edit(tx.id)} title={t('tooltip_edit')}><span className="btn-action-edit-icon">✏️</span><span className="btn-action-edit-label">{t('tooltip_edit')}</span></button>
            <button className="btn-action-del" disabled={pending} onClick={() => perform(s.remove)} title={t('btn_delete')}>✕</button></div></td></tr>;
}
