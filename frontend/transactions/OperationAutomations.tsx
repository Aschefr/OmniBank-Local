import { useEffect, useState } from 'react';

const switches = [
    ['auto_reconcile_transactions', 'op_auto_reconcile', '🔄'],
    ['auto_commit_incoming_transactions', 'op_auto_commit', '⚡'],
    ['auto_close_empty_import_sas', 'op_auto_close_sas', '📦'],
] as const;

type Switch = typeof switches[number][0];
type Payload = Record<Switch, string>;
type Translate = (key: string) => string;
interface Action {
    id?: number;
    decision_type?: string;
    action?: string;
    created_at?: string;
    amount?: number;
    label?: string;
    category?: string;
}

export interface OperationAutomationProps {
    config: Partial<Payload> & { auto_pilot_enabled?: string };
    t: Translate;
    history(): Promise<Action[]>;
    save(payload: Payload): Promise<boolean>;
    close(): void;
}

function DrivenBadge({ t }: { t: Translate }) {
    return <span className="badge" title={t('autopilot_badge_driven_hint')} style={{ fontSize:10, fontWeight:700, padding:'2px 7px',
        borderRadius:4, background:'rgba(16,185,129,.15)', color:'#10b981', border:'1px solid rgba(16,185,129,.3)',
        display:'inline-flex', alignItems:'center', gap:4 }}>🤖 {t('autopilot_badge_driven')}</span>;
}

