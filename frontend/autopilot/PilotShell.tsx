import type {MouseEvent} from 'react';
import {Icon} from './AutomationSettings';

export interface PilotShellProps {
    actions: {
        showEngagementHud():void; openSettingsDrawer():void; onHeroSwitchClick(event:MouseEvent):void;
        onCylonScannerClick(event:MouseEvent):void; toggleMasterSwitch(enabled:boolean):void;
        toggleReviewSection():void; closeOverrideModal():void; classifyOverrideWithAI(button:HTMLButtonElement):void;
        submitOverride():void;
    };
    statement():void;
    t(key:string):string;
    categoryTrigger:string;
}
export function PilotShell({actions,statement,t,categoryTrigger}:PilotShellProps) {
    return (
        <div className="autopilot-container" style={{maxWidth: "1440px", width: "100%", margin: "0 auto", paddingBottom: "40px", position: "relative"}}>
            {/* Cockpit Take Control / Engagement HUD Overlay */}
            <div id="apMissionMount"></div>

            {/* Header / Cockpit Bar (Contrôles ancrés de manière stable sous le titre) */}
            <div className="view-header-bar ap-header-bar" style={{position: "relative", top: "0", marginTop: "0", paddingTop: "6px", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "14px", marginBottom: "20px"}}>
                <div className="view-header-title-group" style={{display: "flex", alignItems: "center", gap: "12px", width: "100%"}}>
                    <div style={{width: "100%"}}>
                        <h2 className="view-header-title" style={{margin: "0", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap"}}>
                            <span className="ap-header-title-icon" style={{cursor: "pointer", display: "inline-flex", alignItems: "center"}} onClick={() => actions.showEngagementHud()} title={t('autopilot_hud_tooltip')}>
                                <Icon name="steering-wheel" size={24} className="ico-accent" />
                            </span>
                            <span data-i18n="autopilot_control_center_title">{t('autopilot_control_center_title')}</span>
                            <span id="apStatusBadge" className="badge" onClick={() => actions.showEngagementHud()} title={t('autopilot_status_badge_tooltip')} style={{fontSize: "12px", padding: "3px 10px", borderRadius: "12px", verticalAlign: "middle", cursor: "pointer", transition: "transform 0.15s ease"}}></span>
                        </h2>
                        <p style={{margin: "4px 0 0 0", color: "var(--text-muted)", fontSize: "13px"}} data-i18n="autopilot_control_center_desc">
                            {t('autopilot_control_center_desc')}
                        </p>
                    </div>
                </div>
                <div className="autopilot-header-toolbar">
                    {/* Encadré 1 : Relevé Bancaire Automatique */}
                    <div id="apBankSyncGroup" className="autopilot-toolbar-group ap-toolbar-sync-group" style={{display: "none"}}>
                        <div id="apAutoSyncCompact" className="bank-sync-auto-sync-widget-slot"></div>
                    </div>

                    {/* Encadré 2 : Actions Rapides & Automatismes */}
                    <div id="apActionButtonsGroup" className="autopilot-toolbar-group ap-toolbar-actions-group">
                        <button type="button" className="btn ap-header-btn" onClick={statement} title={t('autopilot_view_last_statement_tooltip')}>
                            <span className="ap-btn-icon"><Icon name="receipt" size={16} /></span> <span className="ap-btn-label" data-i18n="autopilot_view_last_statement_btn">{t('autopilot_view_last_statement_btn')}</span>
                        </button>
                        <button type="button" className="btn ap-header-btn" onClick={() => actions.openSettingsDrawer()} title={t('autopilot_settings_btn_title')}>
                            <span className="ap-btn-icon"><Icon name="gear-six" size={14} /></span>
                            <span className="ap-btn-label ap-btn-label-full" data-i18n="autopilot_settings_and_bricks">{t('autopilot_settings_and_bricks')}</span>
                            <span className="ap-btn-label ap-btn-label-short" data-i18n="autopilot_settings_short" style={{display: "none"}}>{t('autopilot_settings_short')}</span>
                            <span id="apActiveBriquesBadge" className="badge ap-briques-badge" style={{fontSize: "12px", background: "rgba(99,102,241,0.15)", color: "var(--accent)", border: "1px solid var(--accent)", padding: "1px 6px", borderRadius: "6px"}}>--/14</span>
                        </button>
                    </div>

                    {/* Hero Master Cockpit Switch (Bouton d'activation Grand Format & Tactile) */}
                    <div id="apHeroMasterSwitch" className="ap-hero-master-switch is-inactive" onClick={event => actions.onHeroSwitchClick(event)} title={t('autopilot_master_toggle_title')}>
                        <div className="ap-hero-switch-knob">
                            <span className="ap-hero-switch-icon-inactive"><Icon name="power" size={16} /></span>
                            <span className="ap-hero-switch-icon-active"><Icon name="steering-wheel" size={18} /></span>
                        </div>
                        <div className="ap-hero-switch-content">
                            <div className="ap-hero-switch-header">
                                <span className="ap-hero-switch-title" data-i18n="autopilot_master_toggle">{t('autopilot_master_toggle')}</span>
                                <span className="ap-hero-switch-dot"></span>
                            </div>
                            <div id="apHeroSwitchStateText" className="ap-hero-switch-state" data-i18n="autopilot_state_standby">{t('autopilot_state_standby')}</div>
                        </div>

                        {/* Slot Compte à Rebours Cylon Scanner (Battlestar Galactica) */}
                        <div id="apHeroCylonScanner" className="ap-cylon-scanner-slot" style={{display: "none", cursor: "pointer"}} onClick={event => actions.onCylonScannerClick(event)} title="Cliquez pour forcer ou inspecter le relevé bancaire">
                            <div className="ap-cylon-track">
                                <div className="ap-cylon-eye"></div>
                            </div>
                            <div className="ap-cylon-content">
                                <span className="ap-cylon-label" data-i18n="autopilot_next_sync_label">{t('autopilot_next_sync_label')}</span>
                                <span id="apHeroCountdownTime" className="ap-cylon-time">--</span>
                            </div>
                        </div>

                        <input type="checkbox" id="apMasterSwitch" style={{display: "none"}} onChange={event => actions.toggleMasterSwitch(event.currentTarget.checked)} />
                    </div>
                </div>
            </div>

            {/* Active Sync Banner if syncing */}
            <div id="apSyncingBanner" style={{display: "none", background: "rgba(99,102,241,0.12)", border: "1px solid var(--accent)", padding: "12px 18px", borderRadius: "10px", marginBottom: "20px", alignItems: "center", gap: "12px"}}>
                <span className="ap-pulse-dot" style={{width: "10px", height: "10px", background: "var(--accent)", borderRadius: "50%", display: "inline-block"}}></span>
                <span style={{fontSize: "13px", fontWeight: "500", color: "var(--text-main)"}} data-i18n="autopilot_sync_in_progress">
                    {t('autopilot_sync_in_progress')}
                </span>
            </div>

            {/* Split Cockpit Layout : 2 Colonnes (Grisé quand inactif) */}
            <div id="apCockpitLayout" className="ap-cockpit-layout" style={{display: "grid", gridTemplateColumns: "290px 1fr", gap: "24px", alignItems: "start"}}>
                {/* COLONNE GAUCHE (290px) : KPIs & Performance + Rôle & Philosophie */}
                <div className="ap-left-column" style={{display: "flex", flexDirection: "column", gap: "18px"}}>
                    <div className="ap-kpi-panel">
                        <div className="ap-kpi-panel-header">
                            <span className="ap-kpi-panel-icon"><Icon name="gauge" size={16} /></span>
                            <div>
                                <h3 className="ap-kpi-panel-title" data-i18n="autopilot_kpi_panel_title">{t('autopilot_kpi_panel_title')}</h3>
                                <p className="ap-kpi-panel-subtitle" data-i18n="autopilot_kpi_panel_subtitle">{t('autopilot_kpi_panel_subtitle')}</p>
                            </div>
                        </div>

                        <div id="apPerformanceCounters" style={{display: "contents"}}></div>

                        {/* System & Sync Info Footer */}
                        <div className="ap-kpi-status-list">
                            <div className="ap-kpi-status-row">
                                <span className="ap-kpi-status-label" data-i18n="autopilot_kpi_vault_label">{t('autopilot_kpi_vault_label')}</span>
                                <span id="apVaultStatusInline" className="ap-kpi-status-val">--</span>
                            </div>
                            <div className="ap-kpi-status-row">
                                <span className="ap-kpi-status-label" data-i18n="autopilot_kpi_last_sync_label">{t('autopilot_kpi_last_sync_label')}</span>
                                <span id="apLastExecTime" className="ap-kpi-status-val">--</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* COLONNE DROITE (1fr) : Tables et Données */}
                <div className="ap-right-column" style={{display: "flex", flexDirection: "column", gap: "20px", minWidth: "0"}}>
                    {/* Section 2.5 : Opérations à vérifier (Revue manuelle) */}
                    <div id="apReviewSection" className="ap-collapsible-card" style={{border: "1px solid rgba(245, 158, 11, 0.35)", background: "var(--bg-card, var(--bg-surface))"}}>
                        <div className="ap-collapsible-header" onClick={() => actions.toggleReviewSection()}>
                            <div className="ap-collapsible-title-group">
                                <span className="ap-collapsible-icon" style={{color: "#f59e0b"}}><Icon name="warning-circle" size={16} /></span>
                                <div>
                                    <h3 className="ap-collapsible-title" data-i18n="autopilot_review_title">
                                        {t('autopilot_review_title')}
                                    </h3>
                                    <p className="ap-collapsible-subtitle" data-i18n="autopilot_review_subtitle">
                                        {t('autopilot_review_subtitle')}
                                    </p>
                                </div>
                            </div>
                            <div className="ap-collapsible-actions">
                                <span id="apReviewSummaryPill" className="ap-summary-pill" style={{background: "rgba(245, 158, 11, 0.15)", color: "#f59e0b", border: "1px solid rgba(245, 158, 11, 0.3)"}} data-i18n="autopilot_review_pill_initial">{t('autopilot_review_pill_initial')}</span>
                                <span id="apReviewChevron" className="ap-chevron">▾</span>
                            </div>
                        </div>
                        <div id="apReviewContent" className="ap-collapsible-content" style={{padding: "12px 14px"}}>
                            <div id="apReviewListContainer" style={{padding: "0"}}>
                                {/* Injected dynamically */}
                            </div>
                        </div>
                    </div>

                    {/* Section 3 : Decision Feed Section (Main Volet) */}
                    <div id="apDecisionCard" className="ap-collapsible-card"></div>

                    {/* Section 4 : Atelier des Règles & Apprentissages - Rétractable */}
                    <div id="apWorkshopMount" style={{display: "contents"}}></div>

            {/* Volet Rôle & Philosophie de l'Auto-Pilote (Bas de page) */}
            <div className="ap-role-card ap-role-card-bottom" style={{marginTop: "24px"}}>
                <div className="ap-role-card-header">
                    <div className="ap-role-header-left">
                        <span className="ap-role-card-icon"><Icon name="compass" size={15} /></span>
                        <div>
                            <h3 className="ap-role-card-title" data-i18n="autopilot_role_card_title">{t('autopilot_role_card_title')}</h3>
                            <p className="ap-role-card-subtitle" data-i18n="autopilot_role_card_subtitle">{t('autopilot_role_card_subtitle')}</p>
                        </div>
                    </div>
                    <span className="ap-role-badge-optional" data-i18n="autopilot_role_badge_optional">{t('autopilot_role_badge_optional')}</span>
                </div>

                <div className="ap-role-quote" data-i18n="autopilot_role_summary_quote">
                    {t('autopilot_role_summary_quote')}
                </div>

                <div className="ap-role-pillars">
                    <div className="ap-role-pillar-item">
                        <span className="ap-role-pillar-icon"><Icon name="target" size={20} /></span>
                        <div className="ap-role-pillar-content">
                            <div className="ap-role-pillar-title" data-i18n="autopilot_role_pillar_orchestrator_title">{t('autopilot_role_pillar_orchestrator_title')}</div>
                            <p className="ap-role-pillar-desc" data-i18n="autopilot_role_pillar_orchestrator_desc">{t('autopilot_role_pillar_orchestrator_desc')}</p>
                        </div>
                    </div>

                    <div className="ap-role-pillar-item">
                        <span className="ap-role-pillar-icon"><Icon name="bird" size={20} /></span>
                        <div className="ap-role-pillar-content">
                            <div className="ap-role-pillar-title" data-i18n="autopilot_role_pillar_dispensable_title">{t('autopilot_role_pillar_dispensable_title')}</div>
                            <p className="ap-role-pillar-desc" data-i18n="autopilot_role_pillar_dispensable_desc">{t('autopilot_role_pillar_dispensable_desc')}</p>
                        </div>
                    </div>

                    <div className="ap-role-pillar-item">
                        <span className="ap-role-pillar-icon"><Icon name="gear-six" size={20} /></span>
                        <div className="ap-role-pillar-content">
                            <div className="ap-role-pillar-title" data-i18n="autopilot_role_pillar_modular_title">{t('autopilot_role_pillar_modular_title')}</div>
                            <p className="ap-role-pillar-desc" data-i18n="autopilot_role_pillar_modular_desc">{t('autopilot_role_pillar_modular_desc')}</p>
                        </div>
                    </div>

                    <div className="ap-role-pillar-item">
                        <span className="ap-role-pillar-icon">↩️</span>
                        <div className="ap-role-pillar-content">
                            <div className="ap-role-pillar-title" data-i18n="autopilot_role_pillar_reversible_title">{t('autopilot_role_pillar_reversible_title')}</div>
                            <p className="ap-role-pillar-desc" data-i18n="autopilot_role_pillar_reversible_desc">{t('autopilot_role_pillar_reversible_desc')}</p>
                        </div>
                    </div>
                </div>

                <div style={{display: "flex", justifyContent: "flex-end", marginTop: "4px"}}>
                    <button type="button" className="ap-role-action-btn" onClick={() => actions.openSettingsDrawer()} style={{width: "auto", padding: "8px 18px"}}>
                        <Icon name="gear-six" size={14} /> <span data-i18n="autopilot_role_manage_bricks_btn">{t('autopilot_role_manage_bricks_btn')}</span>
                    </button>
                </div>
            </div>
            </div>
        </div>

        <div id="apDrawerMount"></div>

        {/* Override Modal */}
        <div id="apOverrideModal" className="modal-overlay ap-override-overlay" style={{display: "none"}} onClick={event => {if (event.target === event.currentTarget) actions.closeOverrideModal();}}>
            <div className="modal modal-content ap-override-modal">
                {/* En-tête */}
                <div className="ap-override-header">
                    <div className="ap-override-title-group">
                        <div className="ap-override-icon-badge"><Icon name="pencil-simple" size={14} /></div>
                        <div>
                            <h3 className="ap-override-title" data-i18n="autopilot_override_modal_title">
                                {t('autopilot_override_modal_title')}
                            </h3>
                            <p className="ap-override-subtitle" data-i18n="autopilot_override_modal_subtitle">
                                {t('autopilot_override_modal_subtitle')}
                            </p>
                        </div>
                    </div>
                    <button type="button" className="ap-override-close-btn" onClick={() => actions.closeOverrideModal()} title={t('btn_close')}>&times;</button>
                </div>

                {/* Corps de formulaire */}
                <div className="ap-override-body">
                    <input type="hidden" id="overrideMode" defaultValue="decision" />
                    <input type="hidden" id="overrideDecisionId" />
                    <input type="hidden" id="overrideTxId" />
                    <input type="hidden" id="overrideTargetForecastId" />

                    {/* Candidats prévisions détectés (mode review) */}
                    <div id="overrideCandidateForecastsContainer" style={{display: "none", marginBottom: "16px"}}></div>

                    {/* Champ Libellé */}
                    <div className="ap-override-field">
                        <div className="ap-override-label-row">
                            <label htmlFor="overrideDescription" className="ap-override-label" data-i18n="autopilot_override_field_label">
                                {t('autopilot_override_field_label')}
                            </label>
                            <span className="ap-override-label-hint" data-i18n="autopilot_override_label_hint">
                                {t('autopilot_override_label_hint')}
                            </span>
                        </div>
                        <div className="ap-override-input-wrap">
                            <input type="text" id="overrideDescription" className="input-styled" autoComplete="off" onKeyDown={event => {if (event.key === 'Enter') actions.submitOverride();}} />
                        </div>
                    </div>

                    {/* Champ Catégorie */}
                    <div className="ap-override-field">
                        <div className="ap-override-label-row">
                            <label htmlFor="overrideCategory" className="ap-override-label" data-i18n="autopilot_override_field_category">
                                {t('autopilot_override_field_category')}
                            </label>
                            <span className="ap-override-label-hint" data-i18n="autopilot_override_cat_hint">
                                {t('autopilot_override_cat_hint')}
                            </span>
                        </div>
                        <div style={{display: "flex", gap: "8px", alignItems: "center"}}>
                            <div id="overrideCategoryContainer" style={{flex: "1"}} dangerouslySetInnerHTML={{__html:categoryTrigger}} />
                            <button type="button"
                                    id="btnOverrideAiClassify"
                                    className="ap-override-ai-btn"
                                    onClick={event => actions.classifyOverrideWithAI(event.currentTarget)}
                                    title={t('smart_label_ai_suggest_cat_tooltip')}>
                                <Icon name="sparkle" size={14} />
                            </button>
                        </div>
                    </div>

                    {/* Champ Montant */}
                    <div className="ap-override-field">
                        <div className="ap-override-label-row">
                            <label htmlFor="overrideAmount" className="ap-override-label" data-i18n="autopilot_override_field_amount">
                                {t('autopilot_override_field_amount')}
                            </label>
                            <span className="ap-override-label-hint" data-i18n="autopilot_override_amount_hint">
                                {t('autopilot_override_amount_hint')}
                            </span>
                        </div>
                        <div className="ap-override-input-wrap">
                            <input type="number" id="overrideAmount" step="0.01" className="input-styled privacy-blur" style={{paddingRight: "32px", fontWeight: "600"}} onKeyDown={event => {if (event.key === 'Enter') actions.submitOverride();}} />
                            <span className="ap-override-input-icon" style={{fontWeight: "700"}}>€</span>
                        </div>
                    </div>

                    {/* Paiement via un intermédiaire (PayPal…) : explication à la place de la case */}
                    <div id="overrideGatewayNote" className="gw-note" style={{display: "none"}}></div>

                    {/* Carte Option Mémorisation Règle */}
                    <label className="ap-override-rule-card" id="overrideLearnCard" htmlFor="overrideLearnRule">
                        <input type="checkbox" id="overrideLearnRule" defaultChecked />
                        <div>
                            <span className="ap-override-rule-title" data-i18n="autopilot_override_learn_rule">
                                {t('autopilot_override_learn_rule')}
                            </span>
                            <span className="ap-override-rule-desc" data-i18n="autopilot_override_learn_rule_desc">
                                {t('autopilot_override_learn_rule_desc')}
                            </span>
                        </div>
                    </label>
                </div>

                {/* Pied de page / Actions */}
                <div className="ap-override-footer">
                    <button type="button" className="btn btn-secondary" onClick={() => actions.closeOverrideModal()} data-i18n="btn_cancel">
                        {t('btn_cancel')}
                    </button>
                    <button type="button" id="btnSubmitOverride" className="btn btn-primary" onClick={() => actions.submitOverride()} style={{display: "inline-flex", alignItems: "center", gap: "6px"}}>
                        <Icon name="floppy-disk" size={14} />
                        <span data-i18n="btn_save">{t('btn_save')}</span>
                    </button>
                </div>
            </div>
        </div>
        </div>
    );
}
