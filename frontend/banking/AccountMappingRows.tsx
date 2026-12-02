import {useLayoutEffect,useRef,useState} from 'react';
import {renderContainer} from '../containerRoot';
import type {LocalAccount,RemoteAccount} from './connections';

export const bankAccountTypes = {'Compte courant':'wizard_type_checking',Livret:'wizard_type_savings',PEA:'wizard_type_pea',
    'Assurance Vie':'wizard_type_life_ins',PER:'wizard_type_per','Prêt / Emprunt':'wizard_type_loan'} as const;
export interface BulkChoice {id:string;name:string;existing?:number;selected:boolean;amount:string;negative:boolean;description:string}
type T = (key:string)=>string;
interface BulkProps {rows:BulkChoice[];free:number;submit():Promise<void>;t:T}
function BulkChoices({rows,free,submit,t}:BulkProps) {
    const [selected,setSelected] = useState(() => new Set(rows.filter(row => row.selected).map(row => row.id)));
    const count = selected.size;
    if (!rows.length) return null;
    return <div id="mappingBulkBox" style={{background:'var(--bg-card)',border:'1px solid var(--accent-border, var(--border-color))',borderRadius:12,padding:'14px 16px',display:'flex',flexDirection:'column',gap:8}}>
        <div style={{fontWeight:700,fontSize:14,color:'var(--text-main)'}}>{t(rows.length > 1 ? 'bank_sync_bulk_title_many' : 'bank_sync_bulk_title_one').replace('{n}',String(rows.length))}</div>
        <div style={{fontSize:12.5,color:'var(--text-muted)',lineHeight:1.4}}>{t('bank_sync_bulk_desc')}</div>
        {free > 0 && <div style={{fontSize:12.5,color:'var(--warning, #f59e0b)',lineHeight:1.4}}>{t(free > 1 ? 'bank_sync_bulk_free_many' : 'bank_sync_bulk_free_one').replace('{n}',String(free))}</div>}
        <div style={{display:'flex',flexDirection:'column',gap:2}}>{rows.map(row => <label key={row.id} className="mapping-bulk-row" style={{display:'flex',alignItems:'center',gap:10,padding:'8px 10px',borderRadius:8,cursor:'pointer'}}>
            <input type="checkbox" className="mapping-bulk-cb" data-remote-id={row.id} data-name={row.name} data-existing={row.existing ?? ''}
                style={{width:16,height:16,accentColor:'var(--accent)',flexShrink:0}} checked={selected.has(row.id)} onChange={e => {
                    const next = new Set(selected);
                    if (e.currentTarget.checked) next.add(row.id); else next.delete(row.id);
                    setSelected(next);
                }}/>
            <span style={{flex:1,minWidth:0}}><span style={{display:'block',fontWeight:700,fontSize:13,color:'var(--text-main)'}}>{row.name}</span>
                <span style={{display:'block',fontSize:12,color:'var(--text-muted)'}}>{row.description}</span></span>
            <span style={{fontSize:12.5,fontWeight:700,whiteSpace:'nowrap',color:row.negative ? '#ef4444' : '#10b981'}}>{row.amount}</span>
        </label>)}</div>
        <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',paddingTop:4}}>
            <button id="mappingBulkBtn" className="btn btn-primary" onClick={submit} disabled={!count} style={{fontSize:13,padding:'8px 14px',borderRadius:8,fontWeight:700}}>
                {t(!count ? 'bank_sync_bulk_btn_none' : count === 1 ? 'bank_sync_bulk_btn_one' : 'bank_sync_bulk_btn_many').replace('{n}',String(count))}
            </button>
            <span style={{fontSize:12,color:'var(--text-muted)'}}>{t('bank_sync_bulk_hint')}</span>
        </div>
    </div>;
}
const inputStyle = {width:'100%',height:32,padding:'0 8px',fontSize:12};
const fieldLabel = {fontSize:12,fontWeight:600,color:'var(--text-muted)',display:'block',marginBottom:3};
const formButton = {height:32,padding:'0 12px',fontSize:12,whiteSpace:'nowrap',borderRadius:6} as const;
interface RowProps {
    remote:RemoteAccount;detected:string;mapped:string;linked?:string;locals:LocalAccount[];t:T;
    create(id:string,currency:string):Promise<void>;
}
function MappingCard({remote:r,detected,mapped,linked,locals,create,t}:RowProps) {
    const [open,setOpen] = useState(false);
    const name = useRef<HTMLInputElement>(null);
    useLayoutEffect(() => {if (open) name.current?.focus();},[open]);
    return <div className="mapping-card-item" style={{background:'var(--bg-base)',border:'1px solid '+(linked ? 'var(--success, #10b981)' : 'var(--border-color)'),borderRadius:12,padding:'14px 18px',display:'flex',flexDirection:'column',gap:10}}>
        <div className="mapping-card-header" style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:12}}>
            <div className="mapping-account-info"><div style={{fontWeight:700,fontSize:14,color:'var(--text-main)'}}>{r.label}</div>
                <div style={{fontSize:12,color:'var(--text-muted)',display:'flex',gap:10,marginTop:2,flexWrap:'wrap'}}>
                    <span>{t('bank_sync_lbl_type')}: <strong>{r.type}</strong></span><span>{t('bank_sync_lbl_number')}: <strong>{r.id}</strong></span>
                    <span>{t('bank_sync_lbl_balance')}: <strong style={{color:r.balance < 0 ? '#ef4444' : '#10b981'}}>{r.balance >= 0 && '+'}{r.balance.toFixed(2)} {r.currency || '€'}</strong></span>
                </div>
            </div>
            <div className="mapping-card-controls" style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
                <span className="mapping-linked-label" style={{fontSize:12,color:'var(--text-muted)',fontWeight:600}}>{t('bank_sync_lbl_linked_to')}</span>
                <select className="input-styled mapping-select" aria-label={t('bank_sync_lbl_linked_to')+' '+r.label} data-remote-id={r.id} defaultValue={mapped} style={{minWidth:200,padding:'6px 10px'}}>
                    <option value="">-- {t('bank_sync_do_not_sync')} --</option>{locals.map(a => <option key={a.id} value={a.id}>{a.name} ({a.type})</option>)}
                </select>
                <button className="btn btn-secondary mapping-create-btn" onClick={() => setOpen(!open)} aria-expanded={open} style={{fontSize:12,padding:'6px 10px',borderRadius:8,whiteSpace:'nowrap',display:'inline-flex',alignItems:'center',gap:4}} title={t('bank_sync_btn_create_account_tooltip')}>
                    <span>➕</span> <span>{t('bank_sync_btn_create_account')}</span></button>
            </div>
        </div>
        {linked && <div role="status" style={{fontSize:12.5,fontWeight:600,color:'var(--success, #10b981)'}}>✓ {t('bank_sync_qc_linked_row').replace('{name}',linked)}</div>}
        <div id={'qcBox_'+r.id} className="mapping-quick-create-box" style={{display:open ? 'block' : 'none',padding:'12px 14px',background:'var(--bg-card)',border:'1px dashed var(--accent-border, var(--border-color))',borderRadius:10,marginTop:4}}>
            <div style={{fontSize:12,fontWeight:700,color:'var(--accent)',marginBottom:8,display:'flex',alignItems:'center',gap:6}}><span>✨</span> <span>{t('bank_sync_custom_create_title')}</span></div>
            <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'flex-end'}}>
                <div style={{flex:2,minWidth:150}}><label style={fieldLabel} htmlFor={'qcName_'+r.id}>{t('bank_sync_custom_create_name')}</label>
                    <input ref={name} id={'qcName_'+r.id} className="input-styled" type="text" defaultValue={r.label} style={inputStyle}/></div>
                <div style={{flex:1.5,minWidth:130}}><label style={fieldLabel} htmlFor={'qcType_'+r.id}>{t('bank_sync_custom_create_type')}</label>
                    <select id={'qcType_'+r.id} className="input-styled" defaultValue={detected} style={inputStyle}>{Object.entries(bankAccountTypes).map(([value,key]) => <option key={value} value={value}>{t(key)}</option>)}</select></div>
                <div style={{flex:1,minWidth:100}}><label style={fieldLabel} htmlFor={'qcBal_'+r.id}>{t('bank_sync_custom_create_balance')}</label>
                    <input id={'qcBal_'+r.id} type="number" step="0.01" className="input-styled" defaultValue={r.balance || 0} style={inputStyle}/></div>
                <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
                    <button className="btn btn-primary" onClick={() => create(r.id,r.currency || 'EUR')} style={{...formButton,fontWeight:700}}>{t('bank_sync_custom_create_submit')}</button>
                    <button className="btn btn-secondary" onClick={() => setOpen(false)} style={formButton}>{t('bank_sync_custom_create_cancel')}</button>
                </div>
            </div>
            <div style={{fontSize:12,color:'var(--text-muted)',fontStyle:'italic',marginTop:6,lineHeight:1.3}}>💡 {t('bank_sync_custom_create_bal_hint')}</div>
        </div>
    </div>;
}

export function AccountMappingRows({bulk,cards}:{bulk:BulkProps;cards:RowProps[]}) {
    if (!cards.length) return <div style={{textAlign:'center',padding:20,color:'var(--text-muted)'}}>{bulk.t('bank_sync_no_remote_accounts')}</div>;
    return <><BulkChoices {...bulk}/>{cards.map(card => <MappingCard key={card.remote.id} {...card}/>)}</>;
}
export function renderMapping(host:HTMLElement,props:Parameters<typeof AccountMappingRows>[0]) {
    // Opening a connection or saving its mapping starts a fresh form from persisted values.
    renderContainer(host,null);
    renderContainer(host,<AccountMappingRows {...props}/>);
}
