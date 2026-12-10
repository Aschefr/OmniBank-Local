import {ReviewRow} from './ReviewRow';
import {ReviewAccountTabs,ReviewSummary} from './ReviewSummary';
import {useEffect, useRef, useSyncExternalStore} from 'react';
import {statementReviewState} from './statementReviewState';
import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';
import {LineIcon} from '../layout/LineIcon';

export function StatementReviewDialog({bank, aiEnabled}: BankDialogProps) {
    const view=useSyncExternalStore(statementReviewState.subscribe,statementReviewState.read);
    const t=(key:string)=>window.i18n.t(key);
    const desktop=useRef<HTMLInputElement>(null);
    const mobile=useRef<HTMLInputElement>(null);
    useEffect(()=>{
        for (const input of [desktop.current,mobile.current]) if(input) input.indeterminate=view.master==='some';
    },[view.master]);
    const categories=[
        ['Pending','pending','bank_sync_filter_pending','lightning','pending'],
        ['All','all','bank_sync_filter_all','','both'],
        ['AutoReconciled','auto_reconciled','bank_sync_filter_auto_reconciled','robot','statement'],
        ['AutoCommitted','auto_committed','bank_sync_filter_auto_committed','robot','statement'],
        ['Add','add','bank_sync_filter_add','','pending'],
        ['Reconcile','reconcile','bank_sync_filter_reconcile','','pending'],
        ['Coming','coming','bank_sync_filter_coming','hourglass','pending'],
        ['AlreadyInDb','already_in_db','bank_sync_filter_already_in_db','check-circle','statement'],
        ['Ignored','ignored','bank_sync_status_already_processed_short','','pending'],
    ];
    const backgrounds:Record<string,string>={pending:'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
        coming:'#d97706',auto_reconciled:'#10b981',already_in_db:'#0ea5e9'};
    const master={checked:view.master==='all',disabled:view.statement,onChange:(event:React.ChangeEvent<HTMLInputElement>)=>bank.toggleCheckAll(event.currentTarget.checked)};
    return <>
        <BankDialogFrame id="bankSyncReviewModal" level={10060} opacity={0.75} open={view.open} labelledBy="reviewModalTitle" className={'review-modal-overlay mode-'+(view.statement ? 'statement' : 'pending')}>
            <datalist id="bankSyncDescList">{view.descriptions.map(value=><option key={value} value={value}/>)}</datalist>
        <div className="review-modal-card">
            <div className="review-modal-header">
                <div>
                    <h3 id="reviewModalTitle" className="review-modal-title">
                        <span id="reviewModalIcon"><LineIcon name={view.csv ? 'file-text' : 'tray'}/></span> <span id="reviewModalTitleText">{t(view.csv ? 'import_review_title' : 'bank_sync_review_title')}</span>
                    </h3>
                    <p id="reviewModalSubtitle" className="review-modal-subtitle">{t(view.csv ? 'import_review_subtitle' : 'bank_sync_review_subtitle')}
                    </p>
                </div>
                <button type="button" className="review-modal-close" aria-label={t('btn_close')} onClick={() => bank.closeReviewModal()}>&times;</button>
            </div>
            <div id="reviewCsvBar" className="review-csv-bar" style={{display:view.csv ? 'block' : 'none'}}>
                <div className="review-csv-inner">
                    <div className="review-csv-acc-wrap">
                        <label className="review-csv-acc-label" htmlFor="reviewCsvAccountSelect">{t('label_link_account')}</label>
                        <select id="reviewCsvAccountSelect" className="inline-input review-csv-select" value={view.accountId} onChange={event => void bank.onCsvAccountChanged(event.currentTarget.value)}>
                            <option value="">{t('opt_no_account')}</option>{view.accounts.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
                        </select>
                    </div>
                    <div id="reviewCsvAlertBox" className="review-csv-alert-box" style={{display:view.warnings.length ? 'block' : 'none'}}>{view.warnings.map(warning=><div key={warning} style={{marginBottom:3}}>{warning}</div>)}</div>
                    <div id="reviewCsvBalanceBadge" style={{display: 'none', fontSize: '12px'}}></div>
                </div>
            </div>
            <div id="reviewModeBar" className="review-mode-bar">
                <button type="button" id="btnReviewModePending" className={'review-mode-tab'+(!view.statement ? ' active' : '')} onClick={() => bank.switchReviewMode('pending')}>
                    <LineIcon name="lightning"/> <span id="lblReviewModePending" data-i18n="bank_sync_mode_pending">{window.i18n ? window.i18n.t('bank_sync_mode_pending') || 'Opérations à traiter' : 'Opérations à traiter'}</span>
                    <span id="badgeReviewModePendingCount" className="badge" style={{background: 'var(--accent)', color: '#fff', padding: '1px 7px', borderRadius: '10px', fontSize: '12px'}}>{view.pendingCount}</span>
                </button>
                <button type="button" id="btnReviewModeStatement" className={'review-mode-tab'+(view.statement ? ' active' : '')} onClick={() => bank.switchReviewMode('statement')}>
                    <LineIcon name="clipboard-text"/> <span id="lblReviewModeStatement" data-i18n="bank_sync_mode_statement">{window.i18n ? window.i18n.t('bank_sync_mode_statement') || 'Dernier relevé synchronisé' : 'Dernier relevé synchronisé'}</span>
                    <span id="badgeReviewModeStatementCount" className="badge" style={{background: 'rgba(255,255,255,0.1)', color: 'var(--text-main)', padding: '1px 7px', borderRadius: '10px', fontSize: '12px'}}>{view.statementCount}</span>
                </button>
                <div id="statementDateBadge" style={{display:view.date ? 'inline-flex' : 'none', marginLeft: 'auto', fontSize: '12px', color: 'var(--text-muted)', alignItems: 'center', gap: '5px'}}>
                    <LineIcon name="clock"/> <span id="statementDateText">{view.date}</span>
                </div>
            </div>
            <div className="review-modal-toolbar">
                <div id="reviewAccountTabs" className="review-account-tabs">{view.tabs && <ReviewAccountTabs {...view.tabs}/>}</div>
                <div className="review-filter-container">
                    <div className="review-mobile-select-bar">
                        <label className="review-mobile-select-label" htmlFor="syncCheckAllMobile">
                            <input type="checkbox" id="syncCheckAllMobile" className="review-mobile-master-check" ref={mobile} {...master} />
                            <span data-i18n="maintenance_convert_zeroed_select_all">{window.i18n ? window.i18n.t('maintenance_convert_zeroed_select_all') || 'Tout sélectionner' : 'Tout sélectionner'}</span>
                        </label>
                    </div>
                    <div className="review-filter-group">
                        <button className="btn btn-sm btn-secondary review-filter-pill" id="btnSyncCategorizeAllAI" disabled={view.aiBusy} onClick={() => bank.categorizeAllNewAI()} style={{display: aiEnabled && !view.statement ? 'inline-flex' : 'none'}} title={window.i18n.t('bank_categorize_ai_tooltip')}>
                            <LineIcon name={view.aiBusy ? 'hourglass' : 'sparkle'}/> <span>{t(view.aiBusy ? 'smart_review_ai_btn_running' : 'bank_categorize_all_ai')}</span>
                        </button>
                        <span className="review-filter-label" id="lblReviewFilterLabel" data-i18n="bank_sync_filter_label">{window.i18n.t('bank_sync_filter_label')}</span>
                        {categories.map(([suffix,key,label,icon,mode])=>{
                            const active=view.filter===key;
                            const visible=(mode==='both' || (mode==='statement')===view.statement) &&
                                (key!=='coming' || !!view.filterCounts.coming) && !(key==='coming' && view.csv);
                            const count=view.filterCounts[key];
                            return <button key={key} type="button" className="btn btn-sm review-filter-pill" id={'btnSyncFilter'+suffix}
                                aria-pressed={active} onClick={()=>bank.setReviewFilter(key)} style={{
                                    display:visible ? 'inline-flex' : 'none',
                                    background:active ? backgrounds[key] || 'var(--accent)' : 'transparent',
                                    borderColor:active ? (key==='pending' ? '#92400e' : backgrounds[key] || 'var(--accent)') : 'var(--border-color)',
                                    color:active ? 'white' : 'var(--text-muted)',
                                }}>{icon && <><LineIcon name={icon}/>{' '}</>}{t(label)}{count!==undefined && ' ('+(key==='add' ? '+' : '')+count+')'}</button>;
                        })}
                        <button className="btn btn-sm review-filter-pill" id="btnSyncToggleScores" aria-pressed={view.scores}
                            style={{background:view.scores ? 'rgba(var(--accent-rgb),  0.15)' : 'transparent',
                                borderColor:view.scores ? 'var(--accent)' : 'var(--border-color)',
                                color:view.scores ? 'var(--accent)' : 'var(--text-muted)',fontWeight:view.scores ? 700 : 'normal'}}
                            onClick={() => bank.toggleReviewScores()} title={window.i18n ? window.i18n.t('bank_sync_toggle_scores_tooltip') : 'Affiche le score de confiance du rapprochement automatique. Plus le score est élevé, plus la correspondance entre l\'opération bancaire et votre opération locale est fiable.'}>
                            <LineIcon name="target"/> <span data-i18n="bank_sync_toggle_scores">{window.i18n ? window.i18n.t('bank_sync_toggle_scores') : 'Scores'}</span>
                        </button>
                    </div>
                </div>
            </div>
            <div id="reviewSuspiciousBanner" style={{display:view.suspicious ? 'flex' : 'none', margin: '10px 24px 0 24px', padding: '12px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: '500', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', color: 'var(--text-main)'}}>
                <div style={{display: 'flex', alignItems: 'flex-start', gap: '10px'}}>
                    <span style={{fontSize: '20px', lineHeight: '1', color: '#ef4444', display: 'inline-flex'}}><LineIcon name="shield-check"/></span>
                    <div>
                        <div style={{fontWeight: '700', color: '#ef4444', marginBottom: '2px'}}>
                            <span id="reviewSuspiciousTitle" data-i18n="bank_sync_guard_suspicious_title">{window.i18n ? window.i18n.t('bank_sync_guard_suspicious_title') || "Garde-fou d'intégrité activé" : "Garde-fou d'intégrité activé"}</span>
                        </div>
                        <div id="reviewSuspiciousText" style={{color: 'var(--text-muted)', fontSize: '12px', lineHeight: '1.4'}}>
                            {view.suspicious}
                        </div>
                    </div>
                </div>
                <div style={{display: 'flex', gap: '8px', flexShrink: '0'}}>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => bank.retryAccountSync()} style={{fontSize: '12px', padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px'}}>
                        <LineIcon name="arrows-clockwise"/> <span data-i18n="bank_sync_guard_retry">{window.i18n ? window.i18n.t('bank_sync_guard_retry') || 'Relancer le relevé' : 'Relancer le relevé'}</span>
                    </button>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => bank.dismissSuspiciousAlert()} style={{fontSize: '12px', padding: '5px 12px'}}>
                        <span data-i18n="bank_sync_guard_dismiss">{window.i18n ? window.i18n.t('bank_sync_guard_dismiss') || 'Ignorer' : 'Ignorer'}</span>
                    </button>
                </div>
            </div>
            <div id="reviewStatementBanner" style={{display:view.statement ? 'flex' : 'none', margin: '10px 24px 0 24px', padding: '10px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: '500', alignItems: 'center', justifyContent: 'space-between', gap: '10px', background: 'rgba(var(--accent-rgb),  0.08)', border: '1px solid rgba(var(--accent-rgb),  0.25)', color: 'var(--text-main)'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <span style={{fontSize: '16px', display: 'inline-flex', color: 'var(--accent)'}}><LineIcon name="clipboard-text"/></span>
                    <span id="reviewStatementBannerText" data-i18n="bank_sync_statement_banner_info">{window.i18n ? window.i18n.t('bank_sync_statement_banner_info') || 'Mode Consultation : Visualisation intégrale du dernier relevé bancaire synchronisé.' : 'Mode Consultation : Visualisation intégrale du dernier relevé bancaire synchronisé.'}</span>
                </div>
                <div id="reviewStatementStatsBadges" style={{display: 'flex', gap: '8px', alignItems: 'center'}}>{view.stats && [
                    ['Total',view.stats.total],
                    [t('bank_sync_filter_auto_reconciled'),view.stats.reconciled],
                    [t('bank_sync_filter_auto_committed'),view.stats.committed],
                    [t('bank_sync_filter_pending'),view.stats.pending],
                ].filter(([,value],index)=>index===0 || value).map(([label,value])=>
                    <span key={label} className="badge" style={{background:'rgba(255,255,255,.08)',fontSize:12,padding:'2px 7px',borderRadius:6}}>{label} : <strong>{value}</strong></span>)}</div>
            </div>
            <div id="reviewAiStatusBanner" style={{display:view.aiBanner ? 'flex' : 'none',
                background:view.aiBanner?.complete ? 'rgba(16,185,129,.12)' : 'rgba(236,72,153,.12)',
                border:view.aiBanner?.complete ? '1px solid rgba(16,185,129,.35)' : '1px solid rgba(236,72,153,.35)',
                color:view.aiBanner?.complete ? '#10b981' : '#ec4899', margin: '0 0 10px 0', padding: '9px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: '600', alignItems: 'center', justifyContent: 'space-between', gap: '10px', transition: 'all 0.3s ease'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <span id="reviewAiStatusIcon" style={{display:'inline-flex'}}><LineIcon name={view.aiBanner?.complete ? 'sparkle' : 'brain'}/></span>
                    <span id="reviewAiStatusText">{view.aiBanner?.text}</span>
                </div>
                <div id="reviewAiSpinner" className="spinner-border spinner-border-sm" style={{display:view.aiBanner?.complete ? 'none' : 'inline-block',width: '14px', height: '14px', border: '2px solid currentColor', borderRightColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite'}}></div>
            </div>
            <div className="review-table-container">
                <table className="review-table">
                    <thead className="review-thead">
                        <tr>
                            <th className="review-th-check">
                                <input type="checkbox" id="syncCheckAll" ref={desktop} {...master} title={window.i18n ? window.i18n.t('bank_sync_check_all_tooltip') || 'Tout cocher / Tout décocher' : 'Tout cocher / Tout décocher'} style={{cursor: 'pointer', transform: 'scale(1.15)'}} />
                            </th>
                            <th className="review-th-date" data-i18n="bank_sync_th_date">{window.i18n.t('bank_sync_th_date')}</th>
                            <th className="review-th-desc" data-i18n="bank_sync_th_description">{window.i18n.t('bank_sync_th_description')}</th>
                            <th className="review-th-cat" data-i18n="bank_sync_th_category">{window.i18n.t('bank_sync_th_category')}</th>
                            <th className="review-th-amount" data-i18n="bank_sync_th_amount">{window.i18n.t('bank_sync_th_amount')}</th>
                            <th className="review-th-status" data-i18n="bank_sync_th_status">{window.i18n.t('bank_sync_th_status')}</th>
                            <th className="review-th-action" data-i18n="bank_sync_th_action">{window.i18n.t('bank_sync_th_action')}</th>
                        </tr>
                    </thead>
                    <tbody id="bankSyncReviewBody" className="review-tbody">
                        {view.table?.empty ? <tr><td colSpan={view.table.empty.columns} style={{textAlign:'center',padding:40,color:'var(--text-muted)'}}>{view.table.empty.text}</td></tr>
                            : view.table?.rows.map(tx=><ReviewRow key={view.table!.props.index+'-'+tx.csv_id} tx={tx} {...view.table!.props}/>)}
                    </tbody>
                </table>
            </div>
            <div className="review-modal-footer">
                <div id="reviewSummaryBox" className="review-summary-box">{view.summary && <ReviewSummary {...view.summary}/>}</div>
                <div className="review-footer-buttons" style={{display: 'flex', alignItems: 'center', gap: '10px', width: '100%', justifyContent: 'flex-end'}}>
                    <button className="btn btn-secondary review-btn-purge" onClick={() => bank.purgePendingAndClose()} style={{color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)', fontSize: '12px', marginRight: 'auto', padding: '6px 12px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px', background: 'rgba(239, 68, 68, 0.08)'}} title={window.i18n ? window.i18n.t('bank_sync_purge_tooltip') || 'Vider le sas et supprimer toutes les suggestions en attente' : 'Vider le sas et supprimer toutes les suggestions en attente'}>
                        <LineIcon name="trash"/> <span data-i18n="bank_sync_purge_btn">{window.i18n ? window.i18n.t('bank_sync_purge_btn') || 'Vider le sas' : 'Vider le sas'}</span>
                    </button>
                    <button className="btn btn-secondary review-btn-cancel" onClick={() => bank.closeReviewModal()} data-i18n="bank_sync_btn_cancel">
                        {t(view.statement ? 'btn_close' : 'bank_sync_btn_cancel')}
                    </button>
                    <button className="btn btn-primary review-btn-commit" id="btnCommitSync" style={{display:view.statement ? 'none' : 'inline-flex'}} onClick={() => bank.commitSync()} data-i18n="bank_sync_btn_commit">
                        {t(view.csv ? 'btn_validate_save' : 'bank_sync_btn_commit')}
                    </button>
                </div>
            </div>
        </div>
        </BankDialogFrame>
    </>;
}
