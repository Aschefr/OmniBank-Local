import {useEffect,useState} from 'react';
import {renderContainer} from '../containerRoot';
import type {noticeAction} from './actions';

export interface PendingTransfer {amount:number;cross_profile_link_id:string;date_operation:string;from_account_name?:string;to_account_name?:string;origin_subject?:string}
interface Card {id:number;title:string;content:string;unread:boolean;date:string;archivedDate?:string;action:ReturnType<typeof noticeAction>}
interface Props {
    groups:{key:string;title:string;icon:string;collapsed:boolean;items:Card[]}[];
    transfers:PendingTransfer[];archived:boolean;lang:string;t(key:string):string;
    group(key:string):void;read(id:number):void;act(id:number):void;archive(id:number):void;restore(id:number):void;remove(id:number):void;
    transfer(id:string,choice:'accept'|'reject'):void;details():void;
}
const labels = {
    report:['🤖','notif_btn_deepen'],chat:['💬','notif_btn_open_chat'],phone:['📱','bank_sync_btn_validate_2fa'],
    vault:['🔐','notif_btn_unlock_vault'],review:['🔍','notif_btn_examine'],autopilot:['🤖','notif_btn_view_autopilot'],
    accounts:['🏦','notif_btn_view_accounts'],connections:['⚙️','notif_btn_manage_connections'],
};
function NoticeCard({notice:n,actions:p}:{notice:Card;actions:Props}) {
    const [confirm,setConfirm] = useState(false);
    useEffect(() => {
        if (!confirm) return;
        const timer = window.setTimeout(() => setConfirm(false),3000);
        return () => window.clearTimeout(timer);
    },[confirm]);
    const {t,archived} = p;
    const action = n.action && labels[n.action];
    return <div className={'notif-card'+(n.unread ? ' unread' : '')+(archived ? ' archived' : '')}
        tabIndex={n.unread ? 0 : undefined} title={n.unread ? t('notif_btn_mark_read_tooltip') : undefined}
        style={n.unread ? {cursor:'pointer'} : undefined} onClick={() => {if (n.unread) p.read(n.id);}}
        onKeyDown={e => {if (n.unread && e.currentTarget === e.target && (e.key === 'Enter' || e.key === ' ')) {e.preventDefault(); p.read(n.id);}}}>
        <div className="notif-card-header"><span className="notif-card-title" style={{color:n.unread ? 'var(--accent)' : 'var(--text-main)'}}>{n.title}</span><span className="notif-card-date">{n.date}</span></div>
        <div className="notif-card-content">{n.content}</div>
        <div className="notif-card-footer">
            {n.archivedDate && <span className="notif-card-archived-meta">{n.archivedDate}</span>}
            <div className="notif-card-actions" onClick={e => e.stopPropagation()}>
                {action && <button className="btn-notif-action-main notif-action-btn" onClick={() => p.act(n.id)}
                    style={n.action === 'phone' ? {background:'linear-gradient(135deg, #f59e0b, #d97706)',border:'none',color:'#fff',fontWeight:600} : undefined}>{action[0]} {t(action[1])}</button>}
                {archived ? <>
                    <button className="btn-notif-unarchive notif-action-btn" title={t('notif_btn_unarchive')} onClick={() => p.restore(n.id)}>{t('notif_btn_unarchive')}</button>
                    <button id={'delete-notif-btn-'+n.id} className="btn-notif-del-perm notif-action-btn" title={t('notif_btn_delete_perm')}
                        style={confirm ? {background:'#ff5630',color:'white',border:'1px solid #ff5630'} : undefined}
                        onClick={() => {if (confirm) p.remove(n.id); else setConfirm(true);}}>{confirm ? (p.lang === 'en' ? 'Confirm?' : 'Confirmer ?') : '🗑️'}</button>
                </> : <button className="btn-notif-archive notif-action-btn" title={t('notif_btn_archive')} onClick={() => p.archive(n.id)}>{t('notif_btn_archive')}</button>}
            </div>
        </div>
    </div>;
}
function TransferCard({tx,p}:{tx:PendingTransfer;p:Props}) {
    const btn = {fontSize:12,padding:'0 12px',borderRadius:8,height:32};
    const amt = Math.abs(tx.amount || 0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
    return <div className="notif-card" style={{borderLeft:'4px solid #10b981',background:'rgba(16,185,129,0.04)'}}>
        <div className="notif-card-header">
            <span style={{fontWeight:700,fontSize:13,color:'#10b981',display:'inline-flex',alignItems:'center',gap:4}}><span>🔀</span> <span>{p.t('cross_profile_notif_title')}</span></span>
            <span className="notif-card-date">{tx.date_operation}</span>
        </div>
        <div style={{fontSize:12.5,marginTop:6,lineHeight:1.4,color:'var(--text-main)'}}>
            <div><strong>{tx.from_account_name || 'Autre compte'}</strong> ➔ <strong>{tx.to_account_name || 'Ce compte'}</strong></div>
            <div style={{fontSize:13.5,fontWeight:800,color:'#10b981',marginTop:4}}>+{amt} €</div>
            {tx.origin_subject && <div style={{fontSize:11.5,color:'var(--text-muted)',marginTop:3,fontStyle:'italic'}}>« {tx.origin_subject} »</div>}
        </div>
        <div style={{display:'flex',gap:8,justifyContent:'flex-end',alignItems:'center',marginTop:10}} onClick={e => e.stopPropagation()}>
            <button className="btn btn-secondary btn-sm" style={btn} onClick={p.details}>{p.t('cross_profile_btn_details')}</button>
            <button className="btn btn-primary btn-sm" style={{...btn,padding:'0 14px',background:'#10b981'}} onClick={() => p.transfer(tx.cross_profile_link_id,'accept')}>{p.t('cross_profile_btn_accept')}</button>
            <button className="btn btn-secondary btn-sm" style={{...btn,color:'#ef4444'}} onClick={() => p.transfer(tx.cross_profile_link_id,'reject')}>{p.t('cross_profile_btn_reject')}</button>
        </div>
    </div>;
}
export function NoticeList(p:Props) {
    if (!p.groups.length && !p.transfers.length) return <div style={{padding:'30px 20px',textAlign:'center',color:'var(--text-muted)'}}>
        <div style={{fontSize:28,marginBottom:8,opacity:0.7}}>{p.archived ? '🗄️' : '📥'}</div>
        <div style={{fontSize:12.5,fontWeight:500}}>{p.t(p.archived ? 'notif_no_archived' : 'notif_no_active')}</div>
    </div>;
    return <>{p.transfers.map(tx => <TransferCard key={tx.cross_profile_link_id} tx={tx} p={p}/>)}
        {p.groups.map(g => <div key={g.key} style={{display:'flex',flexDirection:'column'}}>
            <div className="notif-group-header" role="button" tabIndex={0} aria-expanded={!g.collapsed} onClick={() => p.group(g.key)}
                onKeyDown={e => {if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); p.group(g.key);}}}>
                <div className="notif-group-title"><span>{g.icon}</span><span>{g.title}</span><span className="notif-group-badge">{g.items.length}</span></div>
                <span id={'notif-chevron-'+g.key} className={'notif-group-chevron'+(g.collapsed ? ' collapsed' : '')}>▼</span>
            </div>
            <div id={'notif-group-items-'+g.key} style={{display:g.collapsed ? 'none' : 'flex',flexDirection:'column'}}>
                {g.items.map(n => <NoticeCard key={n.id} notice={n} actions={p}/>)}
            </div>
        </div>)}</>;
}
export function renderNoticeList(host:HTMLElement,props:Props) {renderContainer(host,<NoticeList {...props}/>);}
