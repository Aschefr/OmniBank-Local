import {LineIcon} from '../layout/LineIcon';
import {api} from '../common/api';
import {translateUi} from '../locale/translateUi';
import {CleanupBadge} from './CleanupWorkspace';
import {SettingsProfiles} from './SettingsProfiles';
import {CurrencySettings} from './CurrencySettings';
import {AiPromptEditor} from './AiPromptEditor';
import {CommittedInput} from '../common/CommittedInput';
import {useState} from 'react';
import {useSettingsState, type SettingValues} from './settingsState';
import {SettingsPane} from './SettingsPane';
import {SettingsFilePicker} from './SettingsFilePicker';
import {ScheduledPreferences} from './ScheduledPreferences';
import {BackupStatusPanel} from './BackupStatusPanel';
import {SettingSwitch} from './SettingSwitch';
import {LicenseSummary,SharedStorage} from './OrganizationPanels';
import {MemberManagement} from './MemberManagement';
import {LockTimeout} from './LockTimeout';
import {SettingsHeader, SettingsThemes, type SettingsProps} from './SettingsControls';
import {SystemNotificationsCard} from './SystemNotificationsCard';
import {WindowsAppCard} from './WindowsAppCard';
import {PhoneAccessCard} from './PhoneAccessCard';
import {SmartLabelsPanel} from './SmartLabelsPanel';
import {LegacyImageNotice} from '../layout/LegacyImageNotice';
import {DiagnosticsPanel} from '../diagnostics/DiagnosticsPanel';
import {copyReportText} from '../diagnostics/copyReportText';
import {QuickPaySettings, loadQuickPay} from '../accounts/QuickPaySettings';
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
    const {values, models, connection, ready, query, backup, rates, ratesFailed, license, sharedStorage} = useSettingsState();
    const [monthsDraft, setMonthsDraft] = useState<string | null>(null);
    const [urlDraft, setUrlDraft] = useState<string | null>(null);
    const [temperatureDraft, setTemperatureDraft] = useState<string | null>(null);
    const [contextDraft, setContextDraft] = useState<string | null>(null);
    const isOrg = values.enable_org_mode === 'true';
    const aiEnabled = values.enable_ai === 'true';
    const save = (key: keyof SettingValues, value: string) => actions.updateSettings({[key]: value});
    const toggle = (key: keyof SettingValues) => <SettingSwitch name={key} checked={values[key] === 'true'}
        disabled={!ready} onChange={checked => save(key, String(checked))} />;
    return <>
        <div id="settingsControls" style={{display:"contents"}}><SettingsHeader {...props} query={query}/></div>
            <SettingsPane tab="general" active={active} query={query}>
                <LegacyImageNotice/>
                <div id="settingsThemes" style={{display:"contents"}}><SettingsThemes {...props}/></div>
                <div className="config-card" id="configFeaturesCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="1" y="5" width="22" height="14" rx="7" /><circle cx="16" cy="12" r="3" /></svg></span> <span data-i18n="config_opt_title">{window.i18n.t('config_opt_title')}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}}>
                        {window.i18n.t('config_opt_desc')}
                    </p>
                    <div className="config-toggle-list">
                        <label className="config-toggle-row">
                            {toggle('enable_bimonthly')}
                            <span data-i18n="config_opt_bimonthly">{translateUi("config_opt_bimonthly", "Activer la récurrence bi-mensuelle")}</span>
                        </label>
                        <label className="config-toggle-row">
                            {toggle('enable_attachments')}
                            <span data-i18n="config_opt_attachments">{translateUi("config_opt_attachments", "Activer les documents joints (Upload de fichiers)")}</span>
                        </label>
                        <label className="config-toggle-row">
                            {toggle('enable_check_slips')}
                            <span data-i18n="config_opt_check_slips">{translateUi("config_opt_check_slips", "Activer la saisie des numéros de bordereaux de chèques")}</span>
                        </label>
                        <label className="config-toggle-row">
                            {toggle('enable_simulator')}
                            <span data-i18n="config_opt_simulator">{translateUi("config_opt_simulator", "Activer le simulateur de projets & What-If")}</span>
                        </label>
                    </div>
                </div>
                <QuickPaySettings save={values => window.app.saveQuickPay(values)} load={() => void loadQuickPay(window.app?.config)} t={props.t}/>
                <SystemNotificationsCard t={props.t} />
                <WindowsAppCard t={props.t} />
                <PhoneAccessCard t={props.t} />
                <div className="config-card" id="configOrgLicenseCard" hidden={api.isAndroidApp()}>
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" /></svg></span> <span data-i18n="config_org_card_title">{translateUi("config_org_card_title", "Mode Organisation et licence")}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_org_card_desc">
                        {window.i18n.t('config_org_card_desc')}
                    </p>
                    <label className="config-toggle-row">
                        <SettingSwitch name="enable_org_mode" checked={isOrg} disabled={!ready} onChange={enabled => actions._onOrgModeToggle(enabled)} />
                        <span className="org-mode-label"><span data-i18n="config_opt_org_mode">{translateUi("config_opt_org_mode", "Activer le mode Organisation (Association/CSE)")}</span>
                            <span className="org-license-chip"><LineIcon name="key"/> <span data-i18n="org_mode_license_chip">{translateUi("org_mode_license_chip", "Soumis à clé de licence")}</span></span></span>
                    </label>
                    <div id="configLicenseStatus" className="license-status">{!api.isAndroidApp() && license && <LicenseSummary status={license} t={key => window.i18n.t(key)}
                        activate={() => actions._enterLicenseKey()} deactivate={() => actions._deactivateLicense()}/>}</div>
                </div>
                <div className="config-card" id="configGenSettingsCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></svg></span> <span data-i18n="config_gen_settings_title">{window.i18n.t('config_gen_settings_title')}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_gen_settings_desc">
                        {window.i18n.t('config_gen_settings_desc')}
                    </p>
                    <div style={{display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px', fontWeight: '500'}}>
                        <CommittedInput type="number" id="conf_recurrence_months" className="inline-input" min="1" max="36" disabled={!ready} aria-label={props.t('config_recurrence_months')} value={monthsDraft ?? values.recurrence_generation_months}
                            onChange={event => setMonthsDraft(event.currentTarget.value)} style={{width: '70px', textAlign: 'center', borderRadius: '6px', padding: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', fontSize: '13px'}} onCommit={async input => { await save('recurrence_generation_months', input.value || '12'); setMonthsDraft(null); }} />
                        <span data-i18n="config_recurrence_months">{translateUi("config_recurrence_months", "Nombre de mois de récurrences à générer à l'avance")}</span>
                    </div>
                </div>
            </SettingsPane>
            <SettingsPane tab="profiles" active={active} query={query}>
                <div className="config-card" id="configProfilesCard">
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '15px'}}>
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg></span> <span data-i18n="profiles_title">{translateUi("profiles_title", "Profils Maîtres")}</span></h3>
                        <button className="btn btn-primary" style={{padding: '6px 12px', fontSize: '12px'}} onClick={() => actions._showCreateProfileModal()}>
                            <LineIcon name="plus"/> <span data-i18n="profiles_create">{translateUi("profiles_create", "Créer un profil")}</span>
                        </button>
                    </div>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="profiles_subtitle">
                        {translateUi("profiles_subtitle", "Gérez plusieurs espaces de comptes indépendants sur cette même installation. Chaque profil maître possède sa propre base de données et ses propres pièces jointes isolées.")}
                    </p>
                    <div id="profilesListContainer" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px'}}><SettingsProfiles actions={actions}/></div>
                    <div style={{marginTop: '15px', paddingTop: '12px', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px'}}>
                        <div>
                            <label htmlFor="autoLockMinutesSelect" style={{fontWeight: '600', fontSize: '12px', color: 'var(--text-main)'}} data-i18n="profiles_autolock_label">{translateUi("profiles_autolock_label", "Verrouillage automatique (inactivité)")}</label>
                            <div style={{fontSize: '11px', color: 'var(--text-muted)'}} data-i18n="profiles_autolock_hint">{window.i18n ? window.i18n.t('profiles_autolock_hint') : 'Actif si un code PIN de protection est configuré sur le profil'}</div>
                        </div>
                        <LockTimeout initialValue={window.ProfileStorage?.get('omni_autolock_minutes') || '5'}
                            persist={saveLockTimeout} t={props.t} />
                    </div>
                    <p style={{fontSize: '11px', color: 'var(--text-muted)', marginTop: '15px', fontStyle: 'italic', background: 'rgba(var(--accent-rgb), 0.05)', padding: '8px 12px', borderRadius: '8px', border: '1px dashed rgba(var(--accent-rgb), 0.3)'}} data-i18n="profiles_pin_recovery_hint">
                        {window.i18n && window.DOMPurify ? <span dangerouslySetInnerHTML={{__html:window.DOMPurify.sanitize(window.i18n.t('profiles_pin_recovery_hint'))}}/> :
                            <><LineIcon name="lightbulb"/> Code PIN oublié ? Utilisez le code de récupération remis à la création du PIN. Si vous l'avez aussi perdu, exécutez <code>python -m app.reset_pin</code> sur la machine qui héberge Sesterix (Docker : <code>docker exec -it &lt;conteneur&gt; python -m app.reset_pin</code>).</>}
                    </p>
                </div>
                <div id="configOrgUsersPanel" className="config-card" style={{display: isOrg ? undefined : 'none'}}>
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg></span> <span data-i18n="config_org_users">{window.i18n.t('config_org_users')}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_org_users_desc">{window.i18n.t('config_org_users_desc')}</p>
                    {isOrg && <MemberManagement t={props.t} />}
                </div>
                <div id="configSharedModePanel" className="config-card" style={{display: window.__TAURI__ && license?.active ? undefined : 'none'}}>
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" /></svg></span> <span data-i18n="config_shared_mode">{window.i18n.t('config_shared_mode')}</span></h3>
                    <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px'}} data-i18n="config_shared_mode_desc">{window.i18n.t('config_shared_mode_desc')}</p>
                    <div id="sharedModeContent" style={{display:'contents'}}>{window.__TAURI__ && license?.active && <SharedStorage
                        t={key => window.i18n.t(key)} status={sharedStorage ?? null} enable={() => actions._enableSharedMode('programdata')}
                        custom={() => actions._enableSharedModeCustom()} disable={() => actions._disableSharedMode()}/>}</div>
                </div>
                <div className="config-card" id="configServerCard">
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px'}}>
                        <div>
                            <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="8" rx="2" /><rect x="2" y="14" width="20" height="8" rx="2" /><line x1="6" y1="6" x2="6.01" y2="6" /><line x1="6" y1="18" x2="6.01" y2="18" /></svg></span> <span data-i18n="config_server_title">{window.i18n ? window.i18n.t('config_server_title') : 'Connexion Serveur (Docker / Client Distant)'}</span></h3>
                            <p style={{color: 'var(--text-muted)', fontSize: '12.5px', margin: '0'}} data-i18n="config_server_desc">{window.i18n ? window.i18n.t('config_server_desc') : "Configurez l'adresse IP et le port du serveur backend auto-hébergé pour les accès distants ou mobiles."}</p>
                        </div>
                        <button className="btn btn-primary" onClick={() => openServer()} style={{display: 'flex', alignItems: 'center', gap: '6px'}}>
                            <span><LineIcon name="gear-six"/></span> <span data-i18n="config_server_btn">{window.i18n ? window.i18n.t('config_server_btn') : 'Configurer le serveur'}</span>
                        </button>
                    </div>
                </div>
            </SettingsPane>
            <SettingsPane tab="categorization" active={active} query={query}>
                <SmartLabelsPanel actions={smartLabels}/>
            </SettingsPane>
            <SettingsPane tab="ai" active={active} query={query}>
                <div className="config-card config-ai-card" id="configAiCard">
                    <div className="config-card-header">
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="10" rx="2" /><circle cx="12" cy="5" r="2" /><path d="M12 7v4" /><line x1="8" y1="16" x2="8.01" y2="16" /><line x1="16" y1="16" x2="16.01" y2="16" /></svg></span> <span data-i18n="config_ai_title">{window.i18n.t('config_ai_title')}</span></h3>
                        <label>
                            {toggle('enable_ai')}
                            <span data-i18n="config_ai_enable">{window.i18n.t('config_ai_enable')}</span>
                        </label>
                    </div>
                    <div id="ollamaSettings" style={{display: aiEnabled ? undefined : 'none'}}>
                        <p data-i18n="config_ai_desc">{window.i18n.t('config_ai_desc')}</p>
                        <h4 className="config-group-title" data-i18n="config_ai_group_connection">{window.i18n.t('config_ai_group_connection')}</h4>
                        <div className="flex-row-mobile-col config-field-row">
                            <div className="config-field">
                                <label className="config-label" htmlFor="conf_ollama_url" data-i18n="config_ai_url">{translateUi("config_ai_url", "URL Ollama")}</label>
                                <CommittedInput type="text" id="conf_ollama_url" className="inline-input" placeholder="http://127.0.0.1:11434" value={urlDraft ?? values.ollama_url}
                                    onChange={event => setUrlDraft(event.currentTarget.value)}
                                    onCommit={async input => { await save('ollama_url', input.value); setUrlDraft(null); }} />
                            </div>
                            <button className="btn btn-secondary config-field-action" onClick={() => actions.testModels()} data-i18n="config_ai_test_btn">{translateUi("config_ai_test_btn", "Tester la connexion")}</button>
                        </div>
                        <p id="aiConnStatus" className={'config-status' + (connection ? ' is-' + connection : '')} role="status">
                            {connection === 'ok' ? props.t('config_ai_status_ok').replace('{n}', String(models.length))
                                : connection ? props.t('config_ai_status_' + connection) : ''}
                        </p>
                        <div className="config-field">
                            <label className="config-label" htmlFor="conf_ollama_model" data-i18n="config_ai_model">{translateUi("config_ai_model", "Modèle sélectionné")}</label>
                            <select id="conf_ollama_model" className="inline-input" value={values.ollama_model} onChange={event => actions.onModelSelected(event.currentTarget.value)}>
                                {!models.length && <option value={values.ollama_model} data-i18n={values.ollama_model ? undefined : 'config_ai_no_model'}>
                                    {values.ollama_model || props.t('config_ai_no_model')}
                                </option>}
                                {models.map(model => <option key={model.name} value={model.name}>
                                    {model.name} ({(model.size / 1024 ** 3).toFixed(1)} GB)
                                </option>)}
                            </select>
                            <p className="config-help" data-i18n="config_ai_model_warning">{window.i18n.t('config_ai_model_warning')}</p>
                        </div>
                        <h4 className="config-group-title" data-i18n="ai_models_title">{window.i18n.t('ai_models_title')}</h4>
                        <div id="configAiModelPicker"></div>
                        <details className="config-collapse">
                            <summary data-i18n="config_ai_advanced">{window.i18n.t('config_ai_advanced')}</summary>
                            <div className="flex-row-mobile-col config-field-row config-field-row-top">
                                <div className="config-field">
                                    <label className="config-label" htmlFor="conf_ollama_temp_slider" data-i18n="config_ai_temp">{translateUi("config_ai_temp", "Température (Créativité)")}</label>
                                    <div className="config-slider-row">
                                        <CommittedInput type="range" id="conf_ollama_temp_slider" min="0" max="1" step="0.1" value={temperatureDraft ?? values.ollama_temperature}
                                            onChange={event => setTemperatureDraft(event.currentTarget.value)}
                                            onCommit={async input => { await save('ollama_temperature', input.value); setTemperatureDraft(null); }} />
                                        <CommittedInput type="number" id="conf_ollama_temp" className="inline-input" min="0" max="1" step="0.1" value={temperatureDraft ?? values.ollama_temperature}
                                            onChange={event => setTemperatureDraft(event.currentTarget.value)}
                                            onCommit={async input => { await save('ollama_temperature', input.value); setTemperatureDraft(null); }} />
                                    </div>
                                    <p className="config-help" data-i18n="config_ai_temp_hint">{window.i18n.t('config_ai_temp_hint')}</p>
                                </div>
                                <div className="config-field">
                                    <label className="config-label" htmlFor="conf_ollama_ctx" data-i18n="config_ai_ctx">{translateUi("config_ai_ctx", "Taille du Contexte")}</label>
                                    <CommittedInput type="number" id="conf_ollama_ctx" className="inline-input" value={contextDraft ?? values.ollama_context} min="16384" step="1024"
                                        onChange={event => setContextDraft(event.currentTarget.value)}
                                        onCommit={async input => { await save('ollama_context', String(Math.max(16384, Number(input.value)))); setContextDraft(null); }} />
                                    <div className="config-chip-row">
                                        <button type="button" className="btn btn-secondary config-chip" onClick={() => save('ollama_context', '16384')}>16K</button>
                                        <button type="button" className="btn btn-secondary config-chip" onClick={() => save('ollama_context', '32768')}>32K</button>
                                        <button type="button" className="btn btn-secondary config-chip" onClick={() => save('ollama_context', '65536')}>64K</button>
                                        <button type="button" className="btn btn-secondary config-chip" onClick={() => save('ollama_context', '131072')}>128K</button>
                                    </div>
                                    <p className="config-help" data-i18n="config_ai_ctx_hint">{window.i18n.t('config_ai_ctx_hint')}</p>
                                </div>
                            </div>
                            <div className="config-toggle-list">
                                <label className="config-toggle-row">
                                    {toggle('ollama_think')}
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
                <div className="config-card" id="configAiBehaviorCard" style={{display: aiEnabled ? undefined : 'none'}}>
                    <div className="config-card-header">
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg></span> <span data-i18n="config_ai_behavior_title">{window.i18n.t('config_ai_behavior_title')}</span></h3>
                    </div>
                    {ready && <AiPromptEditor key={window.i18n.lang} onSaved={(key, value) => { actions.configData = {...actions.configData, [key]: value}; }} t={props.t} lang={window.i18n.lang === 'en' ? 'en' : 'fr'} config={actions.configData} />}
                </div>
                <div className="config-card" id="configPointCard" style={{display: isOrg ? 'none' : undefined}}>
                    <div className="config-card-header">
                        <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg></span> <span data-i18n="settings_point_title">{window.i18n.t('settings_point_title')}</span></h3>
                        <label id="configPointAiToggle" style={{display: aiEnabled ? undefined : 'none'}}>
                            {toggle('home_point_ai')}
                            <span data-i18n="settings_point_ai">{window.i18n.t('settings_point_ai')}</span>
                        </label>
                    </div>
                    <p id="configPointDescAi" style={{display: aiEnabled ? undefined : 'none'}} data-i18n="settings_point_ai_desc">{window.i18n.t('settings_point_ai_desc')}</p>
                    <p id="configPointDescNoAi" data-i18n="settings_point_no_ai_desc" style={{display: aiEnabled ? 'none' : undefined}}>{window.i18n.t('settings_point_no_ai_desc')}</p>
                </div>
                <ScheduledPreferences kind="report" icon={<svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>} t={props.t}
                    values={values} ready={ready} save={save} visible={isOrg} run={() => actions.triggerAIReportGeneration()} />
            </SettingsPane>
            <SettingsPane tab="data" active={active} query={query}>
                <div className="config-card" id="configDataMgmtCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" /><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" /></svg></span> <span data-i18n="config_data_mgmt">{window.i18n.t('config_data_mgmt')}</span></h3>
                    <p data-i18n="config_data_desc">{window.i18n.t('config_data_desc')}</p>
                    <h4 className="config-group-title" data-i18n="config_group_export">{window.i18n ? window.i18n.t('config_group_export') : 'Exporter et sauvegarder'}</h4>
                    <div className="config-btn-row">
                        <button className="btn btn-primary" onClick={() => actions.downloadBackup()}>
                            <span data-i18n="btn_download_backup">{props.t('btn_download_backup')}</span>
                        </button>
                        <button className="btn btn-secondary" onClick={() => actions.downloadAllProfilesBackup()} title={window.i18n ? window.i18n.t('profiles_backup_all_tooltip') : 'Sauvegarder tous les profils maîtres dans une seule archive'}>
                            <span data-i18n="profiles_backup_all">{props.t('profiles_backup_all')}</span>
                        </button>
                        <button className="btn btn-secondary" onClick={() => actions.exportCSV()}>
                            <span data-i18n="btn_export_csv">{translateUi("btn_export_csv", "Exporter les données (CSV)")}</span>
                        </button>
                    </div>
                    <p data-i18n="backup_global_info_html" className="config-help" dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(props.t("backup_global_info_html"))}}/>
                    <h4 className="config-group-title" data-i18n="config_group_import">{window.i18n ? window.i18n.t('config_group_import') : 'Importer'}</h4>
                    <div className="config-btn-row">
                        <SettingsFilePicker id="rawDbCsvInput" accept=".csv" labelKey="btn_import_csv_db" label={props.t('btn_import_csv_db')} className="btn btn-secondary"
                            onFile={file => actions.importRawCSV(file)} />
                    </div>
                </div>
                <ScheduledPreferences kind="backup" icon={<svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>} t={props.t}
                    values={values} ready={ready} save={save} run={() => actions.triggerAutoBackup()}>
                    <div id="autoBackupStatusPanel">{backup && <BackupStatusPanel data={backup} t={props.t}
                        download={actions.downloadAutoBackup} copy={async path => {
                            try {
                                await copyReportText(path);
                                showToast(props.t('config_auto_backup_copied'), 'success', 2000);
                            } catch {
                                // Copie refusée : le chemin est sélectionné dans son champ pour une copie à la main
                                const field = document.getElementById('autoBackupPathInput');
                                if (field instanceof HTMLInputElement) { field.focus(); field.select(); }
                                showToast(props.t('config_auto_backup_copy_failed'), 'error', 5000);
                            }
                        }} />}</div>
                </ScheduledPreferences>
                <details className="config-card config-danger" id="configDangerCard">
                    <summary>
                        <span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg></span>
                        <span className="config-danger-title" data-i18n="config_danger_title">{window.i18n ? window.i18n.t('config_danger_title') : 'Zone de danger'}</span>
                        <span className="config-danger-hint" data-i18n="config_danger_desc">{window.i18n ? window.i18n.t('config_danger_desc') : 'Ces actions remplacent ou effacent des données.'}</span>
                    </summary>
                    <div className="config-danger-row">
                        <div>
                            <strong data-i18n="btn_restore_backup">{translateUi("btn_restore_backup", "Restaurer Sauvegarde (ZIP)")}</strong>
                            <p data-i18n="config_danger_restore_desc">{window.i18n ? window.i18n.t('config_danger_restore_desc') : 'Remplace les données du profil actif par celles de l\'archive.'}</p>
                        </div>
                        <SettingsFilePicker id="restoreBackupInput" accept=".zip" labelKey="config_danger_restore_btn" label={props.t('config_danger_restore_btn')} className="btn btn-danger-outline"
                            onFile={file => actions.restoreBackup(file)} />
                    </div>
                    <div className="config-danger-row">
                        <div>
                            <strong data-i18n="profiles_restore_all">{translateUi("profiles_restore_all", "Restaurer tous les profils (ZIP)")}</strong>
                            <p data-i18n="config_danger_restore_all_desc">{window.i18n ? window.i18n.t('config_danger_restore_all_desc') : 'Remplace tous les profils par ceux de l\'archive globale.'}</p>
                        </div>
                        <SettingsFilePicker id="restoreAllProfilesBackupInput" accept=".zip" labelKey="config_danger_restore_btn" label={props.t('config_danger_restore_btn')} className="btn btn-danger-outline" title={props.t('profiles_restore_all_tooltip')}
                            onFile={file => actions.restoreAllProfilesBackup(file)} />
                    </div>
                    <div className="config-danger-row">
                        <div>
                            <strong data-i18n="btn_clear_db">{translateUi("btn_clear_db", "Vider la base de données")}</strong>
                            <p data-i18n="config_danger_clear_desc">{window.i18n ? window.i18n.t('config_danger_clear_desc') : 'Supprime toutes les données du profil actif. Irréversible.'}</p>
                        </div>
                        <button className="btn btn-danger" onClick={() => actions.clearDB()} data-i18n="btn_clear_db">{translateUi("btn_clear_db", "Vider la base de données")}</button>
                    </div>
                </details>
            </SettingsPane>
            <SettingsPane tab="advanced" active={active} query={query}>
                <CurrencySettings base={values.base_currency} ready={ready} rates={rates ?? []} failed={ratesFailed ?? false}
                    t={props.t} service={actions} />
                <div className="config-card" id="configMaintenanceCard">
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg></span> <span data-i18n="config_maintenance_title">{window.i18n ? window.i18n.t('config_maintenance_title') : 'Maintenance'}</span></h3>
                    <p data-i18n="config_maintenance_desc">{window.i18n ? window.i18n.t('config_maintenance_desc') : ''}</p>
                    <div className="config-btn-row">
                        <button className="btn btn-secondary" onClick={() => openWizard()}>
                            <span data-i18n="btn_relaunch_wizard">{window.i18n.t('btn_relaunch_wizard')}</span>
                        </button>
                        <button className="btn btn-secondary" id="btnOpenDataCleanupModal" onClick={() => actions.openDataCleanupModal()}>
                            <span data-i18n="maintenance_cleanup_modal_btn">{(window.i18n && window.i18n.t) ? window.i18n.t('maintenance_cleanup_modal_btn') || "Boîte à Outils d'Assainissement des Données" : "Boîte à Outils d'Assainissement des Données"}</span>
                            <CleanupBadge/>
                        </button>
                    </div>
                </div>
                <DiagnosticsPanel actions={diagnosticsPanel}/>
            </SettingsPane>
    </>;
}
