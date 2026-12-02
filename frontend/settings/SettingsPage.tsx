import {CommittedInput} from '../common/CommittedInput';
import {field} from './controller';
import {SettingsHeader, SettingsThemes, type SettingsProps} from './SettingsControls';
import {SmartLabelsPanel} from './SmartLabelsPanel';
import {DiagnosticsPanel} from '../diagnostics/DiagnosticsPanel';
import {smartLabels} from './smartLabels';
import {diagnosticsPanel} from '../diagnostics/panel';

export interface SettingsCallbacks {
    actions: typeof import('./controller').settingsController & typeof import('./aiSettings').aiSettings
        & typeof import('./profiles').profileSettings & typeof import('./backupDownloads').backupDownloads
        & typeof import('./backupRestore').backupRestore & typeof import('./maintenanceActions').maintenanceActions
        & typeof import('./licenseSettings').licenseSettings & typeof import('./organisation').organisationSettings & typeof import('./exchangeRates').exchangeRates;
    saveLockTimeout(value:string):void;
    openWizard():void;
    openServer():void;
}
export function SettingsPage({props, actions, saveLockTimeout, openServer, openWizard}: SettingsCallbacks & {props: SettingsProps}) {
    const active = props.active;
    return <>
        <div id="settingsControls" style={{display:"contents"}}><SettingsHeader {...props}/></div>
            <div className="config-tab-pane" id="configPane_general" style={{display: active === 'general' ? undefined : 'none'}}>
                <div id="settingsThemes" style={{display:"contents"}}><SettingsThemes {...props}/></div>
                <div className="config-card" id="configFeaturesCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="1" y="5" width="22" height="14" rx="7" /><circle cx="16" cy="12" r="3" /></svg></span> <span data-i18n="config_opt_title">{window.i18n.t('config_opt_title')}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}}>
                        {window.i18n.t('config_opt_desc')}
                    </p>
                    <div className="config-toggle-list">
                        <label className="config-toggle-row">
                            <span className="toggle-switch">
                                <input type="checkbox" id="conf_enable_bimonthly" onChange={() => actions.save()} />
                                <span className="slider"></span>
                            </span>
                            <span data-i18n="config_opt_bimonthly">Activer la récurrence bi-mensuelle</span>
                        </label>
                        <label className="config-toggle-row">
                            <span className="toggle-switch">
                                <input type="checkbox" id="conf_enable_attachments" onChange={() => actions.save()} />
                                <span className="slider"></span>
                            </span>
                            <span data-i18n="config_opt_attachments">Activer les documents joints (Upload de fichiers)</span>
                        </label>
                        <label className="config-toggle-row">
                            <span className="toggle-switch">
                                <input type="checkbox" id="conf_enable_check_slips" onChange={() => actions.save()} />
                                <span className="slider"></span>
                            </span>
                            <span data-i18n="config_opt_check_slips">Activer la saisie des numéros de bordereaux de chèques</span>
                        </label>
                        <label className="config-toggle-row">
                            <span className="toggle-switch">
                                <input type="checkbox" id="conf_enable_simulator" onChange={() => actions.save()} />
                                <span className="slider"></span>
                            </span>
                            <span data-i18n="config_opt_simulator">Activer le simulateur de projets & What-If</span>
                        </label>
                    </div>
                </div>
                <div className="config-card" id="configOrgLicenseCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" /></svg></span> <span data-i18n="config_org_card_title">Mode Organisation et licence</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_org_card_desc">
                        {window.i18n.t('config_org_card_desc')}
                    </p>
                    <label className="config-toggle-row">
                        <span className="toggle-switch">
                            <input type="checkbox" id="conf_enable_org_mode" onChange={() => actions._onOrgModeToggle()} />
                            <span className="slider"></span>
                        </span>
                        <span data-i18n="config_opt_org_mode">Activer le mode Organisation (Association/CSE)</span>
                    </label>
                    <div id="configLicenseStatus" className="license-status"></div>
                </div>
                <div className="config-card" id="configGenSettingsCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></svg></span> <span data-i18n="config_gen_settings_title">{window.i18n.t('config_gen_settings_title')}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_gen_settings_desc">
                        {window.i18n.t('config_gen_settings_desc')}
                    </p>
                    <div style={{display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px', fontWeight: '500'}}>
                        <CommittedInput type="number" id="conf_recurrence_months" className="inline-input" min="1" max="36" defaultValue="12" style={{width: '70px', textAlign: 'center', borderRadius: '6px', padding: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', fontSize: '13px'}} onCommit={() => actions.save()} />
                        <span data-i18n="config_recurrence_months">Nombre de mois de récurrences à générer à l'avance</span>
                    </div>
                </div>
            </div>
            <div className="config-tab-pane" id="configPane_profiles" style={{display: active === 'profiles' ? undefined : 'none'}}>
                <div className="config-card" id="configProfilesCard">
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '15px'}}>
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg></span> <span data-i18n="profiles_title">Profils Maîtres</span></h3>
                        <button className="btn btn-primary" style={{padding: '6px 12px', fontSize: '12px'}} onClick={() => actions._showCreateProfileModal()}>
                            ➕ <span data-i18n="profiles_create">Créer un profil</span>
                        </button>
                    </div>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="profiles_subtitle">
                        Gérez plusieurs espaces de comptes indépendants sur cette même installation. Chaque profil maître possède sa propre base de données et ses propres pièces jointes isolées.
                    </p>
                    <div id="profilesListContainer" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px'}}></div>
                    <div style={{marginTop: '15px', paddingTop: '12px', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px'}}>
                        <div>
                            <label style={{fontWeight: '600', fontSize: '12px', color: 'var(--text-main)'}} data-i18n="profiles_autolock_label">Verrouillage automatique (inactivité)</label>
                            <div style={{fontSize: '11px', color: 'var(--text-muted)'}} data-i18n="profiles_autolock_hint">{window.i18n ? window.i18n.t('profiles_autolock_hint') : 'Actif si un code PIN de protection est configuré sur le profil'}</div>
                        </div>
                        <select id="autoLockMinutesSelect" className="inline-input" style={{minWidth: '180px'}} onChange={event => saveLockTimeout(event.currentTarget.value)}>
                            <option value="5" data-i18n="profiles_autolock_5m">Après 5 minutes (Recommandé)</option>
                            <option value="1" data-i18n="profiles_autolock_1m">Après 1 minute</option>
                            <option value="15" data-i18n="profiles_autolock_15m">Après 15 minutes</option>
                            <option value="30" data-i18n="profiles_autolock_30m">Après 30 minutes</option>
                            <option value="off" data-i18n="profiles_autolock_off">Désactivé</option>
                        </select>
                    </div>
                    <p style={{fontSize: '11px', color: 'var(--text-muted)', marginTop: '15px', fontStyle: 'italic', background: 'rgba(99,102,241,0.05)', padding: '8px 12px', borderRadius: '8px', border: '1px dashed rgba(99,102,241,0.3)'}} data-i18n="profiles_pin_recovery_hint">
                        💡 Code PIN oublié ? Utilisez le code de récupération remis à la création du PIN. Si vous l'avez aussi perdu, exécutez <code>python -m app.reset_pin</code> sur la machine qui héberge OmniBank (Docker : <code>docker exec -it &lt;conteneur&gt; python -m app.reset_pin</code>).
                    </p>
                </div>
                <div id="configOrgUsersPanel" className="config-card" style={{display: 'none'}}>
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg></span> <span data-i18n="config_org_users">{window.i18n.t('config_org_users')}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_org_users_desc">{window.i18n.t('config_org_users_desc')}</p>
                    <div id="orgUsersList" style={{marginBottom: '12px'}}></div>
                    <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                        <input type="text" id="newOrgUserName" className="inline-input" data-i18n-placeholder="ph_user_name" placeholder={window.i18n.t('ph_user_name')} style={{flex: '1', padding: '8px 12px', fontSize: '13px'}} />
                        <button className="btn btn-primary" style={{padding: '8px 16px', fontSize: '13px', whiteSpace: 'nowrap'}} onClick={() => actions._addOrgUser()} data-i18n="btn_add_user">+ {window.i18n.t('btn_add_user')}</button>
                    </div>
                </div>
                <div id="configSharedModePanel" className="config-card">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" /></svg></span> <span data-i18n="config_shared_mode">{window.i18n.t('config_shared_mode')}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_shared_mode_desc">{window.i18n.t('config_shared_mode_desc')}</p>
                    <div id="sharedModeStatus" style={{marginBottom: '12px'}}></div>
                    <div id="sharedModeActions" style={{display: 'flex', gap: '10px', flexWrap: 'wrap'}}></div>
                </div>
                <div className="config-card" id="configServerCard">
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px'}}>
                        <div>
                            <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="8" rx="2" /><rect x="2" y="14" width="20" height="8" rx="2" /><line x1="6" y1="6" x2="6.01" y2="6" /><line x1="6" y1="18" x2="6.01" y2="18" /></svg></span> <span data-i18n="config_server_title">{window.i18n ? window.i18n.t('config_server_title') : 'Connexion Serveur (Docker / Client Distant)'}</span></h3>
                            <p style={{color: 'var(--text-muted)', fontSize: '12.5px', margin: '0'}} data-i18n="config_server_desc">{window.i18n ? window.i18n.t('config_server_desc') : "Configurez l'adresse IP et le port du serveur backend auto-hébergé pour les accès distants ou mobiles."}</p>
                        </div>
                        <button className="btn btn-primary" onClick={() => openServer()} style={{display: 'flex', alignItems: 'center', gap: '6px'}}>
                            <span>⚙️</span> <span data-i18n="config_server_btn">{window.i18n ? window.i18n.t('config_server_btn') : 'Configurer le serveur'}</span>
                        </button>
                    </div>
                </div>
            </div>
            <div className="config-tab-pane" id="configPane_categorization" style={{display: active === 'categorization' ? undefined : 'none'}}>
                <SmartLabelsPanel actions={smartLabels}/>
            </div>
            <div className="config-tab-pane" id="configPane_ai" style={{display: active === 'ai' ? undefined : 'none'}}>
                <div className="config-card config-ai-card" id="configAiCard">
                    <div className="config-card-header">
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="10" rx="2" /><circle cx="12" cy="5" r="2" /><path d="M12 7v4" /><line x1="8" y1="16" x2="8.01" y2="16" /><line x1="16" y1="16" x2="16.01" y2="16" /></svg></span> <span data-i18n="config_ai_title">{window.i18n.t('config_ai_title')}</span></h3>
                        <label>
                            <span className="toggle-switch">
                                <input type="checkbox" id="conf_enable_ai" onChange={event => { actions.toggleAI(event.currentTarget.checked); actions.save(); }} />
                                <span className="slider"></span>
                            </span>
                            <span data-i18n="config_ai_enable">{window.i18n.t('config_ai_enable')}</span>
                        </label>
                    </div>
                    <div id="ollamaSettings">
                        <p data-i18n="config_ai_desc">{window.i18n.t('config_ai_desc')}</p>
                        <h4 className="config-group-title" data-i18n="config_ai_group_connection">{window.i18n.t('config_ai_group_connection')}</h4>
                        <div className="flex-row-mobile-col config-field-row">
                            <div className="config-field">
                                <label className="config-label" htmlFor="conf_ollama_url" data-i18n="config_ai_url">URL Ollama</label>
                                <CommittedInput type="text" id="conf_ollama_url" className="inline-input" placeholder="http://127.0.0.1:11434" onCommit={() => actions.save()} />
                            </div>
                            <button className="btn btn-secondary config-field-action" onClick={() => actions.fetchModels()} data-i18n="config_ai_test_btn">Tester la connexion</button>
                        </div>
                        <p id="aiConnStatus" className="config-status" role="status"></p>
                        <div className="config-field">
                            <label className="config-label" htmlFor="conf_ollama_model" data-i18n="config_ai_model">Modèle sélectionné</label>
                            <select id="conf_ollama_model" className="inline-input" onChange={event => actions.onModelSelected(event.currentTarget.value)}>
                                <option value="" data-i18n="config_ai_no_model">{window.i18n.t('config_ai_no_model')}</option>
                            </select>
                            <p className="config-help" data-i18n="config_ai_model_warning">{window.i18n.t('config_ai_model_warning')}</p>
                        </div>
                        <h4 className="config-group-title" data-i18n="ai_models_title">{window.i18n.t('ai_models_title')}</h4>
                        <div id="configAiModelPicker"></div>
                        <details className="config-collapse">
                            <summary data-i18n="config_ai_advanced">{window.i18n.t('config_ai_advanced')}</summary>
                            <div className="flex-row-mobile-col config-field-row config-field-row-top">
                                <div className="config-field">
                                    <label className="config-label" htmlFor="conf_ollama_temp_slider" data-i18n="config_ai_temp">Température (Créativité)</label>
                                    <div className="config-slider-row">
                                        <CommittedInput type="range" id="conf_ollama_temp_slider" min="0" max="1" step="0.1" defaultValue="0.3" onInput={event => field('ollama_temp').value = event.currentTarget.value} onCommit={() => actions.save()} />
                                        <CommittedInput type="number" id="conf_ollama_temp" className="inline-input" min="0" max="1" step="0.1" defaultValue="0.3" onInput={event => field('ollama_temp_slider').value = event.currentTarget.value} onCommit={() => actions.save()} />
                                    </div>
                                    <p className="config-help" data-i18n="config_ai_temp_hint">{window.i18n.t('config_ai_temp_hint')}</p>
                                </div>
                                <div className="config-field">
                                    <label className="config-label" htmlFor="conf_ollama_ctx" data-i18n="config_ai_ctx">Taille du Contexte</label>
                                    <CommittedInput type="number" id="conf_ollama_ctx" className="inline-input" defaultValue="32768" min="16384" step="1024" onCommit={field => { if (+field.value < 16384) field.value = '16384'; actions.save(); }} />
                                    <div className="config-chip-row">
                                        <button type="button" className="btn btn-secondary config-chip" onClick={() => { field('ollama_ctx').value='16384'; actions.save(); }}>16K</button>
                                        <button type="button" className="btn btn-secondary config-chip" onClick={() => { field('ollama_ctx').value='32768'; actions.save(); }}>32K</button>
                                        <button type="button" className="btn btn-secondary config-chip" onClick={() => { field('ollama_ctx').value='65536'; actions.save(); }}>64K</button>
                                        <button type="button" className="btn btn-secondary config-chip" onClick={() => { field('ollama_ctx').value='131072'; actions.save(); }}>128K</button>
                                    </div>
                                    <p className="config-help" data-i18n="config_ai_ctx_hint">{window.i18n.t('config_ai_ctx_hint')}</p>
                                </div>
                            </div>
                            <div className="config-toggle-list">
                                <label className="config-toggle-row">
                                    <span className="toggle-switch">
                                        <input type="checkbox" id="conf_ollama_think" defaultChecked onChange={() => actions.save()} />
                                        <span className="slider"></span>
                                    </span>
                                    <span data-i18n="config_ai_think">{window.i18n.t('config_ai_think')}</span>
                                </label>
                            </div>
                            <p className="config-help" data-i18n="config_ai_think_hint">{window.i18n.t('config_ai_think_hint')}</p>
                            <div className="config-tip">
                                <strong data-i18n="config_ai_optimal_hint">{window.i18n.t('config_ai_optimal_hint')}</strong>
                                <ul>
                                    <li data-i18n="config_ai_temp_hint_detail">{window.i18n.t('config_ai_temp_hint_detail')}</li>
                                    <li data-i18n="config_ai_ctx_hint_detail">{window.i18n.t('config_ai_ctx_hint_detail')}</li>
                                </ul>
                            </div>
                        </details>
                    </div>
                </div>
                <div className="config-card" id="configAiBehaviorCard">
                    <div className="config-card-header">
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg></span> <span data-i18n="config_ai_behavior_title">{window.i18n.t('config_ai_behavior_title')}</span></h3>
                    </div>
                    <div className="config-field">
                        <label className="config-label" htmlFor="conf_ai_personality" data-i18n="config_ai_personality_label">{window.i18n.t('config_ai_personality_label')}</label>
                        <textarea id="conf_ai_personality" className="inline-input config-prompt-textarea" rows={9} spellCheck="false"></textarea>
                        <p className="config-help" data-i18n="config_ai_personality_help">{window.i18n.t('config_ai_personality_help')}</p>
                    </div>
                    <div className="config-chip-row">
                        <button type="button" className="btn btn-primary" onClick={() => actions.saveAiText('personality')} data-i18n="config_ai_personality_save">{window.i18n.t('config_ai_personality_save')}</button>
                        <button type="button" className="btn btn-secondary" onClick={() => actions.restoreAiText('personality')} data-i18n="config_ai_personality_restore">{window.i18n.t('config_ai_personality_restore')}</button>
                    </div>
                    <details className="config-collapse">
                        <summary data-i18n="config_ai_guide_label">{window.i18n.t('config_ai_guide_label')}</summary>
                        <div className="config-field">
                            <textarea id="conf_ai_guide" className="inline-input config-prompt-textarea" rows={12} spellCheck="false" aria-label={window.i18n.t('config_ai_guide_label')}></textarea>
                            <p className="config-help" data-i18n="config_ai_guide_help">{window.i18n.t('config_ai_guide_help')}</p>
                        </div>
                        <div className="config-chip-row">
                            <button type="button" className="btn btn-primary" onClick={() => actions.saveAiText('guide')} data-i18n="config_ai_personality_save">{window.i18n.t('config_ai_personality_save')}</button>
                            <button type="button" className="btn btn-secondary" onClick={() => actions.restoreAiText('guide')} data-i18n="config_ai_personality_restore">{window.i18n.t('config_ai_personality_restore')}</button>
                        </div>
                    </details>
                    <h4 className="config-group-title" data-i18n="config_ai_preview_title">{window.i18n.t('config_ai_preview_title')}</h4>
                    <p className="config-help" data-i18n="config_ai_preview_help">{window.i18n.t('config_ai_preview_help')}</p>
                    <div className="flex-row-mobile-col config-field-row">
                        <div className="config-field">
                            <label className="config-label" htmlFor="conf_ai_preview_role" data-i18n="config_ai_preview_role">{window.i18n.t('config_ai_preview_role')}</label>
                            <select id="conf_ai_preview_role" className="inline-input">
                                {['advisor', 'simulator', 'alerts', 'optimizer', 'budget_planner', 'forecaster', 'auditor'].map(role => <option key={role} value={role}>{props.t('config_ai_role_' + role)}</option>)}
                            </select>
                        </div>
                        <button type="button" className="btn btn-secondary config-field-action" onClick={() => actions.previewAiPrompt()} data-i18n="config_ai_preview_btn">{window.i18n.t('config_ai_preview_btn')}</button>
                    </div>
                    <div id="aiPromptPreview" className="config-prompt-preview"></div>
                </div>
                <div className="config-card" id="configPointCard">
                    <div className="config-card-header">
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg></span> <span data-i18n="settings_point_title">{window.i18n.t('settings_point_title')}</span></h3>
                        <label id="configPointAiToggle">
                            <span className="toggle-switch">
                                <input type="checkbox" id="conf_home_point_ai" onChange={() => actions.save()} />
                                <span className="slider"></span>
                            </span>
                            <span data-i18n="settings_point_ai">{window.i18n.t('settings_point_ai')}</span>
                        </label>
                    </div>
                    <p id="configPointDescAi" data-i18n="settings_point_ai_desc">{window.i18n.t('settings_point_ai_desc')}</p>
                    <p id="configPointDescNoAi" data-i18n="settings_point_no_ai_desc" style={{display: 'none'}}>{window.i18n.t('settings_point_no_ai_desc')}</p>
                </div>
                <div className="config-card" id="configAiReportsCard">
                    <div className="config-card-header">
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg></span> <span data-i18n="settings_ai_reports_title">Bilans périodiques</span></h3>
                        <label>
                            <span className="toggle-switch">
                                <input type="checkbox" id="conf_ai_reports_enabled" onChange={event => { actions.toggleAIReports(event.currentTarget.checked); actions.save(); }} />
                                <span className="slider"></span>
                            </span>
                            <span data-i18n="settings_ai_reports_enable">Activer les bilans</span>
                        </label>
                    </div>
                    <p data-i18n="settings_ai_reports_enable_desc">Génère périodiquement une courte notification analytique résumant votre état de santé financière.</p>
                    <div id="aiReportsSubSettings" style={{display: 'none'}}>
                        <div className="flex-row-mobile-col config-field-row">
                            <div className="config-field">
                                <label className="config-label" htmlFor="conf_ai_reports_frequency" data-i18n="settings_ai_reports_freq">Fréquence des rapports</label>
                                <select id="conf_ai_reports_frequency" className="inline-input" onChange={() => actions.save()}>
                                    <option value="daily" data-i18n="settings_ai_reports_freq_daily">Quotidien</option>
                                    <option value="weekly" data-i18n="settings_ai_reports_freq_weekly">Hebdomadaire (Recommandé)</option>
                                    <option value="monthly" data-i18n="settings_ai_reports_freq_monthly">Mensuel</option>
                                </select>
                            </div>
                            <button className="btn btn-secondary config-field-action" id="btnTriggerAIReport" onClick={() => actions.triggerAIReportGeneration()} data-i18n="settings_ai_btn_generate_report">Générer un bilan maintenant</button>
                        </div>
                    </div>
                </div>
            </div>
            <div className="config-tab-pane" id="configPane_data" style={{display: active === 'data' ? undefined : 'none'}}>
                <div className="config-card" id="configDataMgmtCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" /><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" /></svg></span> <span data-i18n="config_data_mgmt">{window.i18n.t('config_data_mgmt')}</span></h3>
                    <p data-i18n="config_data_desc">{window.i18n.t('config_data_desc')}</p>
                    <h4 className="config-group-title" data-i18n="config_group_export">{window.i18n ? window.i18n.t('config_group_export') : 'Exporter et sauvegarder'}</h4>
                    <div className="config-btn-row">
                        <button className="btn btn-primary" onClick={() => actions.downloadBackup()}>
                            <span data-i18n="btn_download_backup">Télécharger Sauvegarde Complète (ZIP)</span>
                        </button>
                        <button className="btn btn-secondary" onClick={() => actions.downloadAllProfilesBackup()} title={window.i18n ? window.i18n.t('profiles_backup_all_tooltip') : 'Sauvegarder tous les profils maîtres dans une seule archive'}>
                            <span data-i18n="profiles_backup_all">Sauvegarder tous les profils (ZIP)</span>
                        </button>
                        <button className="btn btn-secondary" onClick={() => actions.exportCSV()}>
                            <span data-i18n="btn_export_csv">Exporter les données (CSV)</span>
                        </button>
                    </div>
                    <p data-i18n="backup_global_info_html" className="config-help" dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(props.t("backup_global_info_html"))}}/>
                    <h4 className="config-group-title" data-i18n="config_group_import">{window.i18n ? window.i18n.t('config_group_import') : 'Importer'}</h4>
                    <div className="config-btn-row">
                        <input type="file" id="rawDbCsvInput" accept=".csv" style={{display: 'none'}} onChange={event => actions.importRawCSV(event.nativeEvent)} />
                        <button className="btn btn-secondary" onClick={() => document.getElementById('rawDbCsvInput')?.click()}>
                            <span data-i18n="btn_import_csv_db">Import CSV vers DB</span>
                        </button>
                    </div>
                </div>
                <div className="config-card" id="configAutoBackupCard">
                    <div className="config-card-header">
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg></span> <span data-i18n="config_auto_backup_title">{window.i18n.t('config_auto_backup_title')}</span></h3>
                        <label>
                            <span className="toggle-switch">
                                <input type="checkbox" id="conf_auto_backup_enabled" onChange={event => { actions.toggleAutoBackup(event.currentTarget.checked); actions.save(); }} />
                                <span className="slider"></span>
                            </span>
                            <span data-i18n="config_auto_backup_enable">{window.i18n.t('config_auto_backup_enable')}</span>
                        </label>
                    </div>
                    <p data-i18n="config_auto_backup_desc">{window.i18n.t('config_auto_backup_desc')}</p>
                    <div id="autoBackupSettings">
                        <div className="flex-row-mobile-col config-field-row">
                            <div className="config-field">
                                <label className="config-label" htmlFor="conf_auto_backup_frequency" data-i18n="config_auto_backup_frequency">{window.i18n.t('config_auto_backup_frequency')}</label>
                                <select id="conf_auto_backup_frequency" className="inline-input" onChange={() => actions.save()}>
                                    <option value="daily" data-i18n="config_auto_backup_freq_daily">{window.i18n.t('config_auto_backup_freq_daily')}</option>
                                    <option value="weekly" data-i18n="config_auto_backup_freq_weekly">{window.i18n.t('config_auto_backup_freq_weekly')}</option>
                                    <option value="monthly" data-i18n="config_auto_backup_freq_monthly">{window.i18n.t('config_auto_backup_freq_monthly')}</option>
                                </select>
                            </div>
                            <div className="config-field">
                                <label className="config-label" htmlFor="conf_auto_backup_max_count" data-i18n="config_auto_backup_max_count">{window.i18n.t('config_auto_backup_max_count')}</label>
                                <select id="conf_auto_backup_max_count" className="inline-input" onChange={() => actions.save()}>
                                    <option value="3">3</option>
                                    <option value="5" selected>5</option>
                                    <option value="10">10</option>
                                    <option value="20">20</option>
                                </select>
                            </div>
                            <button className="btn btn-secondary config-field-action" id="btnTriggerAutoBackup" onClick={() => actions.triggerAutoBackup()}>
                                <span data-i18n="config_auto_backup_trigger">{window.i18n.t('config_auto_backup_trigger')}</span>
                            </button>
                        </div>
                        <div id="autoBackupStatusPanel"></div>
                    </div>
                </div>
                <details className="config-card config-danger" id="configDangerCard">
                    <summary>
                        <span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg></span>
                        <span className="config-danger-title" data-i18n="config_danger_title">{window.i18n ? window.i18n.t('config_danger_title') : 'Zone de danger'}</span>
                        <span className="config-danger-hint" data-i18n="config_danger_desc">{window.i18n ? window.i18n.t('config_danger_desc') : 'Ces actions remplacent ou effacent des données.'}</span>
                    </summary>
                    <div className="config-danger-row">
                        <div>
                            <strong data-i18n="btn_restore_backup">Restaurer Sauvegarde (ZIP)</strong>
                            <p data-i18n="config_danger_restore_desc">{window.i18n ? window.i18n.t('config_danger_restore_desc') : 'Remplace les données du profil actif par celles de l\'archive.'}</p>
                        </div>
                        <input type="file" id="restoreBackupInput" accept=".zip" style={{display: 'none'}} onChange={event => actions.restoreBackup(event.nativeEvent)} />
                        <button className="btn btn-danger-outline" onClick={() => document.getElementById('restoreBackupInput')?.click()} data-i18n="config_danger_restore_btn">{window.i18n ? window.i18n.t('config_danger_restore_btn') : 'Restaurer'}</button>
                    </div>
                    <div className="config-danger-row">
                        <div>
                            <strong data-i18n="profiles_restore_all">Restaurer tous les profils (ZIP)</strong>
                            <p data-i18n="config_danger_restore_all_desc">{window.i18n ? window.i18n.t('config_danger_restore_all_desc') : 'Remplace tous les profils par ceux de l\'archive globale.'}</p>
                        </div>
                        <input type="file" id="restoreAllProfilesBackupInput" accept=".zip" style={{display: 'none'}} onChange={event => actions.restoreAllProfilesBackup(event.nativeEvent)} />
                        <button className="btn btn-danger-outline" onClick={() => document.getElementById('restoreAllProfilesBackupInput')?.click()} title={window.i18n ? window.i18n.t('profiles_restore_all_tooltip') : 'Restaurer tous les profils maîtres depuis une archive globale'} data-i18n="config_danger_restore_btn">{window.i18n ? window.i18n.t('config_danger_restore_btn') : 'Restaurer'}</button>
                    </div>
                    <div className="config-danger-row">
                        <div>
                            <strong data-i18n="btn_clear_db">Vider la base de données</strong>
                            <p data-i18n="config_danger_clear_desc">{window.i18n ? window.i18n.t('config_danger_clear_desc') : 'Supprime toutes les données du profil actif. Irréversible.'}</p>
                        </div>
                        <button className="btn btn-danger" onClick={() => actions.clearDB()} data-i18n="btn_clear_db">Vider la base de données</button>
                    </div>
                </details>
            </div>
            <div className="config-tab-pane" id="configPane_advanced" style={{display: active === 'advanced' ? undefined : 'none'}}>
                <div className="config-card" id="configCurrenciesCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6" /><path d="M18.09 10.37A6 6 0 1 1 10.34 18" /><path d="M7 6h1v4" /></svg></span> <span data-i18n="config_currency_title">Devises & Taux de Change</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_currency_desc">Configurez la devise principale de l'application et les taux de conversion hors-ligne pour la valeur nette globale.</p>
                    <div style={{marginBottom: '18px', maxWidth: '320px'}}>
                        <label style={{display: 'block', fontSize: '11.5px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: '6px'}} data-i18n="config_base_currency_label">Devise Principale Globale</label>
                        <select id="conf_base_currency" className="inline-input" style={{border: '1px solid var(--border-color)', padding: '8px 12px', width: '100%', fontSize: '13.5px'}} onChange={() => actions.saveBaseCurrency()}>
                            <option value="EUR">EUR (€) - Euro</option>
                            <option value="USD">USD ($) - Dollar US</option>
                            <option value="GBP">GBP (£) - Livre Sterling</option>
                            <option value="CHF">CHF (CHF) - Franc Suisse</option>
                            <option value="CAD">CAD (CA$) - Dollar Canadien</option>
                            <option value="JPY">JPY (¥) - Yen Japonais</option>
                        </select>
                    </div>
                    <details className="config-collapse" id="configRatesDetails">
                        <summary data-i18n="config_rates_summary">{window.i18n.t('config_rates_summary')}</summary>
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', margin: '18px 0 10px 0'}}>
                        <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                            <h4 style={{margin: '0', fontSize: '13.5px', fontWeight: '600'}} data-i18n="config_exchange_rates_title">Grille des Taux de Change (Hors-Ligne)</h4>
                            <span id="rateCountBadge" className="badge" style={{background: 'rgba(99,102,241,0.1)', color: 'var(--primary)', fontSize: '11.5px', fontWeight: '600', padding: '2px 8px', borderRadius: '12px'}}>0 devises</span>
                        </div>
                        <button className="btn btn-secondary btn-sm" id="btnFetchOnlineRates" onClick={() => actions.fetchOnlineRates()} style={{fontSize: '12px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px'}} data-i18n="config_btn_fetch_online">🌐 Actualiser en ligne</button>
                    </div>
                    <div className="rate-add-container" style={{background: 'var(--bg-base)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '8px'}}>
                        <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                            <input type="text" id="rate_from" className="inline-input" placeholder={window.i18n ? window.i18n.t('config_rate_from_placeholder') : 'De (ex: USD)'} style={{flex: '1', minWidth: '80px', textTransform: 'uppercase', fontSize: '13px', textAlign: 'center', fontWeight: '600'}} />
                            <span style={{fontWeight: '700', color: 'var(--text-muted)', fontSize: '13px'}}>➔</span>
                            <input type="text" id="rate_to" className="inline-input" placeholder={window.i18n ? window.i18n.t('config_rate_to_placeholder') : 'Vers (ex: EUR)'} style={{flex: '1', minWidth: '80px', textTransform: 'uppercase', fontSize: '13px', textAlign: 'center', fontWeight: '600'}} />
                        </div>
                        <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                            <input type="number" id="rate_value" className="inline-input" placeholder={window.i18n ? window.i18n.t('config_rate_val_placeholder') : 'Taux (ex: 0.92)'} step="0.0001" style={{flex: '1', minWidth: '100px', fontSize: '13px'}} />
                            <button className="btn btn-primary btn-sm" onClick={() => actions.addExchangeRate()} style={{padding: '6px 14px', fontSize: '13px', whiteSpace: 'nowrap', fontWeight: '600'}} data-i18n="config_btn_add_rate">➕ Ajouter</button>
                        </div>
                    </div>
                    <div style={{marginBottom: '8px'}}>
                        <input type="text" id="rateSearchInput" className="inline-input" placeholder={window.i18n ? window.i18n.t('config_rate_search_placeholder') : '🔍 Rechercher une devise (USD, GBP, CHF...)'} style={{width: '100%', fontSize: '13px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}} onInput={() => actions.filterExchangeRates()} />
                    </div>
                    <div style={{maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--bg-surface)'}}>
                        <table className="data-table rates-table" style={{width: '100%', margin: '0', fontSize: '13px', borderCollapse: 'collapse'}}>
                            <thead style={{position: 'sticky', top: '0', background: 'var(--bg-surface)', zIndex: '2', borderBottom: '1px solid var(--border-color)'}}>
                                <tr>
                                    <th style={{padding: '8px 10px', textAlign: 'left', fontSize: '11.5px'}} data-i18n="config_th_pair">Paire</th>
                                    <th style={{padding: '8px 10px', textAlign: 'left', fontSize: '11.5px'}} data-i18n="config_th_rate">Taux</th>
                                    <th style={{width: '36px', textAlign: 'center', padding: '8px 4px'}}></th>
                                </tr>
                            </thead>
                            <tbody id="exchangeRatesBody">
                            </tbody>
                        </table>
                    </div>
                    </details>
                </div>
                <div className="config-card" id="configMaintenanceCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg></span> <span data-i18n="config_maintenance_title">{window.i18n ? window.i18n.t('config_maintenance_title') : 'Maintenance'}</span></h3>
                    <p data-i18n="config_maintenance_desc">{window.i18n ? window.i18n.t('config_maintenance_desc') : ''}</p>
                    <div className="config-btn-row">
                        <button className="btn btn-secondary" onClick={() => openWizard()}>
                            <span data-i18n="btn_relaunch_wizard">{window.i18n.t('btn_relaunch_wizard')}</span>
                        </button>
                        <button className="btn btn-secondary" id="btnOpenDataCleanupModal" onClick={() => actions.openDataCleanupModal()}>
                            <span data-i18n="maintenance_cleanup_modal_btn">{(window.i18n && window.i18n.t) ? window.i18n.t('maintenance_cleanup_modal_btn') || "Boîte à Outils d'Assainissement des Données" : "Boîte à Outils d'Assainissement des Données"}</span>
                            <span id="cleanupModalTriggerBadge" className="cleanup-badge cleanup-badge-warning" style={{display: 'none'}}></span>
                        </button>
                    </div>
                </div>
                <DiagnosticsPanel actions={diagnosticsPanel}/>
            </div>
    </>;
}
