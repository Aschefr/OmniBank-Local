import {renderBackupStatus,type BackupStatus} from './BackupStatusPanel';
import {backupDownloads} from './backupDownloads';
import {openAttachmentFolderPrompt} from '../import/AttachmentFolder';
import {uploadAttachments} from '../import/attachments';
import {errorMessage} from '../banking/vault';

import {askRestoreSecrets, type ProtectedProfile, type RestoreSecrets} from './RestoreSecrets';

interface RestoreResponse {
    detail?: string | {code: string; profiles: ProtectedProfile[]};
    skipped?: string[];
    message?: string;
    recovery_codes?: Record<string, string>;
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

            const finish = (message: string) => {
                showInlineMessage(window.i18n.t('title_success'), message);
                setTimeout(() => window.location.reload(), 2000);
            };
            if (attachments.length) {
                openAttachmentFolderPrompt({
                    title: window.i18n.t('title_missing_attachments'),
                    message: window.i18n.tp('msg_attachments_needed', {count: attachments.length}),
                    ignoreLabel: window.i18n.t('btn_ignore'),
                    folderLabel: window.i18n.t('btn_select_folder'),
                    loadingLabel: window.i18n.t('label_loading'),
                    ignore: () => finish(window.i18n.tp('msg_import_success_no_attach', {count: data.imported})),
                    upload: async files => {
                        try {
                            const mapping = await uploadAttachments(files, attachments);
                            if (mapping) await fetch('/api/csv/update_imported_attachments', {
                                method: 'POST',
                                headers: {'Content-Type': 'application/json'},
                                body: JSON.stringify({mapping}),
                            });
                        } catch (error) {
                            console.error("Erreur de transfert des pièces jointes", error);
                        }
                        finish(window.i18n.tp('msg_import_success_with_attach', {count: data.imported}));
                    },
                });
            } else {
                finish(window.i18n.tp('msg_import_success_skipped', {count: data.imported, skipped: data.skipped}));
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
            renderBackupStatus(panel,{
                data,t:key => window.i18n.t(key),download:backupDownloads.downloadAutoBackup,
                copy:async path => {
                    await navigator.clipboard.writeText(path);
                    showToast(window.i18n.t('config_auto_backup_copied'),'success',2000);
                },
            });
        } catch (e) {
            console.error('[AutoBackup] Erreur chargement statut', e);
            renderBackupStatus(panel,null);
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
