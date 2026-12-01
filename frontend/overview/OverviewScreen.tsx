export interface TrackingProps {
    title: string; hint: string; status: string; statusText: string; open: boolean; hintOpen: boolean;
    exercise: boolean; note: string; pace?: { level: string; text: string };
}
export interface OverviewActions {
    toggleAccountDropdown(event: React.MouseEvent): void; showAddModal(): void; handleAutopilotBtnClick(event: React.MouseEvent): void;
    showAutopilotPopover(): void; closeAutopilotPopover(): void; scheduleHideAutopilotPopover(): void; keepAutopilotPopoverOpen(): void;
    toggleForecastTrackingHint(): void; toggleForecastTracking(): void;
}
export interface OverviewProps { actions: OverviewActions; t(key: string): string; sync(): void; tracking?: TrackingProps }

function ForecastTracking({ model, actions, t }: Pick<OverviewProps, 'actions'|'t'> & { model: TrackingProps }) {
    return <>
        <div className="cockpit-tracking-head"><div className="cockpit-tracking-summary">
            <h3 className="cockpit-tracking-title" title={model.hint}>{model.title}</h3>
            <button type="button" className="cockpit-tracking-info" title={model.hint} aria-label={model.hint} aria-expanded={model.hintOpen} onClick={() => actions.toggleForecastTrackingHint()}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
            </button><span className={'cockpit-tracking-status is-' + model.status}>{model.statusText}</span>
        </div><button type="button" className="cockpit-tracking-toggle" aria-expanded={model.open} onClick={() => actions.toggleForecastTracking()}>{t(model.open ? 'cockpit_track_hide' : 'cockpit_track_show')}</button></div>
        {model.hintOpen && <p className="cockpit-tracking-hint">{model.hint}</p>}
        {model.pace && <p className={'cockpit-tracking-pace is-' + model.pace.level}>{model.pace.text}</p>}
        {model.open && <><div className="cockpit-tracking-chart"><canvas id="ovTrackingCanvas" role="img" aria-label={model.title + ' : ' + model.statusText} /></div>
            <div className="cockpit-tracking-foot"><span className="cockpit-tracking-legend"><span className="cockpit-tracking-key is-real" />{t('cockpit_track_legend_real')}
                <span className="cockpit-tracking-key is-forecast" />{t('cockpit_track_legend_forecast')}</span><span className="cockpit-tracking-note">{model.note}</span></div>
            <p className="cockpit-tracking-explain">{t(model.exercise ? 'cockpit_track_explain_org' : 'cockpit_track_explain')}</p></>}
    </>;
}

