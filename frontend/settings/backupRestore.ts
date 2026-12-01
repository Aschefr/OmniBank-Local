import {errorMessage} from '../banking/vault';

import {askRestoreSecrets, type ProtectedProfile, type RestoreSecrets} from './RestoreSecrets';

interface RestoreResponse {
    detail?: string | {code: string; profiles: ProtectedProfile[]};
    skipped?: string[];
    message?: string;
    recovery_codes?: Record<string, string>;
}

interface BackupStatus {
    status?: {last_date?: string; last_size_bytes?: number; success: boolean; error?: string};
    files?: {created: string; filename: string; size_bytes: number}[];
    backups_dir?: string;
}

function backupSize(bytes: number) {
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

export const backupRestore = {
    async importRawCSV(event: Event) {
        const picker = event.target;
        if (!(picker instanceof HTMLInputElement)) return;
        const file = picker.files?.[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('file', file);

        try {
            const res = await fetch('/api/csv/import', {
                method: 'POST',
                body: formData
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || "Upload failed");
            }

            const data: {attachments_needed?: string[]; imported: number; skipped: number} = await res.json();
            const attachments = data.attachments_needed ?? [];

            if (attachments.length > 0) {
                // Create a manual trigger modal to bypass browser async popup blockers
                const overlay = document.createElement('div');
                overlay.style.position = 'fixed';
                overlay.style.top = '0'; overlay.style.left = '0'; overlay.style.width = '100vw'; overlay.style.height = '100vh';
                overlay.style.backgroundColor = 'rgba(0,0,0,0.5)';
                overlay.style.display = 'flex'; overlay.style.alignItems = 'center'; overlay.style.justifyContent = 'center';
                overlay.style.zIndex = '9999';

                const modal = document.createElement('div');
                modal.style.background = 'var(--bg-surface)';
                modal.style.padding = '20px';
                modal.style.borderRadius = '8px';
                modal.style.maxWidth = '500px';
                modal.style.textAlign = 'center';
                modal.style.boxShadow = '0 4px 15px rgba(0,0,0,0.2)';

                const title = document.createElement('h3');
                title.textContent = window.i18n.t('title_missing_attachments');
                title.style.marginTop = '0';

                const text = document.createElement('p');
                text.textContent = window.i18n.tp('msg_attachments_needed', {count: attachments.length});

                const btnContainer = document.createElement('div');
                btnContainer.style.marginTop = '20px';
                btnContainer.style.display = 'flex';
                btnContainer.style.justifyContent = 'center';
                btnContainer.style.gap = '10px';

                const btnCancel = document.createElement('button');
                btnCancel.className = 'btn btn-secondary';
                btnCancel.textContent = window.i18n.t('btn_ignore');
                btnCancel.onclick = () => {
                    document.body.removeChild(overlay);
                    showInlineMessage(window.i18n.t('title_success'), window.i18n.tp('msg_import_success_no_attach', {count: data.imported}));
                    setTimeout(() => window.location.reload(), 2000);
                };

                const label = document.createElement('label');
                label.className = 'btn btn-primary';
                label.style.cursor = 'pointer';
                label.textContent = window.i18n.t('btn_select_folder');

                const input = document.createElement('input');
                input.type = 'file';
                input.webkitdirectory = true;
                input.style.display = 'none';

                label.appendChild(input);
                btnContainer.appendChild(btnCancel);
                btnContainer.appendChild(label);

                modal.appendChild(title);
                modal.appendChild(text);
                modal.appendChild(btnContainer);
                overlay.appendChild(modal);
                document.body.appendChild(overlay);

                input.onchange = async () => {
                    label.textContent = window.i18n.t('label_loading');
                    label.style.pointerEvents = "none";
                    btnCancel.disabled = true;

                    if (!input.files?.length) {
                        document.body.removeChild(overlay);
                        showInlineMessage(window.i18n.t('title_success'), window.i18n.tp('msg_import_success_no_attach', {count: data.imported}));
                        setTimeout(() => window.location.reload(), 2000);
                        return;
                    }

                    const files = Array.from(input.files);
                    const formDataUpload = new FormData();
                    const paths = [];

                    for (const att of attachments) {
                        const expectedName = att.replace(/\\/g, '/').split('/').pop() || '';
                        const matchedFile = files.find(f => f.name === expectedName || f.webkitRelativePath.endsWith(expectedName));
                        if (matchedFile) {
                            formDataUpload.append("files", matchedFile);
                            paths.push(att);
                        }
                    }

                    if (paths.length > 0) {
                        formDataUpload.append("relative_paths", JSON.stringify(paths));
                        try {
                            const upRes = await fetch('/api/csv/upload_attachments', {
                                method: 'POST',
                                body: formDataUpload
                            });
                            const upData = await upRes.json();
                            if (upData.saved) {
                                await fetch('/api/csv/update_imported_attachments', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ mapping: upData.saved })
                                });
                            }
                        } catch(err) {
                            console.error("Erreur upload attachments", err);
                        }
                    }

                    document.body.removeChild(overlay);
                    showInlineMessage(window.i18n.t('title_success'), window.i18n.tp('msg_import_success_with_attach', {count: data.imported}));
                    setTimeout(() => window.location.reload(), 2000);
                };
            } else {
                showInlineMessage(window.i18n.t('title_success'), window.i18n.tp('msg_import_success_skipped', {count: data.imported, skipped: data.skipped}));
                setTimeout(() => window.location.reload(), 2000);
            }
        } catch (e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_error'), window.i18n.tp('msg_import_failed', {error: errorMessage(e)}));
        } finally {
            picker.value = '';
        }
    },

    async clearDB() {
        const i18nMsg = window.i18n.t('alert_clear_db');
        if (await showInlineConfirm(window.i18n.t('title_confirmation'), i18nMsg)) {
            try {
                await API.del('/api/transactions/all/clear', null, { 'X-Confirm-Danger': 'clear' });
                showToast(window.i18n.t('msg_db_cleared'), 'success');
                // Trigger setup wizard instead of full reload
                if (window.SetupWizard) {
                    window.SetupWizard.show();
                } else {
                    window.location.reload();
                }
            } catch (e) {
                console.error(e);
                showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_db_clear_error'));
            }
        }
    },

    async restoreBackup(event: Event) {
        const picker = event.target;
        if (!(picker instanceof HTMLInputElement)) return;
        const file = picker.files?.[0];
        if (!file) return;

        const confirmMsg = window.i18n.t('alert_restore_backup');
        if (!await showInlineConfirm(window.i18n.t('title_restore_critical'), confirmMsg)) {
            picker.value = '';
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

        try {
            const res = await fetch('/api/backup/upload', {
                method: 'POST',
                body: formData
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.detail || "Upload failed");
            }

            showInlineMessage(window.i18n.t('title_success'), window.i18n.t('msg_restore_success'));
            setTimeout(() => window.location.reload(), 1500);
        } catch (e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_error'), window.i18n.tp('msg_restore_failed', {error: errorMessage(e)}));
        } finally {
            picker.value = '';
        }
    },

    openDataCleanupModal() {
        if (window.DataCleanupModal) {
            window.DataCleanupModal.open();
        }
    },

    async _refreshAutoBackupStatus() {
        const panel = document.getElementById('autoBackupStatusPanel');
        if (!panel) return;

        try {
            const data = await API.get<BackupStatus>('/api/backup/auto/status');
            const status = data.status;
            const files = data.files || [];
            const dir = data.backups_dir || '';

            if (!status && files.length === 0) {
                panel.innerHTML = `<p style="color: var(--text-muted); font-size: 12px; font-style: italic;" data-i18n="config_auto_backup_none_yet">${window.i18n.t('config_auto_backup_none_yet')}</p>`;
                return;
            }

            let html = '';

            // Last backup status
            if (status) {
                const dateStr = status.last_date ? new Date(status.last_date).toLocaleString() : '-';
                const sizeStr = status.last_size_bytes ? backupSize(status.last_size_bytes) : '-';
                const statusIcon = status.success ? '✅' : '❌';
                const statusLabel = status.success
                    ? window.i18n.t('config_auto_backup_success')
                    : (window.i18n.t('config_auto_backup_failed') + (status.error ? ': ' + window.escapeHtml(status.error) : ''));

                html += `
                <div style="background: var(--bg-main); border-radius: 8px; padding: 12px; margin-bottom: 12px; border: 1px solid var(--border-color);">
                    <div style="display: flex; gap: 20px; flex-wrap: wrap; font-size: 12px;">
                        <div>📅 <strong>${window.i18n.t('config_auto_backup_last')} :</strong> ${dateStr} — ${sizeStr}</div>
                        <div>${statusIcon} ${statusLabel}</div>
                    </div>
                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 8px;">
                        📂 <strong>${window.i18n.t('config_auto_backup_path')} :</strong>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; margin-top: 4px;">
                        <input type="text" readonly value="${window.escapeHtml(dir)}" id="autoBackupPathInput" style="flex: 1; font-size: 12px; font-family: monospace; padding: 4px 8px; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-main); cursor: text; min-width: 0;" onclick="this.select()">
                        <button class="btn btn-secondary btn-xs" style="padding: 4px 10px; font-size: 12px; white-space: nowrap;" onclick="navigator.clipboard.writeText(document.getElementById('autoBackupPathInput').value).then(()=>showToast(window.i18n.t('config_auto_backup_copied'),'success',2000))" title="${window.i18n.t('config_auto_backup_copy_path')}">📋 ${window.i18n.t('config_auto_backup_copy_path')}</button>
                    </div>
                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 5px; font-style: italic;">
                        🔒 ${window.i18n.t('config_auto_backup_path_hint')}
                    </div>
                </div>`;
            }

            // List available backups
            if (files.length > 0) {
                html += `<div style="font-size: 12px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; margin-bottom: 6px;" data-i18n="config_auto_backup_available">${window.i18n.t('config_auto_backup_available')}</div>`;
                html += '<div style="display: flex; flex-direction: column; gap: 4px;">';
                for (const f of files) {
                    const fDate = new Date(f.created).toLocaleString();
                    const fSize = backupSize(f.size_bytes);
                    html += `
                    <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: var(--bg-main); border-radius: 6px; border: 1px solid var(--border-color); font-size: 12px;">
                        <span>📦 ${window.escapeHtml(f.filename)} <span style="color: var(--text-muted);">(${fDate} — ${fSize})</span></span>
                        <button class="btn btn-secondary" style="padding: 2px 8px; font-size: 12px;" onclick="window.ConfigView.downloadAutoBackup(${window.jsArg(f.filename)})">💾</button>
                    </div>`;
                }
                html += '</div>';
            }

            panel.innerHTML = html;
        } catch (e) {
            console.error('[AutoBackup] Erreur chargement statut', e);
            panel.innerHTML = '';
        }
    },

    async triggerAutoBackup() {
        const btn = document.querySelector<HTMLButtonElement>('#btnTriggerAutoBackup');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ ' + window.i18n.t('config_auto_backup_triggered'); }

        try {
            const res = await fetch('/api/backup/auto/trigger', { method: 'POST' });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.detail || `HTTP ${res.status}`);
            }
            showToast(window.i18n.t('config_auto_backup_trigger_ok'), 'success', 3000);
            await this._refreshAutoBackupStatus();
        } catch (e) {
            console.error('[AutoBackup] Échec du déclenchement', e);
            showToast(window.i18n.t('config_auto_backup_trigger_fail').replace('{error}', errorMessage(e)), 'error', 4000);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '▶️ <span data-i18n="config_auto_backup_trigger">' + window.i18n.t('config_auto_backup_trigger') + '</span>';
            }
        }
    },

    _askRestoreSecrets: askRestoreSecrets,

    async restoreAllProfilesBackup(event: Event) {
        const picker = event.target;
        if (!(picker instanceof HTMLInputElement)) return;
        const file = picker.files?.[0];
        if (!file) return;

        if (!await showInlineConfirm(window.i18n.t('title_restore_critical'), window.i18n.t('alert_restore_all_profiles'))) {
            picker.value = '';
            return;
        }

        const send = (secrets: RestoreSecrets | null) => {
            const formData = new FormData();
            formData.append('file', file);
            if (secrets) formData.append('secrets', JSON.stringify(secrets));
            return fetch('/api/backup/upload-all', { method: 'POST', body: formData });
        };

        try {
            showToast(window.i18n.t('msg_restore_all_progress'), "info");
            let res = await send(null);
            let body: RestoreResponse = await res.json().catch(() => ({}));

            // Profils protégés : demander leur code, autant de fois que nécessaire
            if (res.status === 409 && body.detail && typeof body.detail === 'object' && body.detail.code === 'secrets_required') {
                const profiles = body.detail.profiles;
                let errorText = '';
                while (true) {
                    const secrets = await this._askRestoreSecrets(profiles, errorText);
                    if (secrets === null) return;
                    res = await send(secrets);
                    body = await res.json().catch(() => ({}));
                    if (![400, 401, 429].includes(res.status)) break;
                    errorText = typeof body.detail === 'string' ? body.detail : 'Code incorrect';
                }
            }

            if (!res.ok) {
                const detail = typeof body.detail === 'string' ? body.detail : '';
                throw new Error(detail || window.i18n.t('msg_restore_all_failed').replace('{error}', ''));
            }

            for (const code of Object.values(body.recovery_codes || {})) {
                if (window.app && window.app.showRecoveryCode) await window.app.showRecoveryCode(code);
            }
            if (body.skipped && body.skipped.length) {
                await showInlineMessage(window.i18n.t('msg_restore_all_success'), body.message ?? '');
            } else {
                showToast(window.i18n.t('msg_restore_all_success'), "success");
            }
            setTimeout(() => window.location.reload(), 1500);
        } catch (err) {
            console.error(err);
            showToast(window.i18n.t('msg_restore_all_failed').replace('{error}', errorMessage(err) || ''), "error");
        } finally {
            picker.value = '';
        }
    }
};
