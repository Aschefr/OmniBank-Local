import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';

export function AdjustmentDialogs({bank}: BankDialogProps) {
    return <>
        <BankDialogFrame id="balanceAdjustModal" level={10200} opacity={0.7}>
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '95%', maxWidth: '580px', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden', display: 'flex', flexDirection: 'column'}}>
            <div className="modal-header">
                <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                    <div className="modal-header-icon-badge">⚖️</div>
                    <div className="modal-header-info">
                        <h3 id="balanceAdjustModalTitle" className="modal-header-title" data-i18n="modal_adjust_balance_title">{window.i18n?.t('modal_adjust_balance_title', 'Ajustement du solde du compte') ?? 'Ajustement du solde du compte'}</h3>
                        <div className="modal-header-desc">Régularisation ou modification du solde initial</div>
                    </div>
                </div>
                <button type="button" className="modal-close-btn" onClick={() => bank.closeBalanceAdjustModal()} aria-label="Fermer" title="Fermer">✕</button>
            </div>
            <div style={{padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '16px'}}>
                <div id="balanceAdjustModalHeader" style={{background: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px 16px', fontSize: '13px', color: 'var(--text-muted)', lineHeight: '1.4'}}>
                </div>
                <div style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
                    <div style={{background: 'var(--bg-surface, var(--bg-base))', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px', transition: 'border-color 0.2s'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <div style={{fontWeight: '700', fontSize: '14px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <span>🎯</span> <span data-i18n="modal_adjust_opt_initial_title">{window.i18n?.t('modal_adjust_opt_initial_title', 'Ajuster le solde initial (Recommandé)') ?? 'Ajuster le solde initial (Recommandé)'}</span>
                            </div>
                            <span className="badge" data-i18n="modal_adjust_badge_no_entry" style={{background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontWeight: '700', fontSize: '12px', padding: '2px 6px', borderRadius: '4px'}}>{window.i18n?.t('modal_adjust_badge_no_entry', 'Sans écriture') ?? 'Sans écriture'}</span>
                        </div>
                        <p data-i18n="modal_adjust_opt_initial_desc" style={{margin: '0', fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.4'}}>
                            {window.i18n?.t('modal_adjust_opt_initial_desc', 'Ajuste le solde de départ du compte sans créer d\'opération fictive ni fausser vos graphiques de dépenses et budgets.') ?? 'Ajuste le solde de départ du compte sans créer d\'opération fictive ni fausser vos graphiques de dépenses et budgets.'}
                        </p>
                        <button id="btnAdjustInitialBalance" className="btn btn-primary" onClick={() => bank.submitBalanceAdjustment('initial_balance')} style={{alignSelf: 'flex-start', marginTop: '4px', fontSize: '12px', fontWeight: '700', padding: '6px 14px', borderRadius: '6px'}}>
                            🎯 Ajuster le solde initial
                        </button>
                    </div>
                    <div style={{background: 'var(--bg-surface, var(--bg-base))', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <div style={{fontWeight: '700', fontSize: '14px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <span>📝</span> <span data-i18n="modal_adjust_opt_tx_title">{window.i18n?.t('modal_adjust_opt_tx_title', 'Créer une écriture d\'intérêts ou régularisation') ?? 'Créer une écriture d\'intérêts ou régularisation'}</span>
                            </div>
                            <span className="badge" data-i18n="modal_adjust_badge_recorded" style={{background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1', fontWeight: '700', fontSize: '12px', padding: '2px 6px', borderRadius: '4px'}}>{window.i18n?.t('modal_adjust_badge_recorded', 'Comptabilisé') ?? 'Comptabilisé'}</span>
                        </div>
                        <p data-i18n="modal_adjust_opt_tx_desc" style={{margin: '0', fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.4'}}>
                            {window.i18n?.t('modal_adjust_opt_tx_desc', 'Enregistre une opération rapprochée du montant exact (idéal pour les intérêts annuels de livrets d\'épargne ou frais bancaires).') ?? 'Enregistre une opération rapprochée du montant exact (idéal pour les intérêts annuels de livrets d\'épargne ou frais bancaires).'}
                        </p>
                        <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '2px'}}>
                            <div>
                                <label data-i18n="modal_adjust_tx_label" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '4px'}}>
                                    {window.i18n?.t('modal_adjust_tx_label', 'Libellé de l\'opération') ?? 'Libellé de l\'opération'}
                                </label>
                                <input type="text" id="balanceAdjustTxDesc" className="input-styled" style={{width: '100%', fontSize: '12px', padding: '5px 8px', borderRadius: '6px'}} />
                            </div>
                            <div>
                                <label data-i18n="modal_adjust_tx_cat" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '4px'}}>
                                    {window.i18n?.t('modal_adjust_tx_cat', 'Catégorie') ?? 'Catégorie'}
                                </label>
                                <select id="balanceAdjustTxCategory" className="input-styled" style={{width: '100%', fontSize: '12px', padding: '5px 8px', borderRadius: '6px'}}>
                                </select>
                            </div>
                        </div>
                        <button id="btnAdjustCreateTx" className="btn btn-secondary" onClick={() => bank.submitBalanceAdjustment('transaction')} style={{alignSelf: 'flex-start', marginTop: '4px', fontSize: '12px', fontWeight: '700', padding: '6px 14px', borderRadius: '6px'}}>
                            📝 Créer l'opération rapprochée
                        </button>
                    </div>
                </div>
            </div>
        </div>
        </BankDialogFrame>
        <BankDialogFrame id="linkGhostModal" level={10250} opacity={0.75}>
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '95%', maxWidth: '680px', maxHeight: '90vh', boxShadow: '0 25px 50px rgba(0,0,0,0.5)', overflow: 'hidden', display: 'flex', flexDirection: 'column'}}>
            <div className="modal-header">
                <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                    <div className="modal-header-icon-badge">🔗</div>
                    <div className="modal-header-info">
                        <h3 className="modal-header-title" data-i18n="ghost_link_modal_title">{window.i18n?.t('ghost_link_modal_title', 'Lier l\'opération en ligne à la base de données') ?? 'Lier l\'opération en ligne à la base de données'}</h3>
                        <div className="modal-header-desc">Rapprochement manuel avec une opération existante</div>
                    </div>
                </div>
                <button type="button" className="modal-close-btn" onClick={() => bank.closeLinkGhostModal()} aria-label="Fermer" title="Fermer">✕</button>
            </div>
            <div style={{padding: '18px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px'}}>
                <div id="linkGhostSourceSummary" style={{background: 'rgba(245, 158, 11, 0.08)', border: '1px dashed rgba(245, 158, 11, 0.35)', borderRadius: '12px', padding: '12px 16px'}}>
                </div>
                <div>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px'}}>
                        <label style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="ghost_link_search_label">
                            {window.i18n?.t('ghost_link_search_label', 'Rechercher une opération existante') ?? 'Rechercher une opération existante'}
                        </label>
                        <label style={{display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer'}}>
                            <input type="checkbox" id="linkGhostUnrecOnly" defaultChecked onChange={() => bank.onLinkGhostSearchInput()} />
                            <span data-i18n="ghost_link_search_unrec_only">{window.i18n?.t('ghost_link_search_unrec_only', 'Non rapprochées uniquement') ?? 'Non rapprochées uniquement'}</span>
                        </label>
                    </div>
                    <div style={{position: 'relative'}}>
                        <input type="text" id="linkGhostSearchInput" className="input-styled" style={{width: '100%', fontSize: '13px', padding: '8px 12px 8px 34px', borderRadius: '8px'}} placeholder={window.i18n?.t('ghost_link_search_placeholder', 'Rechercher par libellé, catégorie ou montant (ex: 45.50)...') ?? 'Rechercher par libellé, catégorie ou montant (ex: 45.50)...'} onInput={() => bank.onLinkGhostSearchInput()} />
                        <span style={{position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '14px', opacity: '0.5'}}>🔍</span>
                    </div>
                </div>
                <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                    <span style={{fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px'}} data-i18n="ghost_link_select_hint">
                        {window.i18n?.t('ghost_link_select_hint', 'Sélectionnez une opération ci-dessous pour la lier :') ?? 'Sélectionnez une opération ci-dessous pour la lier :'}
                    </span>
                    <div id="linkGhostResultsList" style={{maxHeight: '180px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px', background: 'var(--bg-base)', padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px'}}>
                    </div>
                </div>
                <div id="linkGhostResolutionPanel" style={{display: 'none', background: 'var(--bg-surface, var(--bg-base))', border: '1px solid var(--accent, #6366f1)', borderRadius: '12px', padding: '14px 16px', flexDirection: 'column', gap: '14px'}}>
                    <div>
                        <div style={{fontWeight: '700', fontSize: '13.5px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px'}}>
                            <span>⚖️</span> <span data-i18n="ghost_link_resolution_title">{window.i18n?.t('ghost_link_resolution_title', 'Résolution des champs avant liaison') ?? 'Résolution des champs avant liaison'}</span>
                        </div>
                        <div style={{fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px'}} data-i18n="ghost_link_resolution_subtitle">
                            {window.i18n?.t('ghost_link_resolution_subtitle', 'Choisissez quelle valeur conserver pour chaque champ ou modifiez-la manuellement :') ?? 'Choisissez quelle valeur conserver pour chaque champ ou modifiez-la manuellement :'}
                        </div>
                    </div>
                    <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <label style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="ghost_link_field_desc">{window.i18n?.t('ghost_link_field_desc', 'Libellé') ?? 'Libellé'}</label>
                            <div style={{display: 'flex', gap: '4px'}}>
                                <button type="button" className="btn btn-xs" id="linkPillDescDb" onClick={() => bank.setLinkFieldSource('desc', 'db')}>{window.i18n?.t('ghost_link_source_db', 'OmniBank') ?? 'OmniBank'}</button>
                                <button type="button" className="btn btn-xs" id="linkPillDescOnline" onClick={() => bank.setLinkFieldSource('desc', 'online')}>{window.i18n?.t('ghost_link_source_online', 'En ligne') ?? 'En ligne'}</button>
                            </div>
                        </div>
                        <input type="text" id="linkFinalDesc" className="input-styled" style={{width: '100%', fontSize: '12px', padding: '6px 10px', borderRadius: '6px'}} />
                        <div id="linkDescOriginalHint" style={{fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px'}}></div>
                    </div>
                    <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <label style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="ghost_link_field_amount">{window.i18n?.t('ghost_link_field_amount', 'Montant') ?? 'Montant'}</label>
                            <div style={{display: 'flex', gap: '4px'}}>
                                <button type="button" className="btn btn-xs" id="linkPillAmountDb" onClick={() => bank.setLinkFieldSource('amount', 'db')}>{window.i18n?.t('ghost_link_source_db', 'OmniBank') ?? 'OmniBank'}</button>
                                <button type="button" className="btn btn-xs" id="linkPillAmountOnline" onClick={() => bank.setLinkFieldSource('amount', 'online')}>{window.i18n?.t('ghost_link_source_online', 'En ligne') ?? 'En ligne'}</button>
                            </div>
                        </div>
                        <div style={{display: 'flex', alignItems: 'center', gap: '6px'}}>
                            <input type="number" step="0.01" id="linkFinalAmount" className="input-styled" style={{flex: '1', fontSize: '12px', padding: '6px 10px', borderRadius: '6px'}} />
                            <span style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)'}}>€</span>
                        </div>
                    </div>
                    <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <label style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="ghost_link_field_category">{window.i18n?.t('ghost_link_field_category', 'Catégorie') ?? 'Catégorie'}</label>
                            <div style={{display: 'flex', gap: '4px'}}>
                                <button type="button" className="btn btn-xs" id="linkPillCatDb" onClick={() => bank.setLinkFieldSource('cat', 'db')}>{window.i18n?.t('ghost_link_source_db', 'OmniBank') ?? 'OmniBank'}</button>
                                <button type="button" className="btn btn-xs" id="linkPillCatOnline" onClick={() => bank.setLinkFieldSource('cat', 'online')}>{window.i18n?.t('ghost_link_source_online', 'En ligne') ?? 'En ligne'}</button>
                            </div>
                        </div>
                        <select id="linkFinalCategory" className="input-styled" style={{width: '100%', fontSize: '12px', padding: '6px 10px', borderRadius: '6px'}}>
                        </select>
                    </div>
                    <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                        <label style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="ghost_link_field_recon_date">{window.i18n?.t('ghost_link_field_recon_date', 'Date de pointage') ?? 'Date de pointage'}</label>
                        <input type="date" id="linkFinalReconDate" className="input-styled" style={{width: '100%', fontSize: '12px', padding: '6px 10px', borderRadius: '6px'}} />
                    </div>
                </div>
            </div>
            <div className="modal-footer-pinned">
                <button type="button" className="btn btn-secondary" onClick={() => bank.closeLinkGhostModal()} data-i18n="bank_sync_btn_cancel">
                    {window.i18n?.t('bank_sync_btn_cancel', 'Annuler') ?? 'Annuler'}
                </button>
                <button type="button" id="btnSubmitLinkGhost" className="btn btn-primary" onClick={() => bank.submitGhostLink()} disabled>
                    <span data-i18n="ghost_link_submit_btn">{window.i18n?.t('ghost_link_submit_btn', '🔗 Lier et pointer l\'opération') ?? '🔗 Lier et pointer l\'opération'}</span>
                </button>
            </div>
        </div>
        </BankDialogFrame>
    </>;
}
