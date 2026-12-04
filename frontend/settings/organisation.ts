import {licenseManager} from './licenseManager';
import {renderStorage, type SharedStatus} from './OrganizationPanels';

export const organisationSettings = {
    // ── Improvement 03: Shared Mode ──────────────────────────────────
    async _refreshSharedModePanel() {
        const panel = document.getElementById('configSharedModePanel');
        const host = panel?.querySelector<HTMLElement>('#sharedModeContent');
        if (!panel || !host) return;

        // Only show in Tauri desktop app — useless in Docker/browser
        if (!window.__TAURI__) {
            if (panel) panel.style.display = 'none';
            return;
        }

        // Only show if org license is active
        const license = await licenseManager.getStatus();
        if (!license.active) {
            if (panel) panel.style.display = 'none';
            return;
        }
        if (panel) panel.style.display = '';

        const status = await API.get<SharedStatus>('/api/config/shared-mode').catch(() => null);
        if (host.isConnected) renderStorage(host, {status, enable:() => this._enableSharedMode('programdata'),
            custom:() => this._enableSharedModeCustom(), disable:() => this._disableSharedMode()});
    },

    async _enableSharedMode(mode: string, customPath?: string) {
        const msg = window.i18n.t('config_shared_mode_confirm');
        if (!confirm(msg)) return;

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
            this._enableSharedMode('custom', selected);
        } catch (e) {
            // Fallback to prompt if Tauri dialog fails
            const path = prompt(window.i18n.t('config_shared_mode_choose_folder'), 'C:\\OmniBank-Shared');
            if (!path || !path.trim()) return;
            this._enableSharedMode('custom', path.trim());
        }
    },

    async _disableSharedMode() {
        const msg = window.i18n.t('config_shared_mode_confirm_disable');
        if (!confirm(msg)) return;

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
