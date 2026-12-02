import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';

export function ConnectionDialogs({bank}: BankDialogProps) {
    return <>
        <BankDialogFrame id="addBankModal" level={10000} opacity={0.65}>
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '95%', maxWidth: '650px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 40px rgba(0,0,0,0.4)', overflow: 'hidden'}}>
            <div className="modal-header">
                <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                    <div className="modal-header-icon-badge">🏦</div>
                    <div className="modal-header-info">
                        <h3 id="addBankModalHeaderTitle" className="modal-header-title" data-i18n="bank_link_modal_title">{window.i18n.t('bank_link_modal_title') || window.i18n.t('bank_sync_modal_title')}</h3>
                        <div className="modal-header-desc" data-i18n="bank_link_choose_method_desc">Ajouter un établissement ou relevé</div>
                    </div>
                </div>
                <button type="button" className="modal-close-btn" onClick={() => bank.closeAddModal()} aria-label="Fermer" title="Fermer">✕</button>
            </div>
            <div id="addBankModalBody" style={{padding: '24px', overflowY: 'auto', flex: '1'}}>
                <div id="stepChooseMethod">
                    <p style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0'}} data-i18n="bank_link_choose_method_title">
                        {window.i18n.t('bank_link_choose_method_title') || 'Choisissez comment alimenter vos comptes OmniBank :'}
                    </p>
                    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px'}}>
                        <div onClick={() => bank.chooseAddMethod('online')} style={{background: 'var(--bg-card)', border: '2px solid var(--border-color)', borderRadius: '12px', padding: '18px', cursor: 'pointer', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between'}} onMouseOver={event => { event.currentTarget.style.borderColor='var(--accent)'; event.currentTarget.style.transform='translateY(-2px)'; }} onMouseOut={event => { event.currentTarget.style.borderColor='var(--border-color)'; event.currentTarget.style.transform='none'; }}>
                            <div>
                                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px'}}>
                                    <span style={{fontSize: '28px'}}>⚡</span>
                                    <span style={{fontSize: '12px', fontWeight: '700', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '20px', padding: '2px 8px'}} data-i18n="bank_link_method_online_badge">
                                        {window.i18n.t('bank_link_method_online_badge') || 'Automatique & Quotidien'}
                                    </span>
                                </div>
                                <h4 style={{margin: '0 0 8px 0', fontSize: '14px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="bank_link_method_online_title">
                                    {window.i18n.t('bank_link_method_online_title') || 'Synchronisation en ligne (Woob)'}
                                </h4>
                                <p style={{fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.4', margin: '0'}} data-i18n="bank_link_method_online_desc">
                                    {window.i18n.t('bank_link_method_online_desc') || 'Connexion directe automatisée avec vos identifiants chiffrés localement dans votre coffre-fort.'}
                                </p>
                            </div>
                            <div style={{marginTop: '16px', fontSize: '13px', fontWeight: '600', color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <span data-i18n="btn_continue">{window.i18n.t('btn_continue') || 'Continuer'}</span> <span>&rarr;</span>
                            </div>
                        </div>
                        <div onClick={() => bank.chooseAddMethod('file')} style={{background: 'var(--bg-card)', border: '2px solid var(--border-color)', borderRadius: '12px', padding: '18px', cursor: 'pointer', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between'}} onMouseOver={event => { event.currentTarget.style.borderColor='var(--accent)'; event.currentTarget.style.transform='translateY(-2px)'; }} onMouseOut={event => { event.currentTarget.style.borderColor='var(--border-color)'; event.currentTarget.style.transform='none'; }}>
                            <div>
                                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px'}}>
                                    <span style={{fontSize: '28px'}}>📄</span>
                                    <span style={{fontSize: '12px', fontWeight: '700', background: 'rgba(99, 102, 241, 0.15)', color: 'var(--accent)', border: '1px solid rgba(99, 102, 241, 0.3)', borderRadius: '20px', padding: '2px 8px'}} data-i18n="bank_link_method_file_badge">
                                        {window.i18n.t('bank_link_method_file_badge') || '100% Privé & Manuel'}
                                    </span>
                                </div>
                                <h4 style={{margin: '0 0 8px 0', fontSize: '14px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="bank_link_method_file_title">
                                    {window.i18n.t('bank_link_method_file_title') || 'Import de relevés (Excel / CSV)'}
                                </h4>
                                <p style={{fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.4', margin: '0'}} data-i18n="bank_link_method_file_desc">
                                    {window.i18n.t('bank_link_method_file_desc') || '100% hors-ligne, zéro identifiant requis. Déposez vos relevés périodiques (.xlsx, .xls, .csv).'}
                                </p>
                            </div>
                            <div style={{marginTop: '16px', fontSize: '13px', fontWeight: '600', color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <span>{window.i18n.t('btn_import_statement') || 'Ouvrir l\'import'}</span> <span>&rarr;</span>
                            </div>
                        </div>
                    </div>
                </div>
                <div id="stepSelectBank" style={{display: 'none'}}>
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px'}}>
                        <label style={{fontWeight: '600', fontSize: '14px', margin: '0', color: 'var(--text-main)'}} data-i18n="bank_sync_select_bank">
                            {window.i18n.t('bank_sync_select_bank')}
                        </label>
                        <button className="btn btn-secondary" onClick={() => bank.backToMethodSelection()} style={{padding: '4px 10px', fontSize: '12px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px'}}>
                            ↩ <span data-i18n="bank_link_back_to_methods">{window.i18n.t('bank_link_back_to_methods') || 'Choisir une autre méthode'}</span>
                        </button>
                    </div>
                    <div style={{position: 'relative', marginBottom: '14px'}}>
                        <input type="text" id="bankSearchInput" className="input-styled" placeholder={window.i18n.t('bank_sync_search_placeholder')} style={{width: '100%', paddingLeft: '38px', borderRadius: '10px'}} onInput={event => bank.filterBackends(event.currentTarget.value)} />
                        <span style={{position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', opacity: '0.5'}}>🔍</span>
                    </div>
                    <div id="backendsGrid" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '10px', maxHeight: '240px', overflowY: 'auto', padding: '4px', border: '1px solid var(--border-color)', borderRadius: '12px', background: 'var(--bg-base)'}}></div>
                </div>
                <div id="stepCredentials" style={{display: 'none', marginTop: '10px'}}>
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px'}}>
                        <h4 style={{margin: '0', fontSize: '15px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="bank_sync_credentials_title">
                            2. Identifiants de connexion
                        </h4>
                        <button className="btn btn-secondary" onClick={() => bank.backToBankSelection()} style={{padding: '5px 12px', fontSize: '12px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px'}}>
                            ↩ Changer de banque
                        </button>
                    </div>
                    <div id="selectedBankBanner" style={{padding: '10px 14px', background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.25)', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: '600', color: 'var(--accent)'}}></div>
                    <div style={{marginBottom: '14px'}}>
                        <label style={{display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px', color: 'var(--text-main)'}} data-i18n="bank_sync_conn_label">
                            {window.i18n ? window.i18n.t('bank_sync_conn_label') : 'Nom de la connexion (ex: Mon Crédit Agricole)'}
                        </label>
                        <input type="text" id="connLabelInput" className="input-styled" placeholder={window.i18n ? window.i18n.t('bank_sync_conn_label_placeholder') : 'Ex: Mon Crédit Agricole'} />
                    </div>
                    <div id="dynamicFormFields" style={{display: 'flex', flexDirection: 'column', gap: '14px'}}></div>
                    <div id="masterPwSection" style={{marginTop: '20px', paddingTop: '18px', borderTop: '1px dashed var(--border-color)'}}>
                        <label style={{display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--text-main)', marginBottom: '4px'}} data-i18n="bank_sync_master_pw_title">
                            {window.i18n ? window.i18n.t('bank_sync_master_pw_title') : '🔐 3. Mot de passe maître (Chiffrement local)'}
                        </label>
                        <p style={{fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 8px 0', lineHeight: '1.4'}} data-i18n="bank_sync_master_pw_desc">
                            {window.i18n ? window.i18n.t('bank_sync_master_pw_desc') : 'Ce mot de passe sert à chiffrer vos identifiants sur votre machine (Fernet AES). Il ne quitte jamais votre appareil.'}
                        </p>
                        <input type="password" id="connMasterPwInput" className="input-styled" placeholder={window.i18n ? window.i18n.t('bank_sync_master_pw_field') : 'Entrez un mot de passe maître sécurisé'} autoComplete="new-password" />
                    </div>
                    <div id="addBankErrorMsg" style={{display: 'none', color: '#ef4444', fontSize: '13px', marginTop: '10px', padding: '8px 12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '8px'}}></div>
                </div>
            </div>
            <div className="modal-footer-pinned">
                <button type="button" className="btn btn-secondary" onClick={() => bank.closeAddModal()} data-i18n="bank_sync_cancel">
                    {window.i18n.t('bank_sync_cancel')}
                </button>
                <button type="button" id="btnSaveConnection" className="btn btn-primary" onClick={() => bank.saveConnection()} style={{display: 'none'}} data-i18n="bank_sync_save_btn">
                    {window.i18n.t('bank_sync_save_btn')}
                </button>
            </div>
        </div>
        </BankDialogFrame>
        <BankDialogFrame id="mappingModal" level={10000} opacity={0.65}>
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '95%', maxWidth: '700px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 40px rgba(0,0,0,0.4)', overflow: 'hidden'}}>
            <div className="modal-header">
                <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                    <div className="modal-header-icon-badge">🔗</div>
                    <div className="modal-header-info">
                        <h3 className="modal-header-title" data-i18n="bank_sync_mapping_title">{window.i18n.t('bank_sync_mapping_title')}</h3>
                        <div className="modal-header-desc" data-i18n="bank_sync_mapping_subtitle">Associer les comptes distants à vos comptes OmniBank</div>
                    </div>
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => bank.activeConnId != null && bank.openMappingModal(bank.activeConnId, true)} style={{fontSize: '12px', padding: '4px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px'}} title={window.i18n ? window.i18n.t('bank_sync_refresh_mapping_tooltip') : 'Actualiser la liste depuis votre banque'}>
                        <span>🔄</span> <span data-i18n="bank_sync_refresh_btn">{window.i18n ? window.i18n.t('bank_sync_refresh_btn') : 'Actualiser'}</span>
                    </button>
                    <button type="button" className="modal-close-btn" onClick={() => bank.closeMappingModal()} aria-label="Fermer" title="Fermer">✕</button>
                </div>
            </div>
            <div style={{padding: '20px 24px', overflowY: 'auto', flex: '1'}}>
                <p style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0'}} data-i18n="bank_sync_mapping_desc">
                    {window.i18n.t('bank_sync_mapping_desc')}
                </p>
                <div id="mappingRowsContainer" style={{display: 'flex', flexDirection: 'column', gap: '12px'}}></div>
            </div>
            <div className="modal-footer-pinned">
                <button type="button" className="btn btn-secondary" onClick={() => bank.closeMappingModal()} data-i18n="bank_sync_cancel">
                    {window.i18n.t('bank_sync_cancel')}
                </button>
                <button type="button" className="btn btn-primary" onClick={() => bank.saveMapping()} data-i18n="bank_sync_save_mapping_btn">
                    {window.i18n.t('bank_sync_save_mapping_btn')}
                </button>
            </div>
        </div>
        </BankDialogFrame>
    </>;
}
