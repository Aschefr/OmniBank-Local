import {licenseManager} from './licenseManager';
import {organizationMembers} from './members';
import {renderMembers, renderStorage, type SharedStatus} from './OrganizationPanels';

export const organisationSettings = {
    async _refreshOrgUsersPanel() {
        const panel = document.getElementById('configOrgUsersPanel');
        if (!panel) return;
        const isOrg = document.querySelector<HTMLInputElement>('#conf_enable_org_mode')?.checked;
        panel.style.display = isOrg ? 'block' : 'none';
        if (!isOrg) return;

        const list = panel.querySelector<HTMLElement>('#orgUsersList');
        if (!list) return;
        const users = await organizationMembers.list().catch(() => []);
        if (list.isConnected) renderMembers(list, {users,
            rename:(id,name) => this._renameOrgUser(id,name), toggle:(id,active) => this._toggleOrgUser(id,active),
        });
    },

    async _addOrgUser() {
        const input = document.querySelector<HTMLInputElement>('#newOrgUserName');
        const name = input?.value.trim();
        if (!input || !name) return;
        try {
            await organizationMembers.add(name);
            input.value = '';
            showToast(window.i18n.t('toast_user_added'), 'success');
            this._refreshOrgUsersPanel();
        } catch(e) {
            showToast(e instanceof Error ? e.message : 'Error', 'error');
        }
    },

    async _renameOrgUser(id: number, currentName: string) {
        const newName = prompt(window.i18n.t('ph_user_name'), currentName);
        if (!newName || newName.trim() === '' || newName.trim() === currentName) return;
        try {
            await organizationMembers.rename(id,newName.trim());
            showToast(window.i18n.t('toast_user_updated'), 'success');
            this._refreshOrgUsersPanel();
        } catch(e) {
            showToast(e instanceof Error ? e.message : 'Error', 'error');
        }
    },

    async _toggleOrgUser(id: number, activate: boolean) {
        try {
            await organizationMembers.setActive(id,activate);
            showToast(activate ? window.i18n.t('toast_user_reactivated') : window.i18n.t('toast_user_deactivated'), 'success');
            this._refreshOrgUsersPanel();
        } catch(e) {
            showToast(e instanceof Error ? e.message : 'Error', 'error');
        }
    },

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
