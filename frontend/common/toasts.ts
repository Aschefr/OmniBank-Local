function dismissToast(toast: HTMLElement) {
    toast.style.transform = 'translateX(120%)';
    setTimeout(() => {
        toast.remove();
        // Smoothly shift remaining toasts down if needed
        const remainingToasts = document.querySelectorAll<HTMLElement>('.app-toast');
        let offset = 20;
        // Iterate in reverse (newest to oldest) to reposition them
        Array.from(remainingToasts).reverse().forEach(t => {
            t.style.bottom = offset + 'px';
            offset += 65;
        });
    }, 350);
}

/**
 * Non-blocking toast notification — auto-disappears after `duration` ms.
 * @param {string} message - Text to display
 * @param {'success'|'error'|'info'} type - Visual style
 * @param {number} duration - Auto-dismiss in ms (default 3000)
 */
export function showToast(message: string, type = 'success', duration = 3000, options: {action: {text:string; callback():void} | null} | null = null) {
    const colors: Record<string,{bg:string; border:string; text:string; icon:string}> = {
        success: { bg: 'rgba(16,185,129,0.15)', border: '#10b981', text: '#10b981', icon: '✅' },
        error:   { bg: 'rgba(255,86,48,0.15)',   border: '#ff5630', text: '#ff5630', icon: '❌' },
        info:    { bg: 'rgba(99,102,241,0.15)',   border: '#6366f1', text: '#6366f1', icon: 'ℹ️' },
    };
    const c = colors[type] || colors.info;

    // Shift existing toasts up
    const existingToasts = document.querySelectorAll<HTMLElement>('.app-toast');
    existingToasts.forEach(t => {
        const currentBottom = parseInt(t.style.bottom) || 20;
        t.style.bottom = (currentBottom + 65) + 'px';
    });

    const toast = document.createElement('div');
    toast.className = 'app-toast';
    toast.style.cssText = `
        position: fixed; bottom: 20px; right: 20px; z-index: 30000;
        display: flex; align-items: center; gap: 10px;
        padding: 14px 20px; border-radius: 10px;
        background: ${c.bg}; border: 1px solid ${c.border};
        color: ${c.text}; font-size: 13px; font-weight: 600;
        box-shadow: 0 8px 24px rgba(0,0,0,0.3);
        backdrop-filter: blur(12px);
        transform: translateX(120%); transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), bottom 0.3s ease;
        pointer-events: auto; cursor: pointer;
    `;
    const msgSpan = document.createElement('span');
    msgSpan.innerHTML = `<span style="font-size:16px;">${c.icon}</span> ${window.escapeHtml(message)}`;
    toast.appendChild(msgSpan);

    const action = options?.action;
    if (action) {
        const actionBtn = document.createElement('button');
        actionBtn.style.cssText = `
            margin-left: auto;
            background: rgba(255, 255, 255, 0.18);
            border: 1px solid currentColor;
            color: inherit;
            padding: 3px 8px;
            border-radius: 6px;
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
            white-space: nowrap;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            transition: background 0.15s ease, transform 0.1s ease;
        `;
        actionBtn.textContent = action.text || '↩️ Annuler';
        actionBtn.onmouseover = () => { actionBtn.style.background = 'rgba(255, 255, 255, 0.3)'; };
        actionBtn.onmouseout = () => { actionBtn.style.background = 'rgba(255, 255, 255, 0.18)'; };
        actionBtn.onclick = (e) => {
            e.stopPropagation();
            dismiss();
            if (typeof action.callback === 'function') {
                action.callback();
            }
        };
        toast.appendChild(actionBtn);
    }

    if (type === 'error') {
        const reportBtn = document.createElement('button');
        reportBtn.style.cssText = `
            margin-left: auto;
            background: rgba(255, 86, 48, 0.2);
            border: 1px solid rgba(255, 86, 48, 0.5);
            color: #ff5630;
            padding: 4px 8px;
            border-radius: 6px;
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
            white-space: nowrap;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            transition: all 0.2s ease;
        `;
        reportBtn.textContent = window.i18n?.t('diag_toast_copy_report') || '📋 Rapport';
        reportBtn.title = window.i18n?.t('diag_toast_copy_report_tooltip') || 'Copier un rapport de bug anonymisé pour GitHub';
        reportBtn.onmouseover = () => { reportBtn.style.background = 'rgba(255, 86, 48, 0.35)'; };
        reportBtn.onmouseout = () => { reportBtn.style.background = 'rgba(255, 86, 48, 0.2)'; };
        reportBtn.onclick = (e) => {
            e.stopPropagation();
            if (window.ErrorReporter && typeof window.ErrorReporter.copyReportToClipboard === 'function') {
                window.ErrorReporter.copyReportToClipboard(message);
            }
        };
        toast.appendChild(reportBtn);
    }

    toast.onclick = (e) => {
        if (!(e.target instanceof HTMLButtonElement)) {
            dismiss();
        }
    };

    document.body.appendChild(toast);
    requestAnimationFrame(() => { toast.style.transform = 'translateX(0)'; });

    const dismiss = () => dismissToast(toast);
    setTimeout(dismiss, duration);
}


