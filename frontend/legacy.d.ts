import type { I18nManager } from './locale/I18nManager';
import type { iconMarkup } from './icons/iconMarkup';

declare global {
    interface Window {
        escapeHtml(value: string):string;
        AnalyticsCharts: {_compact(v:number):string; _lang():string; _onOutside(key:string, el:HTMLElement, hide:()=>void):void};
        AnalyticsView: {drillDownYear(category:string, year:number):void; drillDown(category:string, month:string):void; selectedAccountIds?: number[]; reconciled?: string; customRange?: {enabled:boolean;start:string;end:string}; selectedYear?:number; months?:number; _measureText(label:string,size:number):number; formatShortMonth(month:string):string};
        _originalFetch?: typeof fetch;
        Capacitor?: {Plugins?: {SplashScreen?: {hide():Promise<void>}; StatusBar?: {setBackgroundColor(options:{color:string}):Promise<void>}; App?: {addListener(event:string, fn:()=>void):void; minimizeApp():Promise<void>}}};
        AutopilotView?: {_status?: {is_enabled?: boolean}};
        OverviewView?: {init(): Promise<void>};
        showToast?: typeof showToast;
        ImportWizard?: {open(id?: number): void};
        jsArg(value: string): string;
        appBaseCurrency: string;
        formatDate(value: string): string;
        __TAURI__?: {dialog: {open(options: {directory: boolean; multiple: boolean; title: string}): Promise<string | null>}};
        BudgetsView: object;
        _isPageUnloading?: boolean;
        FormView?: {openEdit(tx: import('./recurrences/series').Occurrence | import('./transactions/TransactionRow').LedgerTransaction): void; openDuplicate(tx: import('./transactions/TransactionRow').LedgerTransaction): void};
        ConfigView: object;
        AppModules: Record<string,object>;
        RecurrenceView?: {_pendingFocus?: {year?: number; templateIds: number[]; txIds: number[]; backToView: string}};
        AllOperationsView?: {pendingFilter?: {backToView: string; accountId?: number}};
        ProfileSessionStorage?: Pick<Storage,'setItem'|'getItem'>;
        ChatView?: {activeSessionId: number | null};
        ProfileStorage?: {getActiveProfileId?(): string; remove(key: string): void; get(key: string): string | null; set(key: string, value: string | boolean): void};
        SimulatorView?: {renderChart(): void};
        ThemeManager?: {renderMobileThemeList(): void};
        i18n: I18nManager;
        Icon: typeof iconMarkup;
        app: {
            profiles?: {id:string;currency?:string}[];
            mountLedgerTable(view:string, controller:object): ReturnType<typeof import("./main").mountLedgerTable>;
            nextPayDate?:string;
            accounts?: (import("./analytics/balancePlot").AnalyticsAccount & {name:string})[];
            switchView?(view:string):void;
            activeProfileId?: string;
            currentView: string;
            updateAutopilotBadge?(): void;
            refreshAll?(): void;
            setFastNotificationsPolling?(fast: boolean): void;
            loadView(view: string): void;
            _activeThemeColor?: string;
            applyProfileTheme(color: string): void;
            showToast(message: string, kind: string): void;
            categoriesList?: import('./categories/types').Category[];
            config: Record<string, unknown>;
            getTypeLabel(type: string): string;
            refreshSidebar(): Promise<void>;
            updateHeaderHistoryState(): void;
            mountedScreen?: Partial<ReturnType<typeof import("./main").mountTransactions>> & {updateRecurrences?(props: import('./recurrences/RecurrencesScreen').RecurrencesProps): void; refresh(): void | Promise<void>};
        };
        permissiveMatch(name: string | (string | null | undefined)[], query: string): boolean;
        cleanStringForSearch(query: string): string;
        ConfigSmartLabels: {openAutomationsModal(): void};
        BankSyncView?: {
            ghostTransactions?: {account_id?: number; date_operation?: string; raw_amount?: number | string; amount: number | string}[];
            ensureSyncButtonsVisibility():void;
            connectionProps(): import("./banking/BankSyncScreen").ConnectionsProps; connections?: unknown[]; init(): Promise<void>;
            refreshActiveViews?(): void;
            ensureModalsExist(): void; loadBackends(): Promise<void>; loadConnections(): Promise<void>;
            loadLocalAccounts(): Promise<void>; loadVaultStatus(): Promise<void>; openAddModal(): void;
            chooseAddMethod(method: string): void; openMappingModal(id: number, wizard: boolean): void; triggerBackgroundSyncNow(): void;
            pendingDiscrepancies?: Record<number,unknown>; pendingMatches?: Record<number,{is_coming?:boolean}>; loadPendingSync(): Promise<void>};
    }
    const DOMPurify: {sanitize(html: string): string};
    const marked: {parse(markdown: string): string};
    const ProfileStorage: NonNullable<Window['ProfileStorage']>;
    const API: {
        openFile(path:string):Promise<unknown>;
        getBaseUrl():string; setBaseUrl(url:string):void;
        get<T>(url: string, options?: RequestInit): Promise<T>;
        post<T>(url: string, body?: unknown, options?: RequestInit): Promise<T>;
        patch<T>(url: string, body: unknown): Promise<T>;
        put<T>(url: string, body: unknown): Promise<T>;
        del<T>(url: string): Promise<T>;
        delete(url: string): Promise<unknown>;
    };
    function formatCurrency(value: number, currency?: string): string;
    function escapeHtml(value: string): string;
    function showToast(message: string, kind?: string, duration?: number): void;
    function showUndoToast(message: string, actionId?: number | null, callback?: () => void): void;
    function showInlinePrompt(title: string, initial?: string): Promise<string | null>;
    function showInlineMessage(title: string, message: string): Promise<void>;
    function showInlineConfirm(title: string, message: string): Promise<boolean>;
}
