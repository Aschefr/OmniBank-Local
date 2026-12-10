import {translateUi} from '../locale/translateUi';
import {createRef, useImperativeHandle, useState} from 'react';
import {PayCandidates, type Candidate} from './PayCandidates';
import {PayHistory, PayConfirmButton, type PayHistoryEntry} from './PayHistory';
import type {ShellActions} from '../layout/shellActions';


export interface PayCandidateList {period: string; candidates?: Candidate[]}
interface Override {date:string; amount:string; min:string; max:string}
type Dialog = {kind:'override'; fields:Override} | {kind:'history'; rows: PayHistoryEntry[]} | {kind:'candidates'; data:PayCandidateList};
export const payDialog = createRef<{
    override(fields:Override):void;
    history(rows:PayHistoryEntry[]):void;
    candidates(data:PayCandidateList):void;
    close():void;
}>();

type Actions = Pick<ShellActions['app'],'deletePayOverride'|'savePayOverride'|'executeRejectPaycheck'|'forceMissedPeriod'|'selectPaycheckCandidate'|'triggerSelectPaycheck'>;
export function PayDialogs({app}: {app:Actions}) {
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const [revision, setRevision] = useState(0);
    const close = () => setDialog(null);
    useImperativeHandle(payDialog, () => {
        const open = (next:Dialog) => { setRevision(value => value + 1); setDialog(next); };
        return {override:fields => open({kind:'override',fields}), history:rows => open({kind:'history',rows}), candidates:data => open({kind:'candidates',data}), close};
    }, []);
    const data = dialog?.kind === 'candidates' ? dialog.data : null;
    const rows = data?.candidates ?? [];
    const t = (key:string) => window.i18n.t(key);
    const override = dialog?.kind === 'override' ? dialog.fields : undefined;
    const changeOverride = (key:'date'|'amount',value:string) => {
        setDialog(current => current?.kind === 'override' ? {...current,fields:{...current.fields,[key]:value}} : current);
    };
    return <>
        <div id="payOverrideModal" className="modal-overlay" role="dialog" aria-modal="true" aria-label={t('modal_pay_override_title')} style={{display:override ? 'flex' : 'none'}}>
        <div className="modal pay-modal-card" style={{width: 'min(440px, calc(100vw - 24px))', maxWidth: '95vw', padding: '22px', borderRadius: '9px'}}>
            <h3 style={{marginBottom: '15px'}} data-i18n="modal_pay_override_title">{t('modal_pay_override_title')}</h3>
            <p style={{fontSize: '12px', color: 'var(--text-muted)', marginBottom: '15px'}} data-i18n="modal_pay_override_desc">{t('modal_pay_override_desc')}</p>
            <div style={{marginBottom: '15px'}}>
                <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px'}} data-i18n="label_planned_date">{t('label_planned_date')}</label>
                <input type="date" value={override?.date ?? ''} min={override?.min} max={override?.max} onChange={e => changeOverride('date',e.target.value)} id="overridePayDate" className="inline-input" style={{width: '100%'}} />
            </div>
            <div style={{marginBottom: '20px'}}>
                <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px'}} data-i18n="label_estimated_amount">{t('label_estimated_amount')}</label>
                <input type="number" step="0.01" value={override?.amount ?? ''} onChange={e => changeOverride('amount',e.target.value)} id="overridePayAmount" className="inline-input" style={{width: '100%'}} />
            </div>
            <div className="modal-actions" style={{marginTop: '0', display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end'}}>
                <button className="btn btn-secondary" onClick={() => app.deletePayOverride()} data-i18n="btn_restore_default">{t('btn_restore_default')}</button>
                <button className="btn btn-secondary" onClick={close} data-i18n="btn_cancel">{t('btn_cancel')}</button>
                <button className="btn btn-primary" onClick={() => override && app.savePayOverride({...override,amount:parseFloat(override.amount) || 0})} data-i18n="btn_apply">{t('btn_apply')}</button>
            </div>
        </div>
    </div>
    <div id="payHistoryModal" className="modal-overlay" role="dialog" aria-modal="true" aria-label={t('pay_history_title')} style={{display: dialog?.kind === 'history' ? 'flex' : 'none'}}>
        <div className="modal pay-modal-card" style={{width: 'min(560px, calc(100vw - 24px))', maxWidth: '95vw', padding: '22px', borderRadius: '9px'}}>
            <h3 style={{marginBottom: '10px'}} data-i18n="pay_history_title">{t('pay_history_title')}</h3>
            <p style={{fontSize: '12px', color: 'var(--text-muted)', marginBottom: '15px'}} data-i18n="pay_history_desc">{t('pay_history_desc')}</p>
            <div style={{maxHeight: '320px', overflowY: 'auto', overflowX: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '10px'}}>
                <table style={{width: '100%', minWidth: '320px', fontSize: '13px', textAlign: 'left', borderCollapse: 'collapse'}}>
                    <thead>
                        <tr style={{borderBottom: '1px solid var(--border-color)'}}>
                            <th style={{padding: '8px', fontWeight: '600'}} data-i18n="th_date">{t('th_date')}</th>
                            <th style={{padding: '8px', fontWeight: '600'}} data-i18n="th_description">{t('th_description')}</th>
                            <th style={{padding: '8px', fontWeight: '600', textAlign: 'right'}} data-i18n="th_amount">{t('th_amount')}</th>
                            <th style={{padding: '8px', fontWeight: '600', textAlign: 'center'}} data-i18n="th_action">{t('th_action')}</th>
                        </tr>
                    </thead>
                    <tbody id="payHistoryTableBody">
                        {dialog?.kind === 'history' && <PayHistory key={revision} rows={dialog.rows} lang={window.i18n.lang || 'fr'} t={t}
                            date={formatDate} money={formatCurrency} define={period => app.triggerSelectPaycheck(period)}
                            restore={clear => app.deletePayOverride(clear)} reject={id => app.executeRejectPaycheck(id)}/>}
                    </tbody>
                </table>
            </div>
            <div className="modal-actions" style={{marginTop: '20px', display: 'flex', justifyContent: 'flex-end'}}>
                <button className="btn btn-primary" onClick={close} data-i18n="btn_close">{t('btn_close')}</button>
            </div>
        </div>
    </div>
    <div id="payCandidatesModal" className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="payCandidatesTitle" style={{display: dialog?.kind === 'candidates' ? 'flex' : 'none'}}>
        <div className="modal pay-modal-card" style={{width: 'min(560px, calc(100vw - 24px))', maxWidth: '95vw', padding: '22px', borderRadius: '9px'}}>
            <h3 style={{marginBottom: '10px'}} id="payCandidatesTitle" data-i18n={data ? undefined : "pay_candidates_title"}>{data ? t("pay_candidates_title") + " - " + data.period : "Correction de la paie"}</h3>
            <p style={{fontSize: '12px', color: 'var(--text-muted)', marginBottom: '15px'}} id="payCandidatesDesc" data-i18n="pay_candidates_desc">{t('pay_candidates_desc')}</p>
            <div id="payCandidatesListContainer" style={{maxHeight: '280px', overflowY: 'auto', overflowX: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '10px', marginBottom: '15px', display: rows.length ? 'block' : 'none'}}>
                <table style={{width: '100%', minWidth: '320px', fontSize: '13px', textAlign: 'left', borderCollapse: 'collapse'}}>
                    <thead>
                        <tr style={{borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)'}}>
                            <th style={{padding: '8px', fontWeight: '600'}} data-i18n="th_date">{t('th_date')}</th>
                            <th style={{padding: '8px', fontWeight: '600'}} data-i18n="th_description">{t('th_description')}</th>
                            <th style={{padding: '8px', fontWeight: '600', textAlign: 'right'}} data-i18n="th_amount">{t('th_amount')}</th>
                            <th style={{padding: '8px', fontWeight: '600', textAlign: 'center'}} data-i18n="th_action">{t('th_action')}</th>
                        </tr>
                    </thead>
                    <tbody id="payCandidatesTableBody">
                        {data && <PayCandidates rows={rows} t={t} date={formatDate} money={formatCurrency} select={id => app.selectPaycheckCandidate(id)}/>}
                    </tbody>
                </table>
            </div>
            <div id="noPayCandidatesMsg" style={{display: rows.length ? 'none' : 'block', padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', background: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '15px'}} data-i18n="no_pay_candidates_msg">
                {translateUi("no_pay_candidates_msg", "Aucune autre recette trouvée sur cette période.")}
            </div>
            <div className="modal-actions pay-candidates-actions" style={{marginTop: '20px', display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap'}}>
                <button className="btn btn-secondary" onClick={close} data-i18n="btn_close">{t('btn_close')}</button>
                <div className="pay-candidates-right-btns" style={{display: 'flex', gap: '10px'}}>
                    {data && <PayConfirmButton key={revision} timeout={4000} prompt={'⚠️ ' + t('btn_confirm_action')} confirm={() => app.forceMissedPeriod(data.period)}
                        confirmStyle={{background:'linear-gradient(135deg, #c0392b, #962d22)'}} className="btn btn-primary" id="btnForceMissedPeriod" style={{background: 'linear-gradient(135deg, #e74c3c, #c0392b)', border: 'none', boxShadow: '0 4px 10px rgba(231, 76, 60, 0.2)', fontWeight: 'bold', color: 'white'}} >{t('btn_force_missed')}</PayConfirmButton>}
                </div>
            </div>
        </div>
    </div>
    </>;
}
