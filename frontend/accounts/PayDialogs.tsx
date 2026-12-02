import {createRef, useImperativeHandle, useState} from 'react';
import {PayCandidates, type Candidate} from './PayCandidates';
import {PayHistory, PayConfirmButton, type PayHistoryEntry} from './PayHistory';
import type {ShellActions} from '../layout/shellActions';
import {setDisplay} from '../layout/shellActions';

export interface PayCandidateList {period: string; candidates?: Candidate[]}
type Dialog = {kind:'history'; rows: PayHistoryEntry[]} | {kind:'candidates'; data:PayCandidateList};
export const payDialog = createRef<{
    history(rows:PayHistoryEntry[]):void;
    candidates(data:PayCandidateList):void;
    close():void;
}>();

export function PayDialogs({app}: Pick<ShellActions, 'app'>) {
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const [revision, setRevision] = useState(0);
    const close = () => setDialog(null);
    useImperativeHandle(payDialog, () => {
        const open = (next:Dialog) => { setRevision(value => value + 1); setDialog(next); };
        return {history:rows => open({kind:'history',rows}), candidates:data => open({kind:'candidates',data}), close};
    }, []);
    const data = dialog?.kind === 'candidates' ? dialog.data : null;
    const rows = data?.candidates ?? [];
    const t = (key:string) => window.i18n.t(key);
    return <>
        <div id="payOverrideModal" className="modal-overlay" style={{display: 'none'}}>
        <div className="modal pay-modal-card" style={{width: 'min(440px, calc(100vw - 24px))', maxWidth: '95vw', padding: '22px', borderRadius: '14px'}}>
            <h3 style={{marginBottom: '15px'}} data-i18n="modal_pay_override_title">Corriger la prochaine paie</h3>
            <p style={{fontSize: '12px', color: 'var(--text-muted)', marginBottom: '15px'}} data-i18n="modal_pay_override_desc">Ajustez l'estimation pour le cycle en cours.</p>
            <div style={{marginBottom: '15px'}}>
                <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px'}} data-i18n="label_planned_date">Date prévue</label>
                <input type="date" id="overridePayDate" className="inline-input" style={{width: '100%'}} />
            </div>
            <div style={{marginBottom: '20px'}}>
                <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px'}} data-i18n="label_estimated_amount">Montant estimé (€)</label>
                <input type="number" step="0.01" id="overridePayAmount" className="inline-input" style={{width: '100%'}} />
            </div>
            <div className="modal-actions" style={{marginTop: '0', display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end'}}>
                <button className="btn btn-secondary" onClick={() => app.deletePayOverride()} data-i18n="btn_restore_default">Restaurer</button>
                <button className="btn btn-secondary" onClick={() => setDisplay('payOverrideModal', 'none')} data-i18n="btn_cancel">Annuler</button>
                <button className="btn btn-primary" onClick={() => app.savePayOverride()} data-i18n="btn_apply">Appliquer</button>
            </div>
        </div>
    </div>
    <div id="payHistoryModal" className="modal-overlay" style={{display: dialog?.kind === 'history' ? 'flex' : 'none'}}>
        <div className="modal pay-modal-card" style={{width: 'min(560px, calc(100vw - 24px))', maxWidth: '95vw', padding: '22px', borderRadius: '14px'}}>
            <h3 style={{marginBottom: '10px'}} data-i18n="pay_history_title">Historique des paies détectées</h3>
            <p style={{fontSize: '12px', color: 'var(--text-muted)', marginBottom: '15px'}} data-i18n="pay_history_desc">L'algorithme s'est basé sur ces opérations (des 12 derniers mois) pour prédire ta prochaine paie estimée.</p>
            <div style={{maxHeight: '320px', overflowY: 'auto', overflowX: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '10px'}}>
                <table style={{width: '100%', minWidth: '320px', fontSize: '13px', textAlign: 'left', borderCollapse: 'collapse'}}>
                    <thead>
                        <tr style={{borderBottom: '1px solid var(--border-color)'}}>
                            <th style={{padding: '8px', fontWeight: '600'}} data-i18n="th_date">Date</th>
                            <th style={{padding: '8px', fontWeight: '600'}} data-i18n="th_description">Description</th>
                            <th style={{padding: '8px', fontWeight: '600', textAlign: 'right'}} data-i18n="th_amount">Montant</th>
                            <th style={{padding: '8px', fontWeight: '600', textAlign: 'center'}} data-i18n="th_action">Actions</th>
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
                <button className="btn btn-primary" onClick={close} data-i18n="btn_close">Fermer</button>
            </div>
        </div>
    </div>
    <div id="payCandidatesModal" className="modal-overlay" style={{display: dialog?.kind === 'candidates' ? 'flex' : 'none'}}>
        <div className="modal pay-modal-card" style={{width: 'min(560px, calc(100vw - 24px))', maxWidth: '95vw', padding: '22px', borderRadius: '14px'}}>
            <h3 style={{marginBottom: '10px'}} id="payCandidatesTitle" data-i18n={data ? undefined : "pay_candidates_title"}>{data ? t("pay_candidates_title") + " - " + data.period : "Correction de la paie"}</h3>
            <p style={{fontSize: '12px', color: 'var(--text-muted)', marginBottom: '15px'}} id="payCandidatesDesc" data-i18n="pay_candidates_desc">Tu as rejeté cette paie. Y a-t-il une autre transaction ce mois-ci qui correspond à ton salaire ?</p>
            <div id="payCandidatesListContainer" style={{maxHeight: '280px', overflowY: 'auto', overflowX: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '10px', marginBottom: '15px', display: rows.length ? 'block' : 'none'}}>
                <table style={{width: '100%', minWidth: '320px', fontSize: '13px', textAlign: 'left', borderCollapse: 'collapse'}}>
                    <thead>
                        <tr style={{borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)'}}>
                            <th style={{padding: '8px', fontWeight: '600'}} data-i18n="th_date">Date</th>
                            <th style={{padding: '8px', fontWeight: '600'}} data-i18n="th_description">Description</th>
                            <th style={{padding: '8px', fontWeight: '600', textAlign: 'right'}} data-i18n="th_amount">Montant</th>
                            <th style={{padding: '8px', fontWeight: '600', textAlign: 'center'}} data-i18n="th_action">Action</th>
                        </tr>
                    </thead>
                    <tbody id="payCandidatesTableBody">
                        {data && <PayCandidates rows={rows} t={t} date={formatDate} money={formatCurrency} select={id => app.selectPaycheckCandidate(id)}/>}
                    </tbody>
                </table>
            </div>
            <div id="noPayCandidatesMsg" style={{display: rows.length ? 'none' : 'block', padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', background: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '15px'}} data-i18n="no_pay_candidates_msg">
                Aucune autre recette trouvée sur cette période.
            </div>
            <div className="modal-actions pay-candidates-actions" style={{marginTop: '20px', display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap'}}>
                <button className="btn btn-secondary" onClick={close} data-i18n="btn_close">Fermer</button>
                <div className="pay-candidates-right-btns" style={{display: 'flex', gap: '10px'}}>
                    {data && <PayConfirmButton key={revision} timeout={4000} prompt={'⚠️ ' + t('btn_confirm_action')} confirm={() => app.forceMissedPeriod(data.period)}
                        confirmStyle={{background:'linear-gradient(135deg, #c0392b, #962d22)'}} className="btn btn-primary" id="btnForceMissedPeriod" style={{background: 'linear-gradient(135deg, #e74c3c, #c0392b)', border: 'none', boxShadow: '0 4px 10px rgba(231, 76, 60, 0.2)', fontWeight: 'bold', color: 'white'}} >{t('btn_force_missed')}</PayConfirmButton>}
                </div>
            </div>
        </div>
    </div>
    </>;
}
