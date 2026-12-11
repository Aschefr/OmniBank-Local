import {HealthBadge,type HealthSnapshot} from './HealthBadge';
import {BackgroundSyncButton} from '../banking/BackgroundSyncButton';
import {OverviewPointPanel} from './overviewPoint';
import {InfoSheet} from './InfoSheet';
import {OverviewPilot} from './OverviewPilot';
import {OverviewAccountSelect,type OverviewAccounts} from './OverviewAccountSelect';
import {ForecastTracking, type TrackingProps} from './ForecastTracking';
import {LineIcon} from '../layout/LineIcon';
export interface OverviewActions {
    selectAccount(id:string):void; showAddModal(): void;
    toggleAutopilotState():Promise<void>; _renderAutopilotWidget():Promise<void>;
}
export interface OverviewProps { actions: OverviewActions; t(key: string): string; sync(): void; money(value:number):string; accounts?:OverviewAccounts; tracking?: TrackingProps; health?:HealthSnapshot }

export function OverviewScreen({ actions, t, sync, tracking, accounts, money, health }: OverviewProps) {
    return <div id="overviewRoot" className="overview-root cockpit-active">

        <div className="overview-top-bar">
            <div className="overview-header-main">
                <div className="overview-title-group">
                    <h2 className="overview-main-title"><LineIcon name="gauge" size={20} className="view-title-ico" /> <span data-i18n="nav_cockpit">{t('nav_cockpit')}</span></h2>
                    <div id="ovOrgTag" className="overview-org-tag" style={{ display: 'none' }}><LineIcon name="buildings"/> <span data-i18n="overview_org_badge">{t('overview_org_badge')}</span></div>
                    <HealthBadge model={health} t={t} money={money}/>
                </div>
            </div>
            <div className="overview-controls-bar">
                <div className="overview-controls-row-primary">
                    <OverviewAccountSelect model={accounts} t={t} money={money} choose={id=>actions.selectAccount(id)} />

                    <button className="btn btn-primary overview-add-btn" onClick={() => actions.showAddModal()} data-i18n-title="btn_add_operation" title={t('btn_add_operation')}>
                        <LineIcon name="plus" /><span className="ov-btn-text-full" data-i18n="btn_add_operation">{t('btn_add_operation')}</span><span className="ov-btn-text-short">{t('overview_operation_short')}</span>
                    </button>
                </div>

                <div className="overview-actions-group" id="ovActionsGroup">

                    <OverviewPilot t={t} money={money} toggle={() => actions.toggleAutopilotState()}
                        expire={() => window.app?._accelerateSyncWatcher?.()} refresh={() => actions._renderAutopilotWidget()}
                        navigate={() => window.app.loadView('autopilot')}/>

                    <BackgroundSyncButton cockpit t={t} run={sync} />
                </div>
            </div>
        </div>


        <InfoSheet t={t}/>
        <div className="cockpit-container" id="ovCockpitContainer">
            <div className="cockpit-gauges-row" id="ovCockpitGauges"></div>
            <OverviewPointPanel/>
            <div className="cockpit-cards-row" id="ovCockpitCards"></div>
            <div className="cockpit-tracking-container" id="ovCockpitTracking" style={{ display: tracking ? 'block' : 'none' }}>{tracking && <ForecastTracking model={tracking} t={t} />}</div>
            <div className="cockpit-forecast-container" id="ovCockpitForecast"></div>
        </div>
    </div>;
}
