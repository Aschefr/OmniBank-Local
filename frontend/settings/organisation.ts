import {licenseManager} from './licenseManager';
interface OrgUser {id: number; name: string; is_active: boolean}
// static/js/views/config/config_org_users.js — Mode Organisation, Utilisateurs partagés & Licence
export const organisationSettings = {
    async _refreshOrgUsersPanel() {
        const panel = document.getElementById('configOrgUsersPanel');
        if (!panel) return;
        const isOrg = document.querySelector<HTMLInputElement>('#conf_enable_org_mode')?.checked;
        panel.style.display = isOrg ? 'block' : 'none';
        if (!isOrg) return;

        // Ensure default user exists
        try { await API.post('/api/org_users/ensure_default'); } catch(e) {}

        let users: OrgUser[] = [];
        try { users = await API.get('/api/org_users/'); } catch(e) {}

        const list = document.getElementById('orgUsersList');
        if (!list) return;
        list.innerHTML = users.map(u => `
            <div class="org-user-row">
                <span style="font-size:18px;">👤</span>
                <span class="org-user-name" id="orgUserName_${u.id}">${escapeHtml(u.name)}</span>
                <span class="org-user-status ${u.is_active ? 'active' : 'inactive'}">${u.is_active ? window.i18n.t('label_active') : window.i18n.t('label_inactive')}</span>
                <button class="btn btn-secondary" style="padding:3px 8px;font-size:12px;" onclick="window.ConfigView._renameOrgUser(${u.id},${window.jsArg(u.name)})" title="Renommer">✏️</button>
                ${u.is_active
                    ? `<button class="btn btn-danger" style="padding:3px 8px;font-size:12px;" onclick="window.ConfigView._toggleOrgUser(${u.id},false)">${window.i18n.t('btn_deactivate')}</button>`
                    : `<button class="btn btn-primary" style="padding:3px 8px;font-size:12px;" onclick="window.ConfigView._toggleOrgUser(${u.id},true)">${window.i18n.t('btn_reactivate')}</button>`
                }
            </div>
        `).join('');
    },

    async _addOrgUser() {
        const input = document.querySelector<HTMLInputElement>('#newOrgUserName');
        const name = input?.value.trim();
        if (!input || !name) return;
        try {
            await API.post('/api/org_users/', { name });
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
            await API.put(`/api/org_users/${id}`, { name: newName.trim() });
            showToast(window.i18n.t('toast_user_updated'), 'success');
            this._refreshOrgUsersPanel();
        } catch(e) {
            showToast(e instanceof Error ? e.message : 'Error', 'error');
        }
    },

    async _toggleOrgUser(id: number, activate: boolean) {
        try {
            await API.put(`/api/org_users/${id}`, { is_active: activate });
            showToast(activate ? window.i18n.t('toast_user_reactivated') : window.i18n.t('toast_user_deactivated'), 'success');
            this._refreshOrgUsersPanel();
        } catch(e) {
            showToast(e instanceof Error ? e.message : 'Error', 'error');
        }
    },

    // ── Improvement 03: Shared Mode ──────────────────────────────────
    async _refreshSharedModePanel() {
        const panel = document.getElementById('configSharedModePanel');
        const statusEl = document.getElementById('sharedModeStatus');
        const actionsEl = document.getElementById('sharedModeActions');
        if (!statusEl || !actionsEl) return;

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

        try {
            const status = await API.get<{active: boolean; mode: string; path: string}>('/api/config/shared-mode');

            if (status.active) {
                const modeLabel = status.mode === 'custom' ? '📁' : '🖥️';
                statusEl.innerHTML = `
                    <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                        <span class="license-badge active">✅ ${window.i18n.t('config_shared_mode_active')}</span>
                        <span style="font-size: 12px; color: var(--text-muted);">${modeLabel} ${escapeHtml(status.path)}</span>
                    </div>
                `;
                actionsEl.innerHTML = `
                    <button class="btn btn-danger" style="padding: 6px 14px; font-size: 12px;" onclick="window.ConfigView._disableSharedMode()">
                        ${window.i18n.t('config_shared_mode_deactivate')}
                    </button>
                `;
            } else {
                statusEl.innerHTML = `
                    <span class="license-badge inactive">📴 ${window.i18n.t('config_shared_mode_inactive')}</span>
                `;
                actionsEl.innerHTML = `
                    <button class="btn btn-primary" style="padding: 6px 14px; font-size: 12px;" onclick="window.ConfigView._enableSharedMode('programdata')">
                        🖥️ ${window.i18n.t('config_shared_mode_default_btn')}
                    </button>
                    <button class="btn btn-secondary" style="padding: 6px 14px; font-size: 12px;" onclick="window.ConfigView._enableSharedModeCustom()">
                        📁 ${window.i18n.t('config_shared_mode_custom')}
                    </button>
                `;
            }
        } catch (e) {
            statusEl.innerHTML = '<span style="color: var(--text-muted); font-size: 12px;">—</span>';
            actionsEl.innerHTML = '';
        }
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
