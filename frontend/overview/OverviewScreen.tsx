import {InfoSheet} from './InfoSheet';
import {OverviewPilot} from './OverviewPilot';
import {OverviewAccountSelect,type OverviewAccounts} from './OverviewAccountSelect';
export interface TrackingProps {
    title: string; hint: string; status: string; statusText: string; open: boolean; hintOpen: boolean;
    exercise: boolean; note: string; pace?: { level: string; text: string };
}
export interface OverviewActions {
    selectAccount(id:string):void; showAddModal(): void;
    toggleAutopilotState():Promise<void>; _renderAutopilotWidget():Promise<void>;
    toggleForecastTrackingHint(): void; toggleForecastTracking(): void;
}
export interface OverviewProps { actions: OverviewActions; t(key: string): string; sync(): void; money(value:number):string; accounts?:OverviewAccounts; tracking?: TrackingProps }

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

export function OverviewScreen({ actions, t, sync, tracking, accounts, money }: OverviewProps) {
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
                    <OverviewAccountSelect model={accounts} t={t} money={money} choose={id=>actions.selectAccount(id)} />

                    <button className="btn btn-primary overview-add-btn" onClick={() => actions.showAddModal()} data-i18n-title="btn_add_operation" title={t('btn_add_operation')}>
                        <span className="ov-btn-text-full" data-i18n="btn_add_operation">{t('btn_add_operation')}</span><span className="ov-btn-text-short">{t('overview_operation_short')}</span>
                    </button>
                </div>

                <div className="overview-actions-group" id="ovActionsGroup">

                    <OverviewPilot t={t} money={money} toggle={() => actions.toggleAutopilotState()}
                        expire={() => window.app?._accelerateSyncWatcher?.()} refresh={() => actions._renderAutopilotWidget()}
                        navigate={() => window.app.loadView('autopilot')}/>

                    <button className="overview-bank-sync-btn" style={{ display: 'none' }} onClick={sync} data-i18n-title="bank_sync_run_background_tooltip" title={t('bank_sync_run_background_tooltip')}>
                        <span>⚡</span> <span className="ov-btn-text-full" data-i18n="bank_sync_run_background_btn">{t('bank_sync_run_background_btn')}</span><span className="ov-btn-text-short">{t('overview_sync_short')}</span>
                    </button>
                </div>
            </div>
        </div>


        <InfoSheet t={t}/>
        <div className="cockpit-container" id="ovCockpitContainer">
            <div className="cockpit-gauges-row" id="ovCockpitGauges"></div>
            <section className="ov-point" id="ovPoint" aria-live="polite" hidden></section>
            <div className="cockpit-cards-row" id="ovCockpitCards"></div>
            <div className="cockpit-tracking-container" id="ovCockpitTracking" style={{ display: tracking ? 'block' : 'none' }}>{tracking && <ForecastTracking model={tracking} t={t} actions={actions} />}</div>
            <div className="cockpit-forecast-container" id="ovCockpitForecast"></div>
        </div>
    </div>;
}
