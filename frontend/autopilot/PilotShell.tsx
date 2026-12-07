import {switchedCount} from './automationRules';
import {AutoSyncSchedule} from '../banking/AutoSyncSchedule';
import {SyncCountdown} from './SyncCountdown';
import {RestorePromptHost} from './RestoreOptions';
import {OverridePanelHost} from './OverridePanel';
import {useEffect, useImperativeHandle, useRef, useState, type MouseEvent, type ReactNode, type Ref} from 'react';
import {automationCount, Icon} from './AutomationSettings';
import type {Status} from './status';
import {LastCycle, MasterSwitch, pilotPresentation} from './PilotStatusControls';

export interface PilotShellProps {
    actions: {
        showEngagementHud():void; openSettingsDrawer():void; refresh():Promise<void> | void;
        onCylonScannerClick(event:MouseEvent):void; toggleMasterSwitch(enabled:boolean):Promise<void> | void;
    };
    panels?: Partial<Record<"mission" | "metrics" | "review" | "feed" | "rules" | "drawer", ReactNode>>;
    reviewRef?:Ref<{reveal():void}>;
    statement():void;
    t(key:string):string;
}
export function PilotShell({actions,statement,t,reviewRef,panels}:PilotShellProps) {
    const [status, setStatus] = useState<Status | null>(null);
    const [reviewCount, setReviewCount] = useState<number | null>(null);
    const [syncing, setSyncing] = useState(false);
    const [retryReview, setRetryReview] = useState<(() => void) | null>(null);
    const [engaged, setEngaged] = useState(false);
    const enabled = !!status?.is_enabled;
    const active = switchedCount(status?.managed_subtoggles);
    useImperativeHandle(pilotPresentation, () => ({
        setStatus(next) { setStatus(next); setSyncing(!!next.is_syncing); },
        retryReview: retry => setRetryReview(() => retry),
        setReviewCount, setSyncing, engage: () => setEngaged(true),
    }), []);
    useEffect(() => {
        if (!retryReview) return;
        const timer = window.setTimeout(retryReview, 4000);
        return () => window.clearTimeout(timer);
    }, [retryReview]);
    useEffect(() => {
        const refresh = () => { void actions.refresh(); };
        const events = ['bank_sync_completed', 'autopilot_updated', 'transactions_updated'];
        events.forEach(name => window.addEventListener(name, refresh));
        return () => events.forEach(name => window.removeEventListener(name, refresh));
    }, [actions]);
    const section = useRef<HTMLDivElement>(null);
    const [roleOpen,setRoleOpen] = useState(() => typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 901px)').matches);
    const [collapsed,setCollapsed] = useState(() => {
        try { return localStorage.getItem('autopilot_collapse_review') === '1'; }
        catch { return false; }
    });
    useImperativeHandle(reviewRef, () => ({
        reveal() {
            setCollapsed(false);
            section.current?.scrollIntoView({behavior:'smooth', block:'center'});
        },
    }), []);
    function toggleReview() {
        setCollapsed(!collapsed);
        try { localStorage.setItem('autopilot_collapse_review', collapsed ? '0' : '1'); }
        catch { /* La préférence reste disponible pendant la session. */ }
    }
    return (
        <div className="autopilot-container" style={{maxWidth: "1440px", width: "100%", margin: "0 auto", paddingBottom: "40px", position: "relative"}}>
            {/* Cockpit Take Control / Engagement HUD Overlay */}
            <div id="apMissionMount">{panels?.mission}</div>

            {/* Header / Cockpit Bar (Contrôles ancrés de manière stable sous le titre) */}
            <div className="view-header-bar ap-header-bar" style={{position: "relative", top: "0", marginTop: "0", paddingTop: "6px", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "14px", marginBottom: "20px"}}>
                <div className="view-header-title-group" style={{display: "flex", alignItems: "center", gap: "12px", width: "100%"}}>
                    <div style={{width: "100%"}}>
                        <h2 className="view-header-title" style={{margin: "0", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap"}}>
                            <button type="button" className="ap-header-title-icon" style={{background:'none', border:0, padding:0, cursor:'pointer', display:'inline-flex', alignItems:'center'}} onClick={() => actions.showEngagementHud()} title={t('autopilot_hud_tooltip')}>
                                <Icon name="steering-wheel" size={24} className="ico-accent" />
                            </button>
                            <span data-i18n="autopilot_control_center_title">{t('autopilot_control_center_title')}</span>
                            <button type="button" id="apStatusBadge" className="badge" onClick={() => actions.showEngagementHud()}
                                title={t(enabled ? 'autopilot_status_active_tooltip' : 'autopilot_status_badge_tooltip')}
                                style={{fontFamily:'inherit',fontSize:12,padding:'3px 10px',borderRadius:12,verticalAlign:'middle',cursor:'pointer',transition:'transform 0.15s ease',
                                    background:enabled ? 'rgba(16,185,129,0.15)' : 'rgba(107,114,128,0.15)',color:enabled ? '#10b981' : '#9ca3af',
                                    border:'1px solid '+(enabled ? '#10b981' : '#6b7280')}}>{status && t(enabled ? 'autopilot_status_active' : 'autopilot_status_inactive')}</button>
                        </h2>
                        <p style={{margin: "4px 0 0 0", color: "var(--text-muted)", fontSize: "13px"}} data-i18n="autopilot_control_center_desc">
                            {t('autopilot_control_center_desc')}
                        </p>
                    </div>
                </div>
                <div className="autopilot-header-toolbar">
                    {/* Encadré 1 : Relevé Bancaire Automatique */}
                    <AutoSyncSchedule t={t} pilot/>

                    {/* Encadré 2 : Actions Rapides & Automatismes */}
                    <div id="apActionButtonsGroup" className="autopilot-toolbar-group ap-toolbar-actions-group">
                        <button type="button" className="btn ap-header-btn" onClick={statement} title={t('autopilot_view_last_statement_tooltip')}>
                            <span className="ap-btn-icon"><Icon name="receipt" size={16} /></span> <span className="ap-btn-label" data-i18n="autopilot_view_last_statement_btn">{t('autopilot_view_last_statement_btn')}</span>
                        </button>
                        <button type="button" className="btn ap-header-btn" onClick={() => actions.openSettingsDrawer()} title={t('autopilot_settings_btn_title')}>
                            <span className="ap-btn-icon"><Icon name="gear-six" size={14} /></span>
                            <span className="ap-btn-label ap-btn-label-full" data-i18n="autopilot_settings_and_bricks">{t('autopilot_settings_and_bricks')}</span>
                            <span className="ap-btn-label ap-btn-label-short" data-i18n="autopilot_settings_short" style={{display: "none"}}>{t('autopilot_settings_short')}</span>
                            <span id="apActiveBriquesBadge" title={status ? t('autopilot_header_briques_badge_tooltip').replace('{active}', String(active)).replace('{total}', String(automationCount)) : undefined} className="badge ap-briques-badge" style={{fontSize: "12px", background: "rgba(99,102,241,0.15)", color: "var(--accent)", border: "1px solid var(--accent)", padding: "1px 6px", borderRadius: "6px"}}>{status ? active : '--'}/{automationCount}</span>
                        </button>
                    </div>

                    {/* Hero Master Cockpit Switch (Bouton d'activation Grand Format & Tactile) */}
                    <MasterSwitch status={status} t={t} change={enabled => actions.toggleMasterSwitch(enabled)}>
                        <SyncCountdown t={t} inspect={event => actions.onCylonScannerClick(event)} unlock={() => window.BankSyncView?.unlockVaultManually()}/>
                    </MasterSwitch>
                </div>
            </div>

            {/* Active Sync Banner if syncing */}
            <div id="apSyncingBanner" style={{display: syncing ? "flex" : "none", background: "rgba(99,102,241,0.12)", border: "1px solid var(--accent)", padding: "12px 18px", borderRadius: "10px", marginBottom: "20px", alignItems: "center", gap: "12px"}}>
                <span className="ap-pulse-dot" style={{width: "10px", height: "10px", background: "var(--accent)", borderRadius: "50%", display: "inline-block"}}></span>
                <span style={{fontSize: "13px", fontWeight: "500", color: "var(--text-main)"}} data-i18n="autopilot_sync_in_progress">
                    {t('autopilot_sync_in_progress')}
                </span>
            </div>

            {/* Split Cockpit Layout : 2 Colonnes (Grisé quand inactif) */}
            <div id="apCockpitLayout" className={'ap-cockpit-layout' + (status ? enabled ? ' is-ap-active' : ' is-ap-inactive' : '')} style={{display: "grid", gridTemplateColumns: "290px 1fr", gap: "24px", alignItems: "start"}}>
                {/* COLONNE GAUCHE (290px) : KPIs & Performance + Rôle & Philosophie */}
                <div className="ap-left-column" style={{display: "flex", flexDirection: "column", gap: "18px"}}>
                    <div className={'ap-kpi-panel' + (engaged ? ' ap-panel-engaged' : '')}
                        onAnimationEnd={event => { if (event.target === event.currentTarget) setEngaged(false); }}>
                        <div className="ap-kpi-panel-header">
                            <span className="ap-kpi-panel-icon"><Icon name="gauge" size={16} /></span>
                            <div>
                                <h3 className="ap-kpi-panel-title" data-i18n="autopilot_kpi_panel_title">{t('autopilot_kpi_panel_title')}</h3>
                                <p className="ap-kpi-panel-subtitle" data-i18n="autopilot_kpi_panel_subtitle">{t('autopilot_kpi_panel_subtitle')}</p>
                            </div>
                        </div>

                        <div id="apPerformanceCounters" style={{display: "contents"}}>{panels?.metrics}</div>

                        {/* System & Sync Info Footer */}
                        <div className="ap-kpi-status-list">
                            <div className="ap-kpi-status-row">
                                <span className="ap-kpi-status-label" data-i18n="autopilot_kpi_vault_label">{t('autopilot_kpi_vault_label')}</span>
                                <span id="apVaultStatusInline" className="ap-kpi-status-val">--</span>
                            </div>
                            <div className="ap-kpi-status-row">
                                <span className="ap-kpi-status-label" data-i18n="autopilot_kpi_last_sync_label">{t('autopilot_kpi_last_sync_label')}</span>
                                <LastCycle status={status} t={t} />
                            </div>
                        </div>
                    </div>
                </div>

                {/* COLONNE DROITE (1fr) : Tables et Données */}
                <div className="ap-right-column" style={{display: "flex", flexDirection: "column", gap: "20px", minWidth: "0"}}>
                    {/* Section 2.5 : Opérations à vérifier (Revue manuelle) */}
                    <div ref={section} id="apReviewSection" className={collapsed ? "ap-collapsible-card collapsed" : "ap-collapsible-card"} style={{border: "1px solid rgba(245, 158, 11, 0.35)", background: "var(--bg-card, var(--bg-surface))"}}>
                        <div className="ap-collapsible-header" role="button" tabIndex={0} aria-expanded={!collapsed} aria-controls="apReviewContent" aria-labelledby="apReviewTitle"
                            onClick={toggleReview} onKeyDown={event => {
                                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleReview(); }
                            }}>
                            <div className="ap-collapsible-title-group">
                                <span className="ap-collapsible-icon" style={{color: "#f59e0b"}}><Icon name="warning-circle" size={16} /></span>
                                <div>
                                    <h3 id="apReviewTitle" className="ap-collapsible-title" data-i18n="autopilot_review_title">
                                        {t('autopilot_review_title')}
                                    </h3>
                                    <p className="ap-collapsible-subtitle" data-i18n="autopilot_review_subtitle">
                                        {t('autopilot_review_subtitle')}
                                    </p>
                                </div>
                            </div>
                            <div className="ap-collapsible-actions">
                                <span id="apReviewSummaryPill" className="ap-summary-pill" style={{
                                    background:reviewCount === 0 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.15)',
                                    color:reviewCount === 0 ? '#10b981' : '#f59e0b', border:'1px solid '+(reviewCount === 0 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)')}}>
                                    {reviewCount === null ? t('autopilot_review_pill_initial') : t('autopilot_review_count_badge').replace('{count}', String(reviewCount))}
                                </span>
                                <span id="apReviewChevron" className="ap-chevron">▾</span>
                            </div>
                        </div>
                        <div id="apReviewContent" className="ap-collapsible-content" style={{padding: "12px 14px"}}>
                            <div id="apReviewListContainer" style={{padding: "0"}}>
                                {panels?.review}
                            </div>
                        </div>
                    </div>

                    {/* Section 3 : Decision Feed Section (Main Volet) */}
                    <div id="apDecisionCard" className="ap-collapsible-card">{panels?.feed}</div>

                    {/* Section 4 : Atelier des Règles & Apprentissages - Rétractable */}
                    <div id="apWorkshopMount" style={{display: "contents"}}>{panels?.rules}</div>

            {/* Volet Rôle & Philosophie de l'Auto-Pilote (Bas de page) */}
            {/* Replié sur téléphone : le texte de présentation allongeait la page de plusieurs écrans */}
            <details className="ap-role-card ap-role-card-bottom" style={{marginTop: "24px"}} open={roleOpen}
                onToggle={event => setRoleOpen(event.currentTarget.open)}>
                <summary className="ap-role-card-header">
                    <div className="ap-role-header-left">
                        <span className="ap-role-card-icon"><Icon name="compass" size={15} /></span>
                        <div>
                            <h3 className="ap-role-card-title" data-i18n="autopilot_role_card_title">{t('autopilot_role_card_title')}</h3>
                            <p className="ap-role-card-subtitle" data-i18n="autopilot_role_card_subtitle">{t('autopilot_role_card_subtitle')}</p>
                        </div>
                    </div>
                    <span className="ap-role-badge-optional" data-i18n="autopilot_role_badge_optional">{t('autopilot_role_badge_optional')}</span>
                </summary>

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
                        <span className="ap-role-pillar-icon"><Icon name="arrow-counter-clockwise" size={20} /></span>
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
            </details>
            </div>
        </div>

        <div id="apDrawerMount">{panels?.drawer}</div>

        <RestorePromptHost/>
        <OverridePanelHost t={t}/>
        </div>
    );
}
