import {settingsState} from './settingsState';
import type {SharedStatus} from './OrganizationPanels';

export const organisationSettings = {
    // ── Improvement 03: Shared Mode ──────────────────────────────────
    async _refreshSharedModePanel() {
        if (!window.__TAURI__ || !settingsState.get().license?.active) {
            settingsState.sharedStorage(null);
            return;
        }
        const status = await API.get<SharedStatus>('/api/config/shared-mode').catch(() => null);
        settingsState.sharedStorage(status);
    },

    async _enableSharedMode(mode: string, customPath?: string) {
        const msg = window.i18n.t('config_shared_mode_confirm');
        if (!await showInlineConfirm(window.i18n.t('config_shared_mode'), msg)) return;

        try {
            const body: {mode: string; custom_path?: string} = { mode };
            if (customPath) body.custom_path = customPath;
            const res = await API.post<{ok: boolean}>('/api/config/shared-mode', body);
            if (res.ok) {
                showToast(window.i18n.t('config_shared_mode_success'), 'success');
                this._refreshSharedModePanel();
            }
        } catch (e) {
            showToast(e instanceof Error ? e.message : 'Error', 'error');
        }
    },

    async _enableSharedModeCustom() {
        try {
            const selected = await window.__TAURI__!.dialog.open({
                directory: true,
                multiple: false,
                title: window.i18n.t('config_shared_mode_choose_folder')
            });
            if (!selected) return; // User cancelled
            await this._enableSharedMode('custom', selected);
        } catch (e) {
            // Fallback to prompt if Tauri dialog fails
            const path = await showInlinePrompt(window.i18n.t('config_shared_mode_choose_folder'), 'C:\\OmniBank-Shared');
            if (!path || !path.trim()) return;
            await this._enableSharedMode('custom', path.trim());
        }
    },

    async _disableSharedMode() {
        const msg = window.i18n.t('config_shared_mode_confirm_disable');
        if (!await showInlineConfirm(window.i18n.t('config_shared_mode'), msg)) return;

        try {
            const res = await API.del<{ok: boolean}>('/api/config/shared-mode');
            if (res.ok) {
                showToast(window.i18n.t('config_shared_mode_disabled'), 'success');
                this._refreshSharedModePanel();
            }
        } catch (e) {
            showToast(e instanceof Error ? e.message : 'Error', 'error');
        }
    },

    // ── Improvement 05: Auto Backup ─────────────────────────────────

};