export function OverviewScreen({ actions, t, sync, tracking }: OverviewProps) {
    return <div id="overviewRoot" className="overview-root cockpit-active">

        <div className="overview-top-bar">
            <div className="overview-header-main">
                <div className="overview-title-group">
                    <h2 className="overview-main-title">🎛️ <span data-i18n="nav_cockpit">{t('nav_cockpit')}</span></h2>
                    <div id="ovOrgTag" className="overview-org-tag" style={{ display: 'none' }}>🏢 <span data-i18n="overview_org_badge">{t('overview_org_badge')}</span></div>
                    <div id="ovHealthBadge" className="overview-health-badge">—</div>
                </div>
            </div>
            <div className="overview-controls-bar">
                <div className="overview-controls-row-primary">
                    <div id="ovAccountSelect" className="overview-acc-dropdown">
                        <button type="button" className="overview-acc-trigger" onClick={event => actions.toggleAccountDropdown(event)} aria-haspopup="listbox" aria-expanded="false">
                            <span className="overview-acc-icon" id="ovAccountTriggerIcon">🏦</span>
                            <span className="overview-acc-label" id="ovAccountTriggerLabel">{t('overview_filter_all_accounts')}</span>
                            <span className="overview-acc-chevron">▼</span>
                        </button>
                        <div className="overview-acc-menu" id="ovAccountMenu" role="listbox" style={{ display: 'none' }}></div>
                    </div>

                    <button className="btn btn-primary overview-add-btn" onClick={() => actions.showAddModal()} data-i18n-title="btn_add_operation" title={t('btn_add_operation')}>
                        <span className="ov-btn-text-full" data-i18n="btn_add_operation">{t('btn_add_operation')}</span><span className="ov-btn-text-short">{t('overview_operation_short')}</span>
                    </button>
                </div>

                <div className="overview-actions-group" id="ovActionsGroup">

                    <div className="overview-autopilot-widget" id="ovAutopilotWidget">
                        <button type="button"
                                className="overview-autopilot-btn is-inactive"
                                id="ovAutopilotBtn"
                                onClick={event => actions.handleAutopilotBtnClick(event)}
                                onMouseEnter={() => { if (window.innerWidth > 1024) actions.showAutopilotPopover(); }}
                                onMouseLeave={() => actions.scheduleHideAutopilotPopover()}
                                aria-haspopup="dialog"
                                aria-expanded="false"
                                data-i18n-title="overview_autopilot_btn"
                                title={t('overview_autopilot_btn')}>
                            <span className="overview-autopilot-icon">
                                <svg className="ov-autopilot-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="12" cy="12" r="9.5"></circle>
                                    <circle cx="12" cy="12" r="3"></circle>
                                    <line x1="12" y1="15" x2="12" y2="21.5"></line>
                                    <line x1="2.5" y1="12" x2="9" y2="12"></line>
                                    <line x1="15" y1="12" x2="21.5" y2="12"></line>
                                </svg>
                            </span>
                            <span className="overview-autopilot-label" id="ovAutopilotLabel" data-i18n="overview_autopilot_btn">{t('overview_autopilot_btn')}</span>
                            <span className="overview-autopilot-dot" id="ovAutopilotDot"></span>
                            <span className="overview-autopilot-timer-chip" id="ovAutopilotTimerChip" style={{ display: 'none' }}></span>
                            <span className="overview-autopilot-badge" id="ovAutopilotBadge" style={{ display: 'none' }}>0</span>
                        </button>
                        <div id="ovAutopilotBackdrop" className="ov-autopilot-backdrop" style={{ display: 'none' }} onClick={() => actions.closeAutopilotPopover()}></div>
                        <div className="overview-autopilot-popover"
                             id="ovAutopilotPopover"
                             style={{ display: 'none' }}
                             role="dialog"
                             onMouseEnter={() => actions.keepAutopilotPopoverOpen()}
                             onMouseLeave={() => actions.scheduleHideAutopilotPopover()}>
                            <div className="ov-ap-popover-body" style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>
                                <span>⏳ {t('loading')}</span>
                            </div>
                        </div>
                    </div>

                    <button className="overview-bank-sync-btn" style={{ display: 'none' }} onClick={sync} data-i18n-title="bank_sync_run_background_tooltip" title={t('bank_sync_run_background_tooltip')}>
                        <span>⚡</span> <span className="ov-btn-text-full" data-i18n="bank_sync_run_background_btn">{t('bank_sync_run_background_btn')}</span><span className="ov-btn-text-short">{t('overview_sync_short')}</span>
                    </button>
                </div>
            </div>
        </div>


        <div className="cockpit-container" id="ovCockpitContainer">
            <div className="cockpit-gauges-row" id="ovCockpitGauges"></div>
            <section className="ov-point" id="ovPoint" aria-live="polite" hidden></section>
            <div className="cockpit-cards-row" id="ovCockpitCards"></div>
            <div className="cockpit-tracking-container" id="ovCockpitTracking" style={{ display: tracking ? 'block' : 'none' }}>{tracking && <ForecastTracking model={tracking} t={t} actions={actions} />}</div>
            <div className="cockpit-forecast-container" id="ovCockpitForecast"></div>
        </div>
    </div>;
}
