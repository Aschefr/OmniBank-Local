import {renderContainer} from '../containerRoot';
import type {PendingOperation} from './pendingSummary';

export interface LinkTarget extends PendingOperation {
    id:number; amount:number; description:string; reconciliation_date?:string;
    from_account_id?:number; to_account_id?:number;
}

interface Props {
    transactions: LinkTarget[];
    accounts: {id:number; name:string; color?:string | null}[];
    selectedId?: number;
    select(id:number):void;
    t(key:string):string;
}

export function LinkTargets({transactions, accounts, selectedId, select, t}:Props) {
    if (!transactions.length) return <ListMessage message={t('ghost_link_no_results')} empty/>;
    return transactions.map(tx => {
        const selected = selectedId === tx.id;
        const account = accounts.find(a => a.id === (tx.from_account_id || tx.to_account_id));
        const color = account?.color || '#3366ff';
        const reconciled = Boolean(tx.reconciliation_date);
        return <button type="button" key={tx.id} aria-pressed={selected} data-selected={selected || undefined}
            onClick={() => select(tx.id)}
            onMouseEnter={e => {e.currentTarget.style.borderColor='var(--accent, #6366f1)';}}
            onMouseLeave={e => {e.currentTarget.style.borderColor=selected ? 'var(--accent, #6366f1)' : 'var(--border-color)';}}
            style={{font:'inherit', textAlign:'left',background:selected ? 'rgba(99, 102, 241, 0.18)' : 'var(--bg-surface, var(--bg-base))',
                border:'1px solid',borderColor:selected ? 'var(--accent, #6366f1)' : 'var(--border-color)',borderRadius:8,padding:'8px 12px',
                cursor:'pointer',display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,transition:'all 0.15s ease'}}>
            <span style={{display:'flex',flexDirection:'column',gap:2,overflow:'hidden',flex:1}}>
                <span style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
                    <span style={{fontWeight:700,fontSize:12.5,color:'var(--text-main)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{tx.description}</span>
                    <span style={{fontSize:12,background:reconciled ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',color:reconciled ? '#10b981' : '#ef4444',padding:'1px 5px',borderRadius:4,fontWeight:700}}>
                        {reconciled ? '🟢 ' + t('ghost_link_status_reconciled') : '⚪ ' + t('ghost_link_status_unreconciled')}
                    </span>
                    {account && <span className="account-badge" style={{borderColor:color+'40',background:color+'18',color,fontSize:12,padding:'1px 6px',height:20}}>
                        <span className="acc-badge-dot" style={{background:color,width:5,height:5}}/>{account.name}
                    </span>}
                </span>
                {tx.raw_description && tx.raw_description !== tx.description && <span style={{fontSize:12,color:'var(--text-muted)',fontStyle:'italic',marginTop:2,opacity:0.85}}>🏦 {tx.raw_description}</span>}
                <span style={{fontSize:12,color:'var(--text-muted)',display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
                    <span>📅 {tx.date_operation?.slice(0,10)}</span>{tx.category && <span>• 🏷️ {tx.category}</span>}
                </span>
            </span>
            <span style={{fontWeight:800,fontSize:13,color:'var(--text-main)',whiteSpace:'nowrap'}}>{(tx.amount || 0).toFixed(2)} €</span>
        </button>;
    });
}

function ListMessage({message,error,empty}:{message:string;error?:boolean;empty?:boolean}) {
    return <div role="status" style={{padding:empty ? 14 : 12,textAlign:'center',color:error ? '#ef4444' : 'var(--text-muted)',fontSize:12}}>{message}</div>;
}

export function showSearchStatus(host:HTMLElement,error=false) {
    renderContainer(host,<ListMessage error={error} message={window.i18n.t(error ? 'ghost_link_search_error' : 'loading')}/>);
}

export function showLinkTargets(host:HTMLElement,transactions:LinkTarget[],selectedId:number|undefined,select:Props['select']) {
    renderContainer(host,<LinkTargets transactions={transactions} selectedId={selectedId} select={select}
        accounts={window.app?.accounts || []} t={key=>window.i18n.t(key)}/>);
}
