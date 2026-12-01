import type { I18nManager } from './locale/I18nManager';
import type { iconMarkup } from './icons/iconMarkup';

declare global {
    interface Window {
        ConfigView: object;
        AppModules: Record<string,object>;
        ProfileStorage?: {get(key: string): string | null; set(key: string, value: string): void};
        SimulatorView?: {renderChart(): void};
        ThemeManager?: {renderMobileThemeList(): void};
        i18n: I18nManager;
        Icon: typeof iconMarkup;
        app: {
            _activeThemeColor?: string;
            applyProfileTheme(color: string): void;
            showToast(message: string, kind: string): void;
            config: Record<string, unknown>;
            getTypeLabel(type: string): string;
            refreshSidebar(): Promise<void>;
            updateHeaderHistoryState(): void;
            mountedScreen?: {refresh(): void | Promise<void>};
        };
        permissiveMatch(name: string, query: string): boolean;
        cleanStringForSearch(query: string): string;
        ConfigSmartLabels: {openAutomationsModal(): void};
        BankSyncView?: {loadPendingSync(): Promise<void>};
    }
    const DOMPurify: {sanitize(html: string): string};
    const marked: {parse(markdown: string): string};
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
