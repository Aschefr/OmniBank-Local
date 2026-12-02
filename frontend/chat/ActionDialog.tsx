import {useState} from 'react';
import {renderContainer} from '../containerRoot';

export interface ReviewRow {
    key: string;
    label: string;
    before?: string;
    empty?: boolean;
    strike?: boolean;
    after: string;
}

interface Review {
    title: string;
    subtitle: string;
    transaction?: boolean;
    compare: boolean;
    rows: ReviewRow[];
    confirm(): Promise<void>;
}

export function ActionDialog({review, close, t}: {review: Review; close(): void; t(key: string): string}) {
    const [busy, setBusy] = useState(false);
    const {transaction, compare, title, subtitle, rows} = review;
    const heading = transaction ? 'chat_th_field' : 'chat_modal_parameter';
    const columns = compare ? [heading, 'chat_th_before', 'chat_th_after'] : [heading, 'chat_modal_proposed_value'];
    const description = transaction ? 'modal_ai_desc' : 'chat_modal_ai_desc_generic';
    return <div id="aiActionModal" className="modal-overlay" style={{display:'flex', zIndex:10000}}>
        <div role="dialog" aria-modal="true" aria-labelledby="aiActionTitle" className="modal" style={{maxWidth:500}}>
            <h3 id="aiActionTitle" style={{display:'flex', alignItems:'center', gap:8}} data-i18n="modal_ai_supervision">{t('modal_ai_supervision')}</h3>
            <p id="aiActionModalDesc" style={{marginBottom:15, fontSize:13, color:'var(--text-muted)'}} data-i18n={description}>{t(description)}</p>
            <div id="aiActionDetails" style={{background:'var(--bg-base)', padding:15, borderRadius:8, border:'1px solid var(--border-color)', fontSize:13, marginBottom:20}}>
                <strong>{title}{subtitle && !transaction && <> — <span style={{color:'var(--accent)', fontWeight:600}}>{subtitle}</span></>}</strong>
                {subtitle && transaction && <> — <em>{subtitle}</em></>}
                <table style={{width:'100%', marginTop:12, borderCollapse:'collapse', fontSize:12}}>
                    <thead><tr>{columns.map(column => <th key={column} style={{textAlign:'left', padding:'4px 8px', color:'var(--text-muted)'}}>{t(column)}</th>)}</tr></thead>
                    <tbody>{rows.map(row => <tr key={row.key}>
                        <td style={{padding:'6px 8px', fontWeight:600, width:transaction ? undefined : compare ? '30%' : '40%'}}>{row.label}</td>
                        {compare && <td style={{padding:'6px 8px', color:'var(--text-muted)', textDecoration:row.strike ? 'line-through' : 'none', width:transaction ? undefined : '35%'}}>{row.empty ? <em>{row.before}</em> : row.before}</td>}
                        <td style={{padding:'6px 8px', color:'var(--accent)', fontWeight:600, width:compare && !transaction ? '35%' : undefined}}>{row.after}</td>
                    </tr>)}</tbody>
                </table>
            </div>
            <div className="modal-actions">
                <button className="btn btn-secondary" disabled={busy} onClick={close} data-i18n="btn_cancel">{t('btn_cancel')}</button>
                <button id="aiActionConfirmBtn" className="btn btn-primary" disabled={busy} onClick={async () => {
                    setBusy(true);
                    try { await review.confirm(); } finally { setBusy(false); }
                }}>{t(busy ? 'msg_applying' : 'btn_validate_edit')}</button>
            </div>
        </div>
    </div>;
}

export function renderActionReview(review: Review | null) {
    const host = document.getElementById('aiActionMount');
    if (host) renderContainer(host, review && <ActionDialog review={review} t={key => window.i18n.t(key)} close={() => renderActionReview(null)}/>);
}
