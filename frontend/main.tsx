import {exportControls} from './analytics/ExportControls';
import {SettingsPage, type SettingsCallbacks} from './settings/SettingsPage';
import {bankReview} from './banking/review';
import {budgetModals} from './budgets/modals';
import {pendingActions} from './banking/pendingActions';
import {pendingSummary} from './banking/pendingSummary';
import {syncController} from './banking/sync';
import {importWizard} from './import/wizard';
import * as commonDialogs from './common/dialogs';
import * as commonToasts from './common/toasts';
import * as commonFormat from './common/format';
import {pilotOverrides} from './autopilot/overrides';
import {pilotFeed} from './autopilot/feed';
import {pilotStatus} from './autopilot/status';
import {PilotShell,type PilotShellProps} from './autopilot/PilotShell';
import {budgetSuggestions} from './budgets/suggestions';
import {budgetAutopilot} from './budgets/autopilot';
import {chatStream} from './chat/stream';
import {chatActionControls} from './chat/actionControls';
import {chatActionPreviews} from './chat/actionPreviews';
import {chatMessageControls, installAutoScrollPreference} from './chat/messageControls';
import {renderHistory} from './chat/history';
import {prepareReply} from './chat/messageContent';
import {chatEntities} from './chat/entities';
import {smartLabels} from './settings/smartLabels';
import {analyticsView} from './analytics/exportController';
import {bankConnections} from './banking/connections';
import {bankDialogs} from './banking/dialogs';
import {renderDynamicFields} from './banking/CredentialFields';
import {chatSessions} from './chat/sessions';
import {maintenanceActions} from './settings/maintenanceActions';
import {backupRestore} from './settings/backupRestore';
import {settingsController} from './settings/controller';
import {profileSettings} from './settings/profiles';
import {backupDownloads} from './settings/backupDownloads';
import {createTimeline} from './transactions/timeline';
import {dataCleanup} from './settings/dataCleanup';
import {bankVault} from './banking/vault';
import {bankSync} from './banking/controller';
export {cockpitFinances} from './overview/cockpitFinances';
export {cockpitGauges} from './overview/cockpitGauges';
import {allOperations} from './transactions/allOperations';
export {ledgerControls} from './transactions/ledgerControls';
import {ServerConfig} from './settings/serverConfig';
import {analyticsCharts} from './analytics/charts';
import {analyticsPrintCharts} from './analytics/printCharts';
import {analyticsTrends} from './analytics/trends';
import {accountsController} from './accounts/controller';
import {categoryPicker} from './categories/categoryPicker';
import {seriesDialogs} from './recurrences/seriesDialogs';
import {annualWizard} from './recurrences/annualWizard';
import {seriesDetails} from './recurrences/details';
import {recurrenceController} from './recurrences/controller';
import {timelineActions} from './recurrences/timelineActions';
import {chatLifecycle} from './chat/lifecycle';
import {budgetRender} from './budgets/render';
import { budgetCore } from './budgets/budgetCore';
import { aiSettings } from './settings/aiSettings';
import { exchangeRates } from './settings/exchangeRates';
export { wizardBank } from './onboarding/wizardBank';
import { modelPicker } from './ai/modelPicker';
import { modelStudy } from './ai/modelStudy';
import { overviewPoint } from './overview/overviewPoint';
import { reconciliationActions, reconciliationStates } from './transactions/reconciliation';
import { organisationSettings } from './settings/organisation';
import { diagnosticsPanel } from './diagnostics/panel';
import { errorReporter } from './diagnostics/errorReporter';
import { containerRoot } from './containerRoot';
import { themeManager } from './layout/themeManager';
import { mobileOpForm } from './layout/mobileHeader';
import { licenseSettings } from './settings/licenseSettings';
import { licenseManager } from './settings/licenseManager';
import { languageControls } from './locale/languageControls';
import { changelog } from './layout/changelog';
import { navOverflow } from './layout/navOverflow';
import { floatingHeaders } from './layout/floatingHeaders';
import { I18nManager } from './locale/I18nManager';
import { iconMarkup } from './icons/iconMarkup';
import { gatewayHint } from './banking/gatewayHint';
import { categoryServices } from './categories/services';
import { historyServices } from './history/services';
import { PropagationDialog, SeriesActions, type SeriesActionsProps } from './transactions/SeriesActions';
import { OperationSchedule } from './transactions/OperationSchedule';
import { initialSchedule, type Schedule } from './transactions/recurrenceFields';
export { recurrenceFields, occurrenceLimit } from './transactions/recurrenceFields';
import { TransferDestination, type TransferDestinationProps } from './transactions/TransferDestination';
import { OperationEnvelope, type EnvelopeProps } from './transactions/OperationEnvelope';
import { PendingTransfers, type PendingTransferProps } from './transactions/PendingTransfers';
import { historyFilterChoices } from './transactions/historyFilterChoices';
export { transactionBudgetMaps } from './transactions/historyFilterChoices';
import { OperationAutomations, type OperationAutomationProps } from './transactions/OperationAutomations';
import { OperationDescription, type DescriptionProps } from './transactions/OperationDescription';
import { OperationOptions, accountOptions, categoryOptions } from './transactions/OperationOptions';
export { inferOperationType } from './transactions/OperationOptions';
import { OperationAttachments, type AttachmentProps } from './transactions/OperationAttachments';
import { VirtualTable } from './transactions/VirtualTable';
import { TransactionRow, type LedgerTransaction, type RowServices } from './transactions/TransactionRow';
export { filterTransactions } from './transactions/filterTransactions';
export { payPeriodData } from './transactions/PayPeriod';
import { EngagementSummary } from './autopilot/EngagementSummary';
import { ReviewQueue, type ReviewProps } from './autopilot/ReviewQueue';
export { decisionRow } from './autopilot/decisionRowModel';
export { decisionBatches } from './autopilot/BatchCard';
export {mountRestoreOptions} from './autopilot/RestoreOptions';
import { DecisionFeed, type DecisionFeedProps } from './autopilot/DecisionFeed';
export { decisionParams } from './autopilot/DecisionFeed';
import { AutonomyDrawer, type DrawerActions } from './autopilot/AutonomyDrawer';
import { type AutomationProps } from './autopilot/AutomationSettings';
export { automationCount, automationGroups, automationKeys } from './autopilot/AutomationSettings';
import { RulesWorkshop, type WorkshopProps } from './autopilot/RulesWorkshop';
import { mountUpdatingScreen } from './mountUpdatingScreen';
export { SimulatorController } from './simulator/SimulatorController';
export { envelopeTotals, envelopeBarFill } from './budgets/envelopeTotals';
import { PerformanceCounters, type PilotMetrics } from './autopilot/PerformanceCounters';
import { SettingsControls, type SettingsProps } from './settings/SettingsControls';
export { settingsTab } from './settings/SettingsControls';
import { BudgetsScreen, type BudgetProps } from './budgets/BudgetsScreen';
export { transactionTotals } from './transactions/TransactionTotals';
import { AnalyticsScreen, type AnalyticsProps } from './analytics/AnalyticsScreen';
import { TransactionsScreen, type TransactionsProps } from './transactions/TransactionsScreen';
export { transactionColumnSettings } from './transactions/TransactionColumns';
export { recurrenceSummary } from './recurrences/recurrenceSummary';
import { RecurrencesScreen, type RecurrencesProps } from './recurrences/RecurrencesScreen';
import type { SidebarState } from './chat/ChatSidebar';
import { createRoot } from 'react-dom/client';
import { createRef, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { CategoriesScreen } from './categories/CategoriesScreen';
import { HistoryPage, type HistoryServices } from './history/HistoryPage';
import { AccountsScreen, type AccountsProps } from './accounts/AccountsScreen';
import { BankSyncScreen, type ConnectionsProps } from './banking/BankSyncScreen';
import { ChatScreen, type ChatActions } from './chat/ChatScreen';
import type { CategoryServices } from './categories/types';
export { startNavigation } from './router';
export { accountGroup, accountColors } from './accounts/AccountDialog';
import { LanguagePicker, type LanguagePickerProps } from './LanguagePicker';



export function mountTransactions(container: HTMLElement, props: TransactionsProps, matches: (value: string, query: string) => boolean) {
    const screen = mountUpdatingScreen(container, props, state => <TransactionsScreen {...state} />);
    const update = (patch: Partial<TransactionsProps>) => { props = { ...props, ...patch }; screen.update(props); };
    let items: string[] = [];
    let selected: string[] = [];
    const refreshCategories = () => update({ categoryFilter:{ items, selected, matches, change:values => {
        selected = values;
        refreshCategories();
        props.actions.filter();
    } } });
    const setCategories = (values: string[]) => { selected = [...new Set(values)]; refreshCategories(); };
    let basePeriod = props.payPeriod;
    return { updatePeriod: (payPeriod: TransactionsProps['payPeriod']) => { basePeriod = payPeriod; update({ payPeriod }); },
        updateCategories: (values:string[]) => { items = values; setCategories(selected.filter(value => items.includes(value))); },
        selectedCategories: () => selected, setCategories,
        updateFilterCount: (...active: (boolean | string | number)[]) => {
            const filterCount = active.filter(Boolean).length;
            if (filterCount !== (props.filterCount ?? 0)) update({filterCount});
        },
        updateHistoryFilters: (...args: Parameters<typeof historyFilterChoices>) => update({ filterChoices:historyFilterChoices(...args) }),
        updatePeriodWindow: (start: string, oldest: string) => {
            if (basePeriod) update({ payPeriod: { ...basePeriod, start: start || basePeriod.start, oldest } });
        },
        setPeriodOpen: (periodOpen: boolean) => update({ periodOpen }),
        updateColumns: (settings: TransactionsProps['settings']) => update({ settings }),
        updateTotals: (totals: TransactionsProps['totals']) => update({ totals }), unmount: screen.unmount };
}

export function mountRecurrences(container: HTMLElement, initial: RecurrencesProps) {
    const screen = mountUpdatingScreen(container, initial, props => <RecurrencesScreen {...props} />);
    return { updateRecurrences: screen.update, unmount: screen.unmount };
}

export function mountAnalytics(container: HTMLElement, initial: AnalyticsProps) {
    const screen = mountUpdatingScreen(container, initial, props => <AnalyticsScreen {...props} />);
    return { updateAnalytics: screen.update, unmount: screen.unmount };
}

export function mountBudgets(container: HTMLElement, props: BudgetProps) {
    return mountUpdatingScreen(container, props, state => <BudgetsScreen {...state} />);
}

export {mountOverview} from './overview/mountOverview';

export function mountSettings(container: HTMLElement, props: SettingsProps, callbacks?: SettingsCallbacks) {
    const screen = mountUpdatingScreen(container, props.active, active => callbacks
        ? <SettingsPage {...callbacks} props={{...props, active}}/>
        : <SettingsControls {...props} active={active}/>);
    return { updateTab: screen.update, unmount: screen.unmount };
}

export function mountAccounts(container: HTMLElement, initial: AccountsProps) {
    return mountUpdatingScreen(container, initial, props => <AccountsScreen {...props} />);
}

export function mountBankSync(container: HTMLElement, initial: ConnectionsProps, syncAll: () => void) {
    return mountUpdatingScreen(container, initial, services => <BankSyncScreen services={services} syncAll={syncAll} />);
}

export function mountChat(container: HTMLElement, actions: ChatActions, t: (key: string) => string) {
    const screen = mountUpdatingScreen<SidebarState | undefined>(container, undefined, sidebar => <ChatScreen actions={actions} t={t} sidebar={sidebar} />);
    return { updateSidebar: screen.update, unmount: screen.unmount };
}

export function mountCategories(container: HTMLElement, services: CategoryServices) {
    return mountScreen(container, ref => <CategoriesScreen services={services} ref={ref} />);
}

export function mountHistory(container: HTMLElement, services: HistoryServices) {
    return mountScreen(container, ref => <HistoryPage services={services} ref={ref} />);
}

function mountScreen(container: HTMLElement, screen: (ref: Ref<{ refresh: () => Promise<void> }>) => ReactNode) {
    container.replaceChildren();
    const root = createRoot(container);
    const ref = createRef<{ refresh: () => Promise<void> }>();
    flushSync(() => root.render(screen(ref)));
    return {
        refresh: () => ref.current?.refresh(),
        unmount: () => root.unmount(),
    };
}

export function renderLanguagePicker(container: HTMLElement, props: LanguagePickerProps) {
    containerRoot(container).render(<LanguagePicker {...props} />);
}

interface AutopilotContainers {
    mission: HTMLElement;
    counters: HTMLElement;
    workshop: HTMLElement;
    settings: HTMLElement;
    feed: HTMLElement;
    review: HTMLElement;
}

export function mountAutopilot(containers: AutopilotContainers, props: WorkshopProps & Pick<AutomationProps, 'change'> & {
    drawer: DrawerActions;
    feed: DecisionFeedProps;
    review: Omit<ReviewProps, 't' | 'items'>;
}) {
    const reviewProps: ReviewProps = { ...props.review, items: null, t: props.t };
    const review = mountUpdatingScreen(containers.review, reviewProps, state => <ReviewQueue {...state} />);
    const feed = mountUpdatingScreen(containers.feed, props.feed, state => <DecisionFeed {...state} />);
    const metrics = mountUpdatingScreen<PilotMetrics | null>(containers.counters, null, data => <PerformanceCounters data={data} t={props.t} />);
    let drawerState: { status: AutomationProps['status']; open: boolean } = { status: null, open: false };
    const setDrawer = (next: Partial<typeof drawerState>) => {
        drawerState = { ...drawerState, ...next };
        automations.update(drawerState);
    };
    const close = () => setDrawer({ open: false });
    const automations = mountUpdatingScreen(containers.settings, drawerState, state =>
        <AutonomyDrawer {...state} {...props.drawer} t={props.t} change={props.change} close={close} />);
    let missionNumber = 0;
    const dismissMission = () => mission.update(null);
    const mission = mountUpdatingScreen<AutomationProps['status']>(containers.mission, null, status =>
        status && <EngagementSummary key={missionNumber} status={status} t={props.t} close={dismissMission} />);
    const rules = mountUpdatingScreen<WorkshopProps>(containers.workshop, props, state => <RulesWorkshop {...state} />);
    return {
        updateReview: (items: ReviewProps['items'], failed = false) => review.update({ ...reviewProps, items, failed }),
        showMission: (status: AutomationProps['status']) => { missionNumber++; mission.update(status ?? {}); },
        updateFeed: feed.update, updateCounters: metrics.update, updateAutomations: (status: AutomationProps['status']) => setDrawer({ status }), openSettings: () => setDrawer({ open: true }),
        updateRules: (items: WorkshopProps['rules'], failed = false) => rules.update({ ...props, rules: items, failed }),
        unmount: () => { review.unmount(); feed.unmount(); rules.unmount(); metrics.unmount(); automations.unmount(); mission.unmount(); },
    };
}

export function mountAutopilotPage(container:HTMLElement, actions:PilotShellProps['actions'], props:Parameters<typeof mountAutopilot>[1]) {
    const root = createRoot(container);
    flushSync(() => root.render(<PilotShell actions={actions} statement={props.review.statement} t={props.t}/>));
    categoryPicker.mountTrigger(container.querySelector('#overrideCategoryContainer')!, {
        id:'overrideCategory', allowedTypes:['expense_var','expense_fixed'], direction:'debit',
        inputClass:'input-styled', placeholder:props.t('cat_picker_select'),
    });
    const panels = mountAutopilot({
        mission:container.querySelector('#apMissionMount')!, counters:container.querySelector('#apPerformanceCounters')!,
        workshop:container.querySelector('#apWorkshopMount')!, settings:container.querySelector('#apDrawerMount')!,
        feed:container.querySelector('#apDecisionCard')!, review:container.querySelector('#apReviewListContainer')!,
    },props);
    return {...panels,unmount() {panels.unmount();root.unmount();}};
}

export {mountSidebarAccounts} from './accounts/mountSidebarAccounts';

export function mountLedgerTable(s: RowServices) {
    const journal = s.view === 'timeline';
    return new VirtualTable<LedgerTransaction>({
        tbodyId: journal ? 'timelineBody' : 'allOperationsBody',
        empty: s.t(journal ? 'msg_no_operations_month' : 'msg_no_operations_period'),
        render: (tx, anchor) => <TransactionRow tx={tx} anchor={anchor} s={s}/>,
    });
}


export function mountOperationAttachments(container: HTMLElement, props: AttachmentProps) {
    const root = createRoot(container);
    flushSync(() => root.render(<OperationAttachments {...props}/>));
    return { unmount: () => root.unmount() };
}

export function mountOperationDescription(container: HTMLElement, props: DescriptionProps) {
    return mountUpdatingScreen(container, props, state => <OperationDescription {...state} />);
}

function renderOperationOptions(select: HTMLSelectElement, options: ReturnType<typeof accountOptions>, selected: string) {
    const root = containerRoot(select);
    flushSync(() => root.render(<OperationOptions options={options}/>));
    select.value = selected;
}

export function renderOperationAccounts(select: HTMLSelectElement, ...args: Parameters<typeof accountOptions>) {
    renderOperationOptions(select, accountOptions(...args), args[1]);
}

export function renderOperationCategories(select: HTMLSelectElement, ...args: Parameters<typeof categoryOptions>) {
    const [categories, type, selected] = args;
    const valid = !type || type === 'neutral' || categories.some(c => c.name === selected && c.type === type);
    renderOperationOptions(select, categoryOptions(...args), valid ? selected : '');
}

export function mountOperationAutomations(container: HTMLElement, props: OperationAutomationProps) {
    return mountUpdatingScreen(container, props, state => <OperationAutomations {...state}/>);
}

export function mountOperationEnvelope(container: HTMLElement, props: EnvelopeProps) {
    return mountUpdatingScreen(container, props, state => <OperationEnvelope {...state}/>);
}

export function mountPendingTransfers(container: HTMLElement, props: PendingTransferProps) {
    return mountUpdatingScreen(container, props, state => <PendingTransfers {...state}/>);
}

export function mountTransferDestination(container: HTMLElement, props: TransferDestinationProps) {
    return mountUpdatingScreen(container, props, state => <TransferDestination {...state}/>);
}

export function mountOperationSchedule(container: HTMLElement, daysContainer: HTMLElement, t: (key: string) => string,
    inferredTypeChanged: () => void, tx: Parameters<typeof initialSchedule>[0], previous: Schedule['frequency'] | undefined, bimonthly: boolean) {
    let value = initialSchedule(tx, previous, bimonthly);
    const change = (patch: Partial<Schedule>) => {
        value = { ...value, ...patch };
        screen.update(value);
        if ('enabled' in patch || 'limit' in patch) inferredTypeChanged();
    };
    const screen = mountUpdatingScreen(container, value, state =>
        <OperationSchedule value={state} change={change} daysContainer={daysContainer} t={t} bimonthly={bimonthly}/>);
    return { get value() { return value; }, change, unmount:screen.unmount };
}

export function mountSeriesActions(container: HTMLElement, props: SeriesActionsProps) {
    return mountUpdatingScreen(container, props, state => <SeriesActions {...state}/>);
}

export function mountPropagationDialog(container: HTMLElement, props: Parameters<typeof PropagationDialog>[0]) {
    return mountUpdatingScreen(container, props, state => <PropagationDialog {...state}/>);
}

// Les contrôleurs historiques et les attributs HTML partagent ces points d'entrée.
Object.assign(window, { Icon: iconMarkup, i18n: new I18nManager(), GatewayHint: gatewayHint, categoryServices, historyServices });

Object.assign(window, {FloatingHeaders: floatingHeaders});

Object.assign(window, {NavOverflow: navOverflow});
document.addEventListener('DOMContentLoaded', () => navOverflow.init());

Object.assign(window.AppModules ??= {}, {changelog});

Object.assign(window.AppModules, {i18nPicker: languageControls(renderLanguagePicker)});

Object.assign(window, {LicenseManager: licenseManager});

Object.assign(window.ConfigView ??= {}, licenseSettings);

Object.assign(window, {MobileOpForm: mobileOpForm});

Object.assign(window, {ThemeManager: themeManager});

Object.assign(window, {ErrorReporter: errorReporter});
errorReporter.init();

Object.assign(window, {ConfigDiagnostics: diagnosticsPanel});

Object.assign(window.ConfigView, organisationSettings);

Object.assign(window, {ReconciliationStates: reconciliationStates, ReconciliationActions: reconciliationActions});

Object.assign(window, {AutopilotView:Object.assign(pilotStatus,pilotFeed,pilotOverrides)});
Object.assign(window, {OverviewPoint: overviewPoint});

Object.assign(window, {AiModelStudy: modelStudy});

Object.assign(window, {AiModelPicker: modelPicker});

Object.assign(window.ConfigView, aiSettings, exchangeRates, settingsController, profileSettings, backupDownloads, backupRestore, maintenanceActions);

Object.assign(window.BudgetsView ??= {}, budgetCore, budgetRender, budgetModals, budgetAutopilot, budgetSuggestions);

Object.assign(window, {ChatView: Object.assign(window.ChatView ?? {}, chatLifecycle, chatSessions, chatEntities, chatMessageControls, chatActionPreviews, chatActionControls, chatStream, {prepareReply, renderHistory})});
installAutoScrollPreference(window.ChatView!);

Object.assign(window.RecurrenceView ??= {}, timelineActions);

Object.assign(window.RecurrenceView, recurrenceController);

Object.assign(window, {RecurrenceManager: window.RecurrenceView});

Object.assign(window.RecurrenceView, seriesDetails);

Object.assign(window.RecurrenceView, annualWizard);

Object.assign(window.RecurrenceView, seriesDialogs);

Object.assign(window, {CategoryPicker: categoryPicker});

Object.assign(window, {AccountsView: accountsController});

Object.assign(window, {AnalyticsTrends: analyticsTrends});

Object.assign(window, {AnalyticsPrintCharts: analyticsPrintCharts});

Object.assign(window, {AnalyticsCharts: analyticsCharts});

Object.assign(window, {ServerConfig});

Object.assign(window, {AllOperationsView: allOperations});

export const bankActions = Object.assign(bankSync, bankVault, bankDialogs, {renderDynamicFields},
    bankConnections, syncController, pendingSummary, pendingActions, bankReview);
Object.assign(window, {BankSyncView: bankActions});

Object.assign(window, {DataCleanupModal:dataCleanup});

export {createTimeline};

export {startSetupWizard} from './onboarding/setupWizard';

export {cockpitTiles} from './overview/cockpitTiles';


export {analyticsReport} from './analytics/report';

export {analyticsTable} from './analytics/table';

Object.assign(window, {AnalyticsView:Object.assign(analyticsView,exportControls)});

export {cockpitAutopilot} from './overview/cockpitAutopilot';
export {sheetCharts} from './overview/sheetCharts';
import {overview} from './overview/controller';
Object.assign(window, {OverviewView: overview});

Object.assign(window, {ConfigSmartLabels:smartLabels});

import {sidebar} from './accounts/sidebar';
Object.assign(window.AppModules, {sidebar});

Object.assign(window, {ImportWizard:importWizard}, commonDialogs, commonToasts, commonFormat, {appBaseCurrency:'EUR', appDateFormat:'DD/MM/YYYY'});

import {installBrowserApi} from './common/browserApi';
installBrowserApi();

import {sessionProfiles} from './settings/sessionProfiles';
Object.assign(window.AppModules, {profiles:sessionProfiles});

import {notifications} from './notifications/controller';
Object.assign(window.AppModules, {notifications});

import {operationForm} from './transactions/formController';
Object.assign(window, {FormView:operationForm});


import {startApp} from './app';
import {startSetupWizard} from './onboarding/setupWizard';

if (document.getElementById('applicationShell')) {
    queueMicrotask(() => {
        Object.assign(window, {TimelineView: createTimeline()});
        startSetupWizard();
        startApp();
    });
}
