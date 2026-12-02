import {presentToast} from './ToastStack';

export function showToast(message: string, type = 'success', duration = 3000, options: {action: {text:string; callback():void} | null} | null = null) {
    presentToast({message, type, duration, action: options?.action, report: type === 'error' ? {
        label: window.i18n?.t('diag_toast_copy_report') || '📋 Rapport',
        title: window.i18n?.t('diag_toast_copy_report_tooltip') || 'Copier un rapport de bug anonymisé pour GitHub',
        copy: () => window.ErrorReporter?.copyReportToClipboard?.(message),
    } : undefined});
}

export function showUndoToast(message: string, actionId?: number | null, onUndoSuccess?: (() => void) | null) {
    if (!actionId) {
        showToast(message, 'success');
        return;
    }
    if (window.app && window.app.updateHeaderHistoryState) {
        window.app.updateHeaderHistoryState();
    }
    const undoText = window.i18n.t('history_undo_toast') || '↩ Undo';
    const successMsg = window.i18n.t('history_undo_success') || 'Action successfully undone.';

    async function apply() {
        try {
            const res = await API.post<{ok:boolean; warning?:string; detail?:string}>(`/api/history/${actionId}/undo`);
            if (res.ok) {
                showToast(successMsg, 'success');
                if (window.app && window.app.updateHeaderHistoryState) {
                    window.app.updateHeaderHistoryState();
                }
                if (res.warning) {
                    const warningMsg = window.i18n.t(`history_undo_warning_cascade`) || 'Warning: cascade entities modified.';
                    setTimeout(() => showToast(warningMsg, 'info', 6000), 1000);
                }
                if (window.app && window.app.refreshSidebar) {
                    window.app.refreshSidebar();
                }
                window.dispatchEvent(new CustomEvent('transactions_updated'));
                window.dispatchEvent(new CustomEvent('transactions:refresh'));
                window.dispatchEvent(new CustomEvent('recurrences:updated'));
                window.dispatchEvent(new CustomEvent('app:data-changed'));
                if (onUndoSuccess) {
                    onUndoSuccess();
                } else {
                    // Default fallback: reload current view
                    if (window.app && window.app.currentView) {
                        window.app.loadView(window.app.currentView);
                    }
                }
                return true;
            } else {
                const failMsg = (window.i18n.t('history_undo_fail') || 'Failed to undo').replace('{error}', res.detail || '');
                showToast(failMsg, 'error');
                return false;
            }
        } catch (err) {
            console.error("Échec de l’annulation", err);
            showToast("Undo failed", 'error');
            return false;
        }
    }
    presentToast({message, type:'success', duration:8000, undo:{label:undoText, apply}});
}
