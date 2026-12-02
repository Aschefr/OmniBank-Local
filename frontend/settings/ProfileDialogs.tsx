import type {ShellActions} from '../layout/shellActions';
import {setDisplay} from '../layout/shellActions';

export function ProfileDialogs({app, settings}: Pick<ShellActions, 'app' | 'settings'>) {
    return <>
        <div id="profilePinModal" className="modal-overlay" style={{display: 'none', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: '10000', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '16px', width: '340px', padding: '24px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.3)', textAlign: 'center', color: 'var(--text-main)'}}>
            <div style={{fontSize: '32px', marginBottom: '12px'}}>🔒</div>
            <h3 id="profilePinModalTitle" style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="profiles_pin_enter">Entrez le code PIN</h3>
            <p id="profilePinModalSub" style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0'}}>Veuillez déverrouiller ce profil.</p>
            <input type="password" id="profilePinInput" maxLength={10} placeholder="••••" style={{width: '100%', fontSize: '24px', letterSpacing: '8px', textAlign: 'center', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', marginBottom: '12px'}} onKeyDown={event => { if (event.key === 'Enter') app.submitProfilePin(); }} />
            <div id="profilePinError" style={{display: 'none', color: '#ef4444', fontSize: '12px', marginBottom: '12px'}} data-i18n="profiles_pin_wrong">Code PIN incorrect</div>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
                <button className="btn btn-secondary" style={{flex: '1'}} onClick={() => app.closeProfilePinModal()} data-i18n="btn_cancel">Annuler</button>
                <button className="btn btn-primary" style={{flex: '1'}} onClick={() => app.submitProfilePin()} data-i18n="btn_confirm">Valider</button>
            </div>
        </div>
    </div>
    <div id="masterProfileModal" className="modal-overlay" style={{display: 'none', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.15)', backdropFilter: 'none', zIndex: '10000', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '16px', width: '480px', maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3), 0 0 0 1px var(--accent-border)', color: 'var(--text-main)'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                <h3 id="masterProfileModalTitle" style={{margin: '0', fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)'}}>
                    <span id="masterProfileModalIcon">👤</span>
                    <span id="masterProfileModalTitleText" data-i18n="profiles_edit_modal_title">Paramètres du profil</span>
                </h3>
                <button onClick={() => settings.closeMasterProfileModal()} style={{background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '18px', cursor: 'pointer', padding: '4px'}}>✕</button>
            </div>
            <div id="masterProfileModalIntro" style={{fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5', background: 'var(--accent-subtle)', border: '1px solid var(--accent-border)', padding: '10px 12px', borderRadius: '8px', marginBottom: '16px'}} data-i18n="profiles_modal_intro">
                💡 Un profil maître est un espace de comptes indépendant. Il possède sa propre base de données locale, ses catégories et ses pièces jointes isolées sur cet appareil.
            </div>
            <div style={{marginBottom: '16px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_name_label">Nom du profil</label>
                <input type="text" id="masterProfileNameInput" placeholder="ex: Personnel, Association, Pro..." style={{width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '14px', outline: 'none'}} onKeyDown={event => { if (event.key === 'Enter') settings.submitMasterProfileModal(); }} />
            </div>
            <div style={{marginBottom: '16px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_icon_label">Icône / Emoji du profil</label>
                <div id="masterProfileIconSwatches" style={{display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '4px'}}>
                    <button type="button" className="profile-icon-swatch active" data-icon="👤" style={{fontSize: '16px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer'}}>👤</button>
                    <button type="button" className="profile-icon-swatch" data-icon="🏢" style={{fontSize: '16px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer'}}>🏢</button>
                    <button type="button" className="profile-icon-swatch" data-icon="🤝" style={{fontSize: '16px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer'}}>🤝</button>
                    <button type="button" className="profile-icon-swatch" data-icon="🏠" style={{fontSize: '16px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer'}}>🏠</button>
                    <button type="button" className="profile-icon-swatch" data-icon="✈️" style={{fontSize: '16px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer'}}>✈️</button>
                    <button type="button" className="profile-icon-swatch" data-icon="💼" style={{fontSize: '16px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer'}}>💼</button>
                    <button type="button" className="profile-icon-swatch" data-icon="💳" style={{fontSize: '16px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer'}}>💳</button>
                    <div style={{position: 'relative', display: 'flex', alignItems: 'center', gap: '4px'}}>
                        <input type="text" id="masterProfileCustomIconInput" maxLength={4} placeholder="Emoji..." style={{width: '64px', textAlign: 'center', padding: '6px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '14px'}} />
                        <button type="button" id="masterProfileEmojiPickerToggleBtn" title="Ouvrir le sélecteur d'emojis (ou utiliser Win + .)" style={{fontSize: '15px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.15s'}}>😊</button>
                        <div id="masterProfileEmojiPopover" style={{display: 'none', position: 'absolute', top: 'calc(100% + 6px)', right: '0', zIndex: '10050', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '10px', boxShadow: '0 15px 35px rgba(0,0,0,0.35)', width: '280px', maxHeight: '180px', overflowY: 'auto', overflowX: 'hidden', scrollbarWidth: 'thin', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px'}}>
                        </div>
                    </div>
                </div>
                <span style={{display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px'}} data-i18n="profiles_icon_hint">Sélectionnez une icône, tapez un emoji, ou utilisez le bouton 😊 (ou le raccourci Win + . / Cmd + Ctrl + Espace).</span>
                <input type="hidden" id="masterProfileIconInput" defaultValue="👤" />
            </div>
            <div style={{marginBottom: '18px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '8px'}} data-i18n="profiles_color_label">Couleur du profil</label>
                <div id="masterProfileColorSwatches" style={{display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap'}}>
                    <div className="profile-color-swatch active" data-color="#6366f1" style={{backgroundColor: '#6366f1', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid var(--text-main)'}}></div>
                    <div className="profile-color-swatch" data-color="#3b82f6" style={{backgroundColor: '#3b82f6', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid transparent'}}></div>
                    <div className="profile-color-swatch" data-color="#10b981" style={{backgroundColor: '#10b981', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid transparent'}}></div>
                    <div className="profile-color-swatch" data-color="#f59e0b" style={{backgroundColor: '#f59e0b', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid transparent'}}></div>
                    <div className="profile-color-swatch" data-color="#f43f5e" style={{backgroundColor: '#f43f5e', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid transparent'}}></div>
                    <div className="profile-color-swatch" data-color="#ec4899" style={{backgroundColor: '#ec4899', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid transparent'}}></div>
                    <div className="profile-color-swatch" data-color="#8b5cf6" style={{backgroundColor: '#8b5cf6', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid transparent'}}></div>
                    <div className="profile-color-swatch" data-color="#06b6d4" style={{backgroundColor: '#06b6d4', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid transparent'}}></div>
                    <div className="profile-color-swatch" data-color="#14b8a6" style={{backgroundColor: '#14b8a6', width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s', border: '2px solid transparent'}}></div>
                    <div style={{position: 'relative', width: '28px', height: '28px', borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--border-color)', cursor: 'pointer'}} title="Couleur personnalisée">
                        <input type="color" id="masterProfileCustomColorPicker" defaultValue="#6366f1" style={{position: 'absolute', top: '-5px', left: '-5px', width: '40px', height: '40px', border: 'none', cursor: 'pointer', background: 'none'}} />
                    </div>
                </div>
                <input type="hidden" id="masterProfileColorInput" defaultValue="#6366f1" />
            </div>
            <div className="mpf-grid2" style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px'}}>
                <div>
                    <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_currency_label">Devise principale</label>
                    <select id="masterProfileCurrencySelect" style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}}>
                        <option value="EUR">€ (EUR)</option>
                        <option value="USD">$ (USD)</option>
                        <option value="GBP">£ (GBP)</option>
                        <option value="CHF">CHF (Swiss Franc)</option>
                        <option value="CAD">$ (CAD)</option>
                    </select>
                </div>
                <div>
                    <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_date_format_label">Format de date</label>
                    <select id="masterProfileDateFormatSelect" style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}}>
                        <option value="DD/MM/YYYY" data-i18n="date_fmt_ddmmyyyy">JJ/MM/AAAA (31/12/2026)</option>
                        <option value="YYYY-MM-DD" data-i18n="date_fmt_yyyymmdd">AAAA-MM-JJ (2026-12-31)</option>
                        <option value="MM/DD/YYYY" data-i18n="date_fmt_mmddyyyy">MM/JJ/AAAA (12/31/2026)</option>
                    </select>
                </div>
            </div>
            <div style={{marginBottom: '18px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_pay_cycle_day_label">Jour de paie / Début de cycle par défaut</label>
                <input type="number" id="masterProfilePayCycleDayInput" min="1" max="31" defaultValue="28" style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}} />
            </div>
            <div id="masterProfileEditExtraSection" style={{display: 'none', borderTop: '1px solid var(--border-color)', paddingTop: '14px', marginBottom: '18px'}}>
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px'}}>
                    <div>
                        <div style={{fontSize: '12px', fontWeight: '600', color: 'var(--text-main)'}} data-i18n="profiles_pin_section_label">Protection par code PIN</div>
                        <div id="masterProfilePinStatusText" style={{fontSize: '11px', color: 'var(--text-muted)'}}>Gestion du code PIN de sécurité</div>
                    </div>
                    <div id="masterProfileInlinePinBtnGroup" style={{display: 'flex', gap: '8px'}}>
                    </div>
                </div>
                <div style={{display: 'flex', justifyContent: 'flex-end'}}>
                    <button type="button" id="masterProfileQuickExportBackupBtn" className="btn btn-secondary" style={{fontSize: '12px', padding: '6px 12px'}} onClick={() => settings.downloadCurrentProfileBackup()} data-i18n="profiles_backup_quick_export">
                        📦 Exporter la sauvegarde du profil
                    </button>
                </div>
            </div>
            <div id="masterProfilePinCreateSection" style={{marginBottom: '18px', borderTop: '1px solid var(--border-color)', paddingTop: '14px'}}>
                <label style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: 'var(--text-main)'}}>
                    <input type="checkbox" id="masterProfileEnablePinCheck" style={{accentColor: 'var(--accent)'}} onChange={event => setDisplay('masterProfilePinInputGroup', event.currentTarget.checked ? 'block' : 'none')} />
                    <span data-i18n="profiles_enable_pin_label">🔒 Protéger ce profil par un code PIN</span>
                </label>
                <div id="masterProfilePinInputGroup" style={{display: 'none', marginTop: '10px', paddingLeft: '24px'}}>
                    <input type="password" id="masterProfilePinCreateInput" maxLength={10} placeholder="PIN (4 chiffres min)" style={{width: '100%', fontSize: '16px', letterSpacing: '4px', textAlign: 'center', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} onKeyDown={event => { if (event.key === 'Enter') settings.submitMasterProfileModal(); }} />
                    <span style={{display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px'}} data-i18n="profiles_pin_create_hint">Ce code PIN sera demandé lors de chaque ouverture ou basculement vers ce profil.</span>
                </div>
            </div>
            <div id="masterProfileError" style={{display: 'none', color: '#ef4444', fontSize: '12px', marginBottom: '12px', background: 'rgba(239,68,68,0.1)', padding: '8px 12px', borderRadius: '6px'}}></div>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
                <button className="btn btn-secondary" onClick={() => settings.closeMasterProfileModal()} data-i18n="btn_cancel">Annuler</button>
                <button className="btn btn-primary" id="masterProfileSubmitBtn" onClick={() => settings.submitMasterProfileModal()} data-i18n="btn_confirm">Enregistrer</button>
            </div>
        </div>
    </div>
    <div id="masterProfilePinConfigModal" className="modal-overlay" style={{display: 'none', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: '10005', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '16px', width: '380px', maxWidth: '92vw', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', color: 'var(--text-main)'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'}}>
                <h3 id="masterProfilePinConfigTitle" style={{margin: '0', fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)'}}>
                    <span>🔒</span> <span id="masterProfilePinConfigTitleText">Code PIN de protection</span>
                </h3>
                <button onClick={() => settings.closePinConfigModal()} style={{background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '18px', cursor: 'pointer'}}>✕</button>
            </div>
            <div id="masterProfileCurrentPinGroup" style={{display: 'none', marginBottom: '14px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}}>Code PIN actuel</label>
                <input type="password" id="masterProfileCurrentPinInput" maxLength={10} placeholder="••••" style={{width: '100%', fontSize: '18px', letterSpacing: '4px', textAlign: 'center', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} onKeyDown={event => { if (event.key === 'Enter') settings.submitSavePin(); }} />
            </div>
            <div id="masterProfileNewPinGroup" style={{marginBottom: '14px'}}>
                <label id="masterProfileNewPinLabel" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}}>Nouveau code PIN (min 4 chiffres)</label>
                <input type="password" id="masterProfileNewPinInput" maxLength={10} placeholder="••••" style={{width: '100%', fontSize: '18px', letterSpacing: '4px', textAlign: 'center', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} onKeyDown={event => { if (event.key === 'Enter') settings.submitSavePin(); }} />
            </div>
            <div data-i18n="pin_info_html" style={{fontSize: '11.5px', lineHeight: '1.5', color: 'var(--text-muted)', background: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '10px 12px', marginBottom: '14px'}}><strong>Ce que protège le PIN :</strong> sans lui, l'application et le serveur refusent l'accès aux données de ce profil, sur tous les appareils. Après 5 erreurs, il faut attendre 5 minutes.<br /><strong>Code de récupération :</strong> affiché une seule fois à chaque nouveau PIN. Notez-le : il permet de réinitialiser un PIN oublié et de restaurer ce profil sur une autre machine.<br /><strong>Limite :</strong> le PIN protège l'accès par l'application, pas les fichiers sur le disque du serveur.</div>
            <div id="masterProfilePinConfigError" style={{display: 'none', color: '#ef4444', fontSize: '12px', marginBottom: '12px', background: 'rgba(239,68,68,0.1)', padding: '8px 12px', borderRadius: '6px'}}></div>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px'}}>
                <button className="btn btn-danger" id="masterProfileRemovePinBtn" style={{display: 'none', fontSize: '12px', padding: '6px 12px'}} onClick={() => settings.submitRemovePin()}>Supprimer PIN</button>
                <div style={{display: 'flex', gap: '10px', marginLeft: 'auto'}}>
                    <button className="btn btn-secondary" onClick={() => settings.closePinConfigModal()} data-i18n="btn_cancel">Annuler</button>
                    <button className="btn btn-primary" onClick={() => settings.submitSavePin()} data-i18n="btn_save">Enregistrer</button>
                </div>
            </div>
        </div>
    </div>
    <div id="masterProfileDeleteModal" className="modal-overlay" style={{display: 'none', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: '10005', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '16px', width: '400px', maxWidth: '92vw', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', textAlign: 'center', color: 'var(--text-main)'}}>
            <div style={{fontSize: '36px', marginBottom: '12px'}}>⚠️</div>
            <h3 style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '700', color: 'var(--text-main)'}}>Supprimer le profil ?</h3>
            <p id="masterProfileDeleteSub" style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0', lineHeight: '1.5'}}>Voulez-vous vraiment supprimer définitivement ce profil et toutes ses données ? Cette action est irréversible.</p>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
                <button className="btn btn-secondary" style={{flex: '1'}} onClick={() => setDisplay('masterProfileDeleteModal', 'none')} data-i18n="btn_cancel">Annuler</button>
                <button className="btn btn-danger" style={{flex: '1'}} onClick={() => settings.submitDeleteProfile()} data-i18n="btn_confirm">Supprimer</button>
            </div>
        </div>
    </div>
    </>;
}