/**
 * Toast with an Undo button.
 * @param {string} message
 * @param {number} actionId
 * @param {function} onUndoSuccess - callback to run after undo success
 */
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

    // Shift existing toasts up
    const existingToasts = document.querySelectorAll<HTMLElement>('.app-toast');
    existingToasts.forEach(t => {
        const currentBottom = parseInt(t.style.bottom) || 20;
        t.style.bottom = (currentBottom + 65) + 'px';
    });

    const toast = document.createElement('div');
    toast.className = 'app-toast';
    toast.style.cssText = `
        position: fixed; bottom: 20px; right: 20px; z-index: 10010;
        display: flex; align-items: center; justify-content: space-between; gap: 15px;
        padding: 14px 20px; border-radius: 10px;
        background: rgba(16,185,129,0.15); border: 1px solid #10b981;
        color: #10b981; font-size: 13px; font-weight: 600;
        box-shadow: 0 8px 24px rgba(0,0,0,0.3);
        backdrop-filter: blur(12px);
        transform: translateX(120%); transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), bottom 0.3s ease;
        pointer-events: auto;
    `;

    const textSpan = document.createElement('span');
    textSpan.innerHTML = `<span style="font-size:16px;">✅</span> ${window.escapeHtml(message)}`;

    const undoBtn = document.createElement('button');
    undoBtn.textContent = undoText;
    undoBtn.style.cssText = `
        background: rgba(245,158,11,0.2); border: 1px solid #f59e0b;
        color: #f59e0b; padding: 4px 10px; border-radius: 6px;
        font-size: 11px; font-weight: 700; cursor: pointer;
        transition: background 0.2s;
    `;
    undoBtn.onmouseover = () => { undoBtn.style.background = 'rgba(245,158,11,0.35)'; };
    undoBtn.onmouseout = () => { undoBtn.style.background = 'rgba(245,158,11,0.2)'; };

    undoBtn.onclick = async (e) => {
        e.stopPropagation();
        undoBtn.disabled = true;
        undoBtn.textContent = '...';
        try {
            const res = await API.post<{ok:boolean; warning?:string; detail?:string}>(`/api/history/${actionId}/undo`);
            if (res.ok) {
                showToast(successMsg, 'success');
                dismiss();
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
            } else {
                const failMsg = (window.i18n.t('history_undo_fail') || 'Failed to undo').replace('{error}', res.detail || '');
                showToast(failMsg, 'error');
                undoBtn.disabled = false;
                undoBtn.textContent = undoText;
            }
        } catch (err) {
            console.error("Undo failed", err);
            showToast("Undo failed", 'error');
            undoBtn.disabled = false;
            undoBtn.textContent = undoText;
        }
    };

    toast.appendChild(textSpan);
    toast.appendChild(undoBtn);

    // Close button on clicking outside the undo button
    toast.onclick = (e) => {
        if (e.target !== undoBtn) {
            dismiss();
        }
    };

    document.body.appendChild(toast);
    requestAnimationFrame(() => { toast.style.transform = 'translateX(0)'; });

    const dismiss = () => dismissToast(toast);

    setTimeout(() => {
        if (document.body.contains(toast)) {
            dismiss();
        }
    }, 8000);
}
