import type { I18nManager } from './locale/I18nManager';
import type { iconMarkup } from './icons/iconMarkup';

declare global {
    interface Window {
        jsArg(value: string): string;
        appBaseCurrency: string;
        formatDate(value: string): string;
        __TAURI__?: {dialog: {open(options: {directory: boolean; multiple: boolean; title: string}): Promise<string | null>}};
        BudgetsView: object;
        ConfigView: object;
        AppModules: Record<string,object>;
        RecurrenceView?: {_pendingFocus?: {year?: number; templateIds: number[]; txIds: number[]; backToView: string}};
        AllOperationsView?: {pendingFilter?: {backToView: string}};
        ProfileSessionStorage?: Pick<Storage,'setItem'|'getItem'>;
        ChatView?: {activeSessionId: number | null};
        ProfileStorage?: {get(key: string): string | null; set(key: string, value: string | boolean): void};
        SimulatorView?: {renderChart(): void};
        ThemeManager?: {renderMobileThemeList(): void};
        i18n: I18nManager;
        Icon: typeof iconMarkup;
        app: {
            activeProfileId?: string;
            currentView: string;
            refreshAll?(): void;
            setFastNotificationsPolling?(fast: boolean): void;
            loadView(view: string): void;
            _activeThemeColor?: string;
            applyProfileTheme(color: string): void;
            showToast(message: string, kind: string): void;
            config: Record<string, unknown>;
            getTypeLabel(type: string): string;
            refreshSidebar(): Promise<void>;
            updateHeaderHistoryState(): void;
            mountedScreen?: {refresh(): void | Promise<void>};
        };
        permissiveMatch(name: string | string[], query: string): boolean;
        cleanStringForSearch(query: string): string;
        ConfigSmartLabels: {openAutomationsModal(): void};
        BankSyncView?: {
            ensureModalsExist(): void; loadBackends(): Promise<void>; loadConnections(): Promise<void>;
            loadLocalAccounts(): Promise<void>; loadVaultStatus(): Promise<void>; openAddModal(): void;
            chooseAddMethod(method: string): void; openMappingModal(id: number, wizard: boolean): void; triggerBackgroundSyncNow(): void;
            pendingDiscrepancies?: Record<number,unknown>; pendingMatches?: Record<number,{is_coming?:boolean}>; loadPendingSync(): Promise<void>};
    }
    const DOMPurify: {sanitize(html: string): string};
    const marked: {parse(markdown: string): string};
    const ProfileStorage: NonNullable<Window['ProfileStorage']>;
    const API: {
        get<T>(url: string): Promise<T>;
        post<T>(url: string, body?: unknown): Promise<T>;
        put<T>(url: string, body: unknown): Promise<T>;
        del<T>(url: string): Promise<T>;
        delete(url: string): Promise<unknown>;
    };
    function escapeHtml(value: string): string;
    function showToast(message: string, kind: string, duration?: number): void;
    function showUndoToast(message: string, actionId?: number | null, callback?: () => void): void;
    function showInlineMessage(title: string, message: string): Promise<void>;
    function showInlineConfirm(title: string, message: string): Promise<boolean>;
}
