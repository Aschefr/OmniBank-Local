import {LineIcon} from '../layout/LineIcon';
import {Icon as WizardIcon} from '../autopilot/AutomationSettings';
export {WizardIcon};
import {useState} from 'react';
import {ShortPinHint} from '../common/ShortPinHint';

export interface SecurityDraft {name:string; pinEnabled:boolean; pin:string; pinConfirm:string; autoBackup:boolean}
export interface PayDraft {day:string; amount:string; isBimonthly:boolean; day2:string}
interface StepActions {
    _nav(direction:number):void;
    _saveProfileSecurity(draft:SecurityDraft):void;
    _savePayDay(draft:PayDraft):void;
}
interface Common {actions:StepActions; t(key:string):string}
export function ProfileSecurity({actions, t, profileName, hasPin = false, autoBackup = true}: Common & {profileName:string; hasPin?:boolean; autoBackup?:boolean}) {
    const [draft, setDraft] = useState<SecurityDraft>({name:profileName || 'Finances Personnelles', pinEnabled:hasPin, pin:'', pinConfirm:'', autoBackup});
    return (
        <div className="wizard-step-content">
                <h2 className="wizard-step-title"><WizardIcon name="lock-simple" size={22}/> {t('wizard_profile_title') || 'Profil Maître & Sécurité'}</h2>
                <p className="wizard-step-desc">{t('wizard_profile_desc') || 'Nommez votre espace et protégez vos données financières locales.'}</p>
                <div className="wizard-profile-card">
                    <div className="wizard-form-field">
                        <label htmlFor="wizProfileName" style={{fontSize: '11.5px', fontWeight: '700', color: 'var(--text-muted)'}}>
                            {t('wizard_profile_name_label') || 'Nom du profil maître'}
                        </label>
                        <input type="text" id="wizProfileName" className="wizard-input" value={draft.name} onChange={e => setDraft({...draft,name:e.currentTarget.value})} placeholder={t('wizard_profile_name_ph') || 'ex: Finances Personnelles, Foyer...'} />
                    </div>
                </div>
                <div className="wizard-profile-card">
                    <label className="wizard-ai-toggle-row">
                        <span style={{fontWeight: '600', fontSize: '13.5px'}}><WizardIcon name="key" size={15}/> {t('wizard_profile_pin_enable') || 'Protéger ce profil par un code PIN'}</span>
                        <div className="wizard-toggle">
                            <input type="checkbox" id="wizPinToggle" checked={draft.pinEnabled} disabled={hasPin} onChange={e => setDraft({...draft,pinEnabled:e.currentTarget.checked})} />
                            <span className="wizard-toggle-slider"></span>
                        </div>
                    </label>
                    {hasPin && <p className="wizard-pin-saved" role="status"><LineIcon name="check-circle"/> {t('wizard_profile_pin_already_set')}</p>}
                    <div id="wizPinContainer" style={{display: draft.pinEnabled && !hasPin ? 'block' : 'none', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-color)'}}>
                        <div className="wizard-pin-inputs">
                            <div className="wizard-pin-field">
                                <label htmlFor="wizPinInput">{t('wizard_profile_pin_label') || 'Code PIN (4 à 6 chiffres)'}</label>
                                <input type="password" id="wizPinInput" value={draft.pin} onChange={e => setDraft({...draft,pin:e.currentTarget.value})} className="wizard-input" maxLength={6} placeholder="••••" style={{textAlign: 'center', letterSpacing: '4px', fontSize: '16px'}} />
                            </div>
                            <div className="wizard-pin-field">
                                <label htmlFor="wizPinConfirmInput">{t('wizard_profile_pin_confirm_label') || 'Confirmer le code PIN'}</label>
                                <input type="password" id="wizPinConfirmInput" value={draft.pinConfirm} onChange={e => setDraft({...draft,pinConfirm:e.currentTarget.value})} className="wizard-input" maxLength={6} placeholder="••••" style={{textAlign: 'center', letterSpacing: '4px', fontSize: '16px'}} />
                            </div>
                        </div>
                        <ShortPinHint pin={draft.pin} t={t} id="wizShortPinHint"/>
                        <p className="wizard-hint" style={{marginTop: '8px'}}>
                            <WizardIcon name="lightbulb" size={15}/> {t('wizard_profile_pin_timeout_help')}
                        </p>
                    </div>
                </div>
                <div className="wizard-profile-card">
                    <label className="wizard-ai-toggle-row">
                        <div>
                            <span style={{fontWeight: '600', fontSize: '13.5px'}}><WizardIcon name="floppy-disk" size={15}/> {t('wizard_autobackup_enable') || 'Sauvegarde automatique locale (recommandé)'}</span>
                            <p style={{fontSize: '11.5px', color: 'var(--text-muted)', margin: '3px 0 0 0'}}>{t('wizard_autobackup_hint') || 'Crée des sauvegardes ZIP horodatées chaque semaine sur votre disque.'}</p>
                        </div>
                        <div className="wizard-toggle">
                            <input type="checkbox" id="wizAutoBackupToggle" checked={draft.autoBackup} onChange={e => setDraft({...draft,autoBackup:e.currentTarget.checked})} />
                            <span className="wizard-toggle-slider"></span>
                        </div>
                    </label>
                </div>
                <div className="wizard-nav">
                    <button className="wizard-btn-ghost wizard-btn-back" data-wizard-back onClick={() => actions._nav(-1)}><LineIcon name="caret-left"/> {t('wizard_btn_back')}</button>
                    <button className="wizard-btn-primary" onClick={() => actions._saveProfileSecurity(draft)}>
                        {t('wizard_btn_next')} →
                    </button>
                </div>
            </div>
    );
}

export function PayCycle({actions, t, config}: Common & {config: Record<string, unknown>}) {
    const [draft,setDraft] = useState<PayDraft>({day:String(config.base_pay_day || 28), amount:String(config.base_pay_amount || ''), day2:String(config.base_pay_day_2 || ''), isBimonthly:config.base_pay_type === 'bimonthly' && String(config.enable_bimonthly) === 'true'});
    return (
        <div className="wizard-step-content wizard-center">
                <h2 className="wizard-step-title"><WizardIcon name="coins" size={22}/> {t('wizard_pay_title')}</h2>
                <p className="wizard-step-desc" data-i18n="wizard_pay_desc">{t('wizard_pay_desc')}</p>
                <div className="wizard-pay-input-group">
                    <label data-i18n="wizard_pay_day_label">{t('wizard_pay_day_label')}</label>
                    <input type="number" id="wizPayDay" className="wizard-input wizard-pay-input" min="1" max="31" placeholder="ex: 28" value={draft.day} onChange={e => setDraft({...draft,day:e.currentTarget.value})} />
                </div>
                <div className="wizard-pay-input-group" style={{marginTop: '14px'}}>
                    <label>{t('wizard_pay_amount_label') || 'Montant net mensuel estimé'}</label>
                    <input type="number" id="wizPayAmount" value={draft.amount} onChange={e => setDraft({...draft,amount:e.currentTarget.value})} className="wizard-input wizard-pay-input" step="0.01" placeholder={t('wizard_pay_amount_ph') || 'ex: 2500.00'} />
                    <p className="wizard-hint" style={{marginTop: '5px', fontSize: '11.5px'}}>
                        {t('wizard_pay_amount_hint') || 'Sert à reconnaître votre salaire dans les opérations de la banque. Aucune opération n\'est créée.'}
                    </p>
                </div>
                <label className="wizard-bimonthly-toggle" style={{display: 'flex', alignItems: 'center', gap: '10px', margin: '16px 0', cursor: 'pointer', fontSize: '13px', fontWeight: '600'}}>
                    <div className="wizard-toggle">
                        <input type="checkbox" id="wizBimonthlyToggle" checked={draft.isBimonthly} onChange={e => setDraft({...draft,isBimonthly:e.currentTarget.checked})} />
                        <span className="wizard-toggle-slider"></span>
                    </div>
                    <span data-i18n="wizard_pay_bimonthly">{t('wizard_pay_bimonthly')}</span>
                </label>
                <div id="wizPayDay2Group" className="wizard-pay-input-group" style={{display: draft.isBimonthly ? 'flex' : 'none'}}>
                    <label data-i18n="wizard_pay_day2_label">{t('wizard_pay_day2_label')}</label>
                    <input type="number" id="wizPayDay2" value={draft.day2} onChange={e => setDraft({...draft,day2:e.currentTarget.value})} className="wizard-input wizard-pay-input" min="1" max="31" placeholder="ex: 10" />
                </div>
                <div className="wizard-nav">
                    <button className="wizard-btn-ghost wizard-btn-back" data-wizard-back onClick={() => actions._nav(-1)}><LineIcon name="caret-left"/> {t('wizard_btn_back')}</button>
                    <button className="wizard-btn-ghost" onClick={() => actions._nav(1)} data-i18n="wizard_btn_skip_step">{t('wizard_btn_skip_step')}</button>
                    <button className="wizard-btn-primary" onClick={() => actions._savePayDay(draft)}>
                        {t('wizard_btn_next')} →
                    </button>
                </div>
            </div>
    );
}

export function OperationGuide({actions, t}: Common) {
    return (
        <div className="wizard-step-content">
                <h2 className="wizard-step-title"><WizardIcon name="note-pencil" size={22}/> {t('wizard_guide_title')}</h2>
                <p className="wizard-step-desc">{t('wizard_guide_desc')}</p>
                <div className="wizard-guide-cards">
                    <div className="wizard-guide-card wizard-guide-expense">
                        <div className="wizard-guide-card-header">
                            <span className="wizard-guide-icon"><WizardIcon name="upload-simple" size={20}/></span>
                            <strong>{t('wizard_guide_expense')}</strong>
                        </div>
                        <div className="wizard-guide-schema">
                            <div className="wizard-schema-col"><span className="wizard-schema-label">{t('wizard_label_from')}</span><span className="wizard-schema-from">{t('wizard_guide_account')}</span></div>
                            <span className="wizard-schema-arrow">→</span>
                            <div className="wizard-schema-col"><span className="wizard-schema-label">{t('wizard_label_to')}</span><span className="wizard-schema-empty">{t('wizard_guide_empty')}</span></div>
                        </div>
                        <p className="wizard-guide-detail">{t('wizard_guide_expense_detail')}</p>
                    </div>
                    <div className="wizard-guide-card wizard-guide-income">
                        <div className="wizard-guide-card-header">
                            <span className="wizard-guide-icon"><WizardIcon name="download-simple" size={20}/></span>
                            <strong>{t('wizard_guide_income')}</strong>
                        </div>
                        <div className="wizard-guide-schema">
                            <div className="wizard-schema-col"><span className="wizard-schema-label">{t('wizard_label_from')}</span><span className="wizard-schema-empty">{t('wizard_guide_empty')}</span></div>
                            <span className="wizard-schema-arrow">→</span>
                            <div className="wizard-schema-col"><span className="wizard-schema-label">{t('wizard_label_to')}</span><span className="wizard-schema-to">{t('wizard_guide_account')}</span></div>
                        </div>
                        <p className="wizard-guide-detail">{t('wizard_guide_income_detail')}</p>
                    </div>
                    <div className="wizard-guide-card wizard-guide-transfer">
                        <div className="wizard-guide-card-header">
                            <span className="wizard-guide-icon"><WizardIcon name="arrows-clockwise" size={20}/></span>
                            <strong>{t('wizard_guide_transfer')}</strong>
                        </div>
                        <div className="wizard-guide-schema">
                            <div className="wizard-schema-col"><span className="wizard-schema-label">{t('wizard_label_from')}</span><span className="wizard-schema-from">{t('wizard_guide_account')} A</span></div>
                            <span className="wizard-schema-arrow">→</span>
                            <div className="wizard-schema-col"><span className="wizard-schema-label">{t('wizard_label_to')}</span><span className="wizard-schema-to">{t('wizard_guide_account')} B</span></div>
                        </div>
                        <p className="wizard-guide-detail">{t('wizard_guide_transfer_detail')}</p>
                    </div>
                    <div className="wizard-guide-card wizard-guide-neutral">
                        <div className="wizard-guide-card-header">
                            <span className="wizard-guide-icon"><WizardIcon name="clipboard-text" size={20}/></span>
                            <strong>{t('wizard_guide_neutral')}</strong>
                        </div>
                        <div className="wizard-guide-schema">
                            <div className="wizard-schema-col"><span className="wizard-schema-label">{t('wizard_label_from')}</span><span className="wizard-schema-empty">{t('wizard_guide_empty')}</span></div>
                            <span className="wizard-schema-arrow">→</span>
                            <div className="wizard-schema-col"><span className="wizard-schema-label">{t('wizard_label_to')}</span><span className="wizard-schema-empty">{t('wizard_guide_empty')}</span></div>
                        </div>
                        <p className="wizard-guide-detail">{t('wizard_guide_neutral_detail')}</p>
                    </div>
                </div>
                <div className="wizard-recon-section">
                    <h3 className="wizard-subsection-title"><WizardIcon name="check-circle" size={18}/> {t('wizard_recon_title')}</h3>
                    <div className="wizard-recon-badges">
                        <div className="wizard-recon-badge">
                            <span className="wizard-recon-badge-icon" style={{background: 'rgba(54,179,126,0.15)', color: 'var(--success)'}}><WizardIcon name="coins" size={16}/></span>
                            <div>
                                <strong>{t('wizard_badge_rest_to_live')}</strong>
                                <p>{t('wizard_badge_rest_to_live_desc')}</p>
                            </div>
                        </div>
                        <div className="wizard-recon-badge">
                            <span className="wizard-recon-badge-icon" style={{background: 'color-mix(in srgb, var(--danger) 15%, transparent)', color: 'var(--danger)'}}><WizardIcon name="warning" size={16}/></span>
                            <div>
                                <strong>{t('wizard_badge_unreconciled')}</strong>
                                <p>{t('wizard_badge_unreconciled_desc')}</p>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="wizard-nav">
                    <button className="wizard-btn-ghost wizard-btn-back" data-wizard-back onClick={() => actions._nav(-1)}><LineIcon name="caret-left"/> {t('wizard_btn_back')}</button>
                    <button className="wizard-btn-primary" onClick={() => actions._nav(1)}>
                        {t('wizard_btn_understood')} →
                    </button>
                </div>
            </div>
    );
}
