import {InfoSheet} from './InfoSheet';
import {OverviewPilot} from './OverviewPilot';
import {OverviewAccountSelect,type OverviewAccounts} from './OverviewAccountSelect';
import {ForecastTracking, type TrackingProps} from './ForecastTracking';
export interface OverviewActions {
    selectAccount(id:string):void; showAddModal(): void;
    toggleAutopilotState():Promise<void>; _renderAutopilotWidget():Promise<void>;
}
export interface OverviewProps { actions: OverviewActions; t(key: string): string; sync(): void; money(value:number):string; accounts?:OverviewAccounts; tracking?: TrackingProps }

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
            <div className="cockpit-tracking-container" id="ovCockpitTracking" style={{ display: tracking ? 'block' : 'none' }}>{tracking && <ForecastTracking model={tracking} t={t} />}</div>
            <div className="cockpit-forecast-container" id="ovCockpitForecast"></div>
        </div>
    </div>;
}
