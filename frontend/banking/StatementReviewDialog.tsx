import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';

export function StatementReviewDialog({bank, aiEnabled}: BankDialogProps) {
    return <>
        <BankDialogFrame id="bankSyncReviewModal" level={10060} opacity={0.75} className="review-modal-overlay">
            <datalist id="bankSyncDescList"></datalist>
        <div className="review-modal-card">
            <div className="review-modal-header">
                <div>
                    <h3 id="reviewModalTitle" className="review-modal-title">
                        <span id="reviewModalIcon">📥</span> <span id="reviewModalTitleText" data-i18n="bank_sync_review_title">{window.i18n.t('bank_sync_review_title')}</span>
                    </h3>
                    <p id="reviewModalSubtitle" className="review-modal-subtitle" data-i18n="bank_sync_review_subtitle">
                        {window.i18n.t('bank_sync_review_subtitle')}
                    </p>
                </div>
                <button className="review-modal-close" onClick={() => bank.closeReviewModal()}>&times;</button>
            </div>
            <div id="reviewCsvBar" className="review-csv-bar" style={{display: 'none'}}>
                <div className="review-csv-inner">
                    <div className="review-csv-acc-wrap">
                        <label className="review-csv-acc-label" data-i18n="label_link_account">Lier au compte :</label>
                        <select id="reviewCsvAccountSelect" className="inline-input review-csv-select" onChange={() => bank.onCsvAccountChanged()}>
                            <option value="" data-i18n="opt_no_account">-- Aucun compte sélectionné --</option>
                        </select>
                    </div>
                    <div id="reviewCsvAlertBox" className="review-csv-alert-box" style={{display: 'none'}}></div>
                    <div id="reviewCsvBalanceBadge" style={{display: 'none', fontSize: '12px'}}></div>
                </div>
            </div>
            <div id="reviewModeBar" className="review-mode-bar">
                <button type="button" id="btnReviewModePending" className="review-mode-tab active" onClick={() => bank.switchReviewMode('pending')}>
                    <span>⚡</span> <span id="lblReviewModePending" data-i18n="bank_sync_mode_pending">{window.i18n ? window.i18n.t('bank_sync_mode_pending') || 'Opérations à traiter' : 'Opérations à traiter'}</span>
                    <span id="badgeReviewModePendingCount" className="badge" style={{background: 'var(--accent)', color: '#fff', padding: '1px 7px', borderRadius: '10px', fontSize: '12px'}}>0</span>
                </button>
                <button type="button" id="btnReviewModeStatement" className="review-mode-tab" onClick={() => bank.switchReviewMode('statement')}>
                    <span>📋</span> <span id="lblReviewModeStatement" data-i18n="bank_sync_mode_statement">{window.i18n ? window.i18n.t('bank_sync_mode_statement') || 'Dernier relevé synchronisé' : 'Dernier relevé synchronisé'}</span>
                    <span id="badgeReviewModeStatementCount" className="badge" style={{background: 'rgba(255,255,255,0.1)', color: 'var(--text-main)', padding: '1px 7px', borderRadius: '10px', fontSize: '12px'}}>0</span>
                </button>
                <div id="statementDateBadge" style={{display: 'none', marginLeft: 'auto', fontSize: '12px', color: 'var(--text-muted)', alignItems: 'center', gap: '5px'}}>
                    <span>🕒</span> <span id="statementDateText">--</span>
                </div>
            </div>
            <div className="review-modal-toolbar">
                <div id="reviewAccountTabs" className="review-account-tabs"></div>
                <div className="review-filter-container">
                    <div className="review-mobile-select-bar">
                        <label className="review-mobile-select-label" htmlFor="syncCheckAllMobile">
                            <input type="checkbox" id="syncCheckAllMobile" className="review-mobile-master-check" onChange={event => bank.toggleCheckAll(event.currentTarget.checked)} defaultChecked />
                            <span data-i18n="maintenance_convert_zeroed_select_all">{window.i18n ? window.i18n.t('maintenance_convert_zeroed_select_all') || 'Tout sélectionner' : 'Tout sélectionner'}</span>
                        </label>
                    </div>
                    <div className="review-filter-group">
                        <button className="btn btn-sm btn-secondary review-filter-pill" id="btnSyncCategorizeAllAI" onClick={() => bank.categorizeAllNewAI()} style={{display: aiEnabled ? 'inline-flex' : 'none'}} title={window.i18n.t('bank_categorize_ai_tooltip')}>
                            <span>✨</span> <span data-i18n="bank_categorize_all_ai">{window.i18n.t('bank_categorize_all_ai')}</span>
                        </button>
                        <span className="review-filter-label" id="lblReviewFilterLabel" data-i18n="bank_sync_filter_label">{window.i18n.t('bank_sync_filter_label')}</span>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterPending" onClick={() => bank.setReviewFilter('pending')}><span>⚡</span> <span data-i18n="bank_sync_filter_pending">{window.i18n ? window.i18n.t('bank_sync_filter_pending') || 'À traiter' : 'À traiter'}</span></button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterAll" onClick={() => bank.setReviewFilter('all')} data-i18n="bank_sync_filter_all">{window.i18n.t('bank_sync_filter_all')}</button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterAutoReconciled" onClick={() => bank.setReviewFilter('auto_reconciled')} style={{display: 'none'}}>🤖 <span data-i18n="bank_sync_filter_auto_reconciled">{window.i18n ? window.i18n.t('bank_sync_filter_auto_reconciled') || 'Auto-rapprochées' : 'Auto-rapprochées'}</span></button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterAutoCommitted" onClick={() => bank.setReviewFilter('auto_committed')} style={{display: 'none'}}>🤖 <span data-i18n="bank_sync_filter_auto_committed">{window.i18n ? window.i18n.t('bank_sync_filter_auto_committed') || 'Auto-enregistrées' : 'Auto-enregistrées'}</span></button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterAdd" onClick={() => bank.setReviewFilter('add')} data-i18n="bank_sync_filter_add">{window.i18n.t('bank_sync_filter_add')}</button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterReconcile" onClick={() => bank.setReviewFilter('reconcile')} data-i18n="bank_sync_filter_reconcile">{window.i18n.t('bank_sync_filter_reconcile')}</button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterComing" onClick={() => bank.setReviewFilter('coming')} data-i18n="bank_sync_filter_coming">⏳ {window.i18n.t('bank_sync_filter_coming')}</button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterAlreadyInDb" onClick={() => bank.setReviewFilter('already_in_db')} style={{display: 'none'}}>✅ <span data-i18n="bank_sync_filter_already_in_db">{window.i18n ? window.i18n.t('bank_sync_filter_already_in_db') || 'Déjà pointées' : 'Déjà pointées'}</span></button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncFilterIgnored" onClick={() => bank.setReviewFilter('ignored')} data-i18n="bank_sync_filter_ignored">{window.i18n.t('bank_sync_filter_ignored')}</button>
                        <button className="btn btn-sm review-filter-pill" id="btnSyncToggleScores" onClick={() => bank.toggleReviewScores()} title={window.i18n ? window.i18n.t('bank_sync_toggle_scores_tooltip') : 'Affiche le score de confiance du rapprochement automatique. Plus le score est élevé, plus la correspondance entre l\'opération bancaire et votre opération locale est fiable.'}>
                            <span>🎯</span> <span data-i18n="bank_sync_toggle_scores">{window.i18n ? window.i18n.t('bank_sync_toggle_scores') : 'Scores'}</span>
                        </button>
                    </div>
                </div>
            </div>
            <div id="reviewSuspiciousBanner" style={{display: 'none', margin: '10px 24px 0 24px', padding: '12px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: '500', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', color: 'var(--text-main)'}}>
                <div style={{display: 'flex', alignItems: 'flex-start', gap: '10px'}}>
                    <span style={{fontSize: '20px', lineHeight: '1'}}>🛡️</span>
                    <div>
                        <div style={{fontWeight: '700', color: '#ef4444', marginBottom: '2px'}}>
                            <span id="reviewSuspiciousTitle" data-i18n="bank_sync_guard_suspicious_title">{window.i18n ? window.i18n.t('bank_sync_guard_suspicious_title') || "Garde-fou d'intégrité activé" : "Garde-fou d'intégrité activé"}</span>
                        </div>
                        <div id="reviewSuspiciousText" style={{color: 'var(--text-muted)', fontSize: '12px', lineHeight: '1.4'}}>
                            {window.i18n ? window.i18n.t('bank_sync_guard_suspicious_desc') || "Aucune des opérations reçues ne correspond à l'historique récent de ce compte en base. Par sécurité, l'enregistrement automatique a été suspendu." : "Aucune des opérations reçues ne correspond à l'historique récent de ce compte en base. Par sécurité, l'enregistrement automatique a été suspendu."}
                        </div>
                    </div>
                </div>
                <div style={{display: 'flex', gap: '8px', flexShrink: '0'}}>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => bank.retryAccountSync()} style={{fontSize: '12px', padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px'}}>
                        <span>🔄</span> <span data-i18n="bank_sync_guard_retry">{window.i18n ? window.i18n.t('bank_sync_guard_retry') || 'Relancer le relevé' : 'Relancer le relevé'}</span>
                    </button>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => bank.dismissSuspiciousAlert()} style={{fontSize: '12px', padding: '5px 12px'}}>
                        <span data-i18n="bank_sync_guard_dismiss">{window.i18n ? window.i18n.t('bank_sync_guard_dismiss') || 'Ignorer' : 'Ignorer'}</span>
                    </button>
                </div>
            </div>
            <div id="reviewStatementBanner" style={{display: 'none', margin: '10px 24px 0 24px', padding: '10px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: '500', alignItems: 'center', justifyContent: 'space-between', gap: '10px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.25)', color: 'var(--text-main)'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <span style={{fontSize: '16px'}}>📋</span>
                    <span id="reviewStatementBannerText" data-i18n="bank_sync_statement_banner_info">{window.i18n ? window.i18n.t('bank_sync_statement_banner_info') || 'Mode Consultation : Visualisation intégrale du dernier relevé bancaire synchronisé.' : 'Mode Consultation : Visualisation intégrale du dernier relevé bancaire synchronisé.'}</span>
                </div>
                <div id="reviewStatementStatsBadges" style={{display: 'flex', gap: '8px', alignItems: 'center'}}></div>
            </div>
            <div id="reviewAiStatusBanner" style={{display: 'none', margin: '0 0 10px 0', padding: '9px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: '600', alignItems: 'center', justifyContent: 'space-between', gap: '10px', transition: 'all 0.3s ease'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <span id="reviewAiStatusIcon">🧠</span>
                    <span id="reviewAiStatusText">{window.i18n ? window.i18n.t('smart_review_ai_banner_processing') : 'Consultation de l\'IA locale (Ollama) en cours...'}</span>
                </div>
                <div id="reviewAiSpinner" className="spinner-border spinner-border-sm" style={{width: '14px', height: '14px', border: '2px solid currentColor', borderRightColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite'}}></div>
            </div>
            <div className="review-table-container">
                <table className="review-table">
                    <thead className="review-thead">
                        <tr>
                            <th className="review-th-check">
                                <input type="checkbox" id="syncCheckAll" onChange={event => bank.toggleCheckAll(event.currentTarget.checked)} defaultChecked title={window.i18n ? window.i18n.t('bank_sync_check_all_tooltip') || 'Tout cocher / Tout décocher' : 'Tout cocher / Tout décocher'} style={{cursor: 'pointer', transform: 'scale(1.15)'}} />
                            </th>
                            <th className="review-th-date" data-i18n="bank_sync_th_date">{window.i18n.t('bank_sync_th_date')}</th>
                            <th className="review-th-desc" data-i18n="bank_sync_th_description">{window.i18n.t('bank_sync_th_description')}</th>
                            <th className="review-th-cat" data-i18n="bank_sync_th_category">{window.i18n.t('bank_sync_th_category')}</th>
                            <th className="review-th-amount" data-i18n="bank_sync_th_amount">{window.i18n.t('bank_sync_th_amount')}</th>
                            <th className="review-th-status" data-i18n="bank_sync_th_status">{window.i18n.t('bank_sync_th_status')}</th>
                            <th className="review-th-action" data-i18n="bank_sync_th_action">{window.i18n.t('bank_sync_th_action')}</th>
                        </tr>
                    </thead>
                    <tbody id="bankSyncReviewBody" className="review-tbody"></tbody>
                </table>
            </div>
            <div className="review-modal-footer">
                <div id="reviewSummaryBox" className="review-summary-box"></div>
                <div className="review-footer-buttons" style={{display: 'flex', alignItems: 'center', gap: '10px', width: '100%', justifyContent: 'flex-end'}}>
                    <button className="btn btn-secondary review-btn-purge" onClick={() => bank.purgePendingAndClose()} style={{color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)', fontSize: '12px', marginRight: 'auto', padding: '6px 12px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px', background: 'rgba(239, 68, 68, 0.08)'}} title={window.i18n ? window.i18n.t('bank_sync_purge_tooltip') || 'Vider le sas et supprimer toutes les suggestions en attente' : 'Vider le sas et supprimer toutes les suggestions en attente'}>
                        <span>🗑️</span> <span data-i18n="bank_sync_purge_btn">{window.i18n ? window.i18n.t('bank_sync_purge_btn') || 'Vider le sas' : 'Vider le sas'}</span>
                    </button>
                    <button className="btn btn-secondary review-btn-cancel" onClick={() => bank.closeReviewModal()} data-i18n="bank_sync_btn_cancel">
                        {window.i18n.t('bank_sync_btn_cancel')}
                    </button>
                    <button className="btn btn-primary review-btn-commit" id="btnCommitSync" onClick={() => bank.commitSync()} data-i18n="bank_sync_btn_commit">
                        {window.i18n.t('bank_sync_btn_commit')}
                    </button>
                </div>
            </div>
        </div>
        </BankDialogFrame>
    </>;
}