function ActionRow({ action, t }: { action: Action; t: Translate }) {
    const reconcile = action.decision_type === 'reconciliation' || action.action === 'AUTO_RECONCILED_DEVIANT';
    const rawCategory = action.category?.trim();
    const category = rawCategory === '—' ? '' : rawCategory;
    const label = action.label?.trim();
    const title = label || category || t('op_auto_fallback_op');
    const subtitle = (label && category) || t('uncategorized');
    const amount = typeof action.amount === 'number' ? action.amount : 0;
    const date = action.created_at && new Date(action.created_at).toLocaleString(undefined, { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
    const truncate = { whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', minWidth:0, flex:1 } as const;
    return <div style={{ padding:'8px 10px', borderRadius:8, background:'var(--bg-base)', border:'1px solid var(--border-color)', display:'flex', flexDirection:'column', gap:4, fontSize:11.5, boxSizing:'border-box' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8, minWidth:0 }}>
            <div style={{ display:'flex', alignItems:'center', gap:6, minWidth:0, flex:1 }}>
                <span style={{ fontSize:9.5, fontWeight:700, padding:'2px 6px', borderRadius:4, background:reconcile ? 'rgba(16,185,129,.12)' : 'rgba(59,130,246,.12)',
                    color:reconcile ? '#10b981' : 'var(--accent, #3b82f6)', whiteSpace:'nowrap', flexShrink:0, display:'inline-flex', alignItems:'center', gap:3 }}>
                    <span>{reconcile ? '🔄' : '⚡'}</span> <span>{t(reconcile ? 'op_auto_recon_badge' : 'op_auto_commit_badge')}</span>
                </span>
                <span title={title} style={{ ...truncate, fontWeight:600, color:'var(--text-main)' }}>{title}</span>
            </div>
            <span style={{ fontWeight:700, fontSize:12, color:amount > 0 ? 'var(--success, #10b981)' : 'var(--text-main)', whiteSpace:'nowrap', flexShrink:0, marginLeft:6 }}>{amount >= 0 && '+'}{amount.toFixed(2)} €</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8, fontSize:10.5, color:'var(--text-muted)', minWidth:0 }}>
            <span title={subtitle} style={truncate}>🏷️ {subtitle}</span>
            {date && <span style={{ whiteSpace:'nowrap', flexShrink:0, fontSize:10, marginLeft:6 }}>🕒 {date}</span>}
        </div>
    </div>;
}

export function OperationAutomations({config, history, t, save, close}: OperationAutomationProps) {
    const [items, setItems] = useState<Action[] | null>(null);
    const [saving, setSaving] = useState(false);
    const active = config.auto_pilot_enabled === 'true';
    useEffect(() => {
        let current = true;
        history().then(rows => { if (current) setItems(rows || []); }, () => { if (current) setItems([]); });
        return () => { current = false; };
    }, [history]);
    useEffect(() => {
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
        document.addEventListener('keydown', escape);
        return () => document.removeEventListener('keydown', escape);
    }, [close]);

    return <div id="operationsAutomationsModal" className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) close(); }}
        style={{ position:'fixed', inset:0, zIndex:10000, background:'rgba(15,23,42,.85)', backdropFilter:'blur(6px)', display:'flex',
            alignItems:'center', justifyContent:'center', overflowY:'auto', padding:'clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px)', boxSizing:'border-box' }}>
        <div className="modal op-automations-modal" role="dialog" aria-labelledby="opAutomationTitle" style={{ width:'96%', maxWidth:640, minWidth:0, maxHeight:'min(90vh, 90dvh)',
            display:'flex', flexDirection:'column', background:'var(--bg-surface)', color:'var(--text-main)', border:'1px solid var(--border-color)', borderRadius:14,
            boxShadow:'var(--shadow-md)', padding:0, overflow:'hidden', animation:'modalFadeIn 0.3s ease' }}>
            <div className="automations-modal-header">
                <div style={{ display:'flex', alignItems:'center', gap:12, flex:1, minWidth:0 }}>
                    <div className="modal-header-icon-badge">⚙️</div>
                    <div className="modal-header-info">
                        <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}><h3 id="opAutomationTitle" className="modal-header-title">{t('op_automations_title')}</h3>{active && <DrivenBadge t={t}/>}</div>
                        <div className="modal-header-desc">{t('op_automations_desc')}</div>
                    </div>
                </div>
                <button type="button" className="modal-close-btn" onClick={close} title={t('btn_close')} aria-label={t('btn_close')}>✕</button>
            </div>
            <form id="opAutomationsForm" style={{ display:'flex', flexDirection:'column', flex:'1 1 auto', minHeight:0, overflow:'hidden', margin:0 }}
                onSubmit={async event => {
                    event.preventDefault();
                    if (saving) return;
                    const data = new FormData(event.currentTarget);
                    const payload = Object.fromEntries(switches.map(([key]) => [key, String(data.has(key))])) as Payload;
                    setSaving(true);
                    try { if (await save(payload)) close(); } finally { setSaving(false); }
                }}>
                <div style={{ flex:'1 1 auto', minHeight:0, overflowY:'auto', padding:'clamp(14px, 3vw, 20px) clamp(16px, 3.5vw, 24px)', display:'flex', flexDirection:'column', gap:14, scrollbarWidth:'thin' }}>
                    {switches.map(([key, prefix, icon]) => {
                        const checked = config[key] === 'true';
                        const driven = active && checked;
                        return <div key={key} style={{ padding:'12px 14px', borderRadius:10, border:driven ? '1.5px solid rgba(16,185,129,.45)' : '1px solid var(--border-color)',
                            background:driven ? 'rgba(16,185,129,.05)' : 'var(--bg-base)', boxShadow:driven ? '0 0 12px rgba(16,185,129,.08)' : 'none', transition:'all .2s ease' }}>
                            <label style={{ display:'flex', alignItems:'flex-start', gap:12, cursor:'pointer', margin:0 }}>
                                <input type="checkbox" id={'cfg_' + key} name={key} defaultChecked={checked}
                                    style={{ marginTop:3, width:18, height:18, flexShrink:0, accentColor:driven ? '#10b981' : 'var(--accent, #6366f1)', cursor:'pointer' }}/>
                                <span style={{ flex:1, minWidth:0 }}>
                                    <span style={{ fontSize:13, fontWeight:700, color:'var(--text-main)', display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:6 }}>
                                        <span style={{ display:'flex', alignItems:'center', gap:6 }}><span>{icon}</span> <span>{t(prefix + '_label')}</span></span>
                                        {driven && <DrivenBadge t={t}/>}
                                    </span>
                                    <span style={{ display:'block', fontSize:12, color:'var(--text-muted)', marginTop:3, lineHeight:1.4 }}>{t(prefix + '_desc')}</span>
                                </span>
                            </label>
                        </div>;
                    })}
                    <div style={{ border:'1px solid var(--border-color)', borderRadius:10, padding:'12px 14px', background:'var(--bg-surface)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:8, fontSize:12.5, fontWeight:700, color:'var(--text-main)' }}><span>📜</span> <span>{t('op_auto_history_title')}</span></div>
                        <div id="opRecentAutomationsList" style={{ display:'flex', flexDirection:'column', gap:6, maxHeight:240, overflowY:'auto', paddingRight:2, scrollbarWidth:'thin' }}>
                            {items?.length ? items.map((action, i) => <ActionRow key={action.id ?? i} action={action} t={t}/>) :
                                <div style={{ fontSize:11.5, color:'var(--text-muted)', textAlign:'center', padding:10, fontStyle:items ? 'italic' : undefined }}>{items ? t('op_auto_history_empty') : '⏳ ' + t('loading')}</div>}
                        </div>
                    </div>
                </div>
                <div className="modal-footer-pinned"><button type="button" className="btn btn-secondary" onClick={close}>{t('btn_cancel')}</button>
                    <button type="submit" disabled={saving} className="btn btn-primary" style={{ fontWeight:600 }}>{t('btn_save')}</button></div>
            </form>
        </div>
    </div>;
}
