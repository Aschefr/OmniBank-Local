import {showExportColumns} from './ExportColumns';

function downloadLink(url: string, filename: string) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    try {
        link.click();
    } finally {
        link.remove();
    }
}

function announceNativeDownload() {
    showToast(window.i18n.t('msg_backup_browser') || "Le téléchargement s'ouvre dans votre navigateur...", 'info', 4000);
}

async function downloadArchive(endpoint: string, kind: 'profile' | 'global' | 'automatic', savedName?: string) {
    try {
        if (window.__TAURI_INTERNALS__ || API.isCapacitor()) {
            announceNativeDownload();
            await API.openFile(endpoint);
            return;
        }
        if (kind !== 'automatic') showToast(window.i18n.t('label_loading') || 'Préparation...', 'info', 5000);
        const response = await fetch(endpoint);
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || `HTTP ${response.status}`);
        }
        const date = new Date().toISOString().slice(0, 10);
        const prefix = kind === 'global' ? 'omnibank_GLOBAL_backup_' : 'omnibank_backup_';
        const filename = savedName ?? response.headers.get('content-disposition')?.match(/filename="?([^"]+)"?/)?.[1]
            ?? `${prefix}${date}.zip`;
        const url = URL.createObjectURL(await response.blob());
        try {
            downloadLink(url, filename);
        } finally {
            URL.revokeObjectURL(url);
        }
        const skipped = kind === 'global' && response.headers.get('X-OmniBank-Skipped-Profiles');
        if (skipped) {
            showInlineMessage('Sauvegarde incomplète', `Profils protégés non inclus : ${decodeURIComponent(skipped)}. ` +
                "Déverrouillez-les une fois avec leur PIN pour qu'ils soient inclus (chiffrés) dans les prochaines sauvegardes.");
        }
    } catch (error) {
        console.error('[Sauvegarde] Échec du téléchargement', error);
        showInlineMessage(window.i18n.t('title_error'), window.i18n.tp('msg_error_generic', {
            error: error instanceof Error ? error.message : String(error),
        }));
    }
}

export const backupDownloads = {
    async exportCSV() {
        const host = document.getElementById('exportColumnsContainer');
        if (!host) {
            await this._downloadCSV('/api/csv/export');
            return;
        }
        showExportColumns(host);
        document.getElementById('exportConfigModal')!.style.display = 'flex';
    },

    confirmExportCSV() {
        const columns = Array.from(document.querySelectorAll<HTMLInputElement>('.export-col-cb:checked'), cb => cb.value);
        if (!columns.length) {
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_select_columns'));
            return;
        }
        document.getElementById('exportConfigModal')!.style.display = 'none';
        return this._downloadCSV('/api/csv/export?cols=' + encodeURIComponent(columns.join(',')));
    },

    async _downloadCSV(endpoint: string) {
        if (window.__TAURI_INTERNALS__) {
            announceNativeDownload();
            try {
                await window.__TAURI_INTERNALS__.invoke('plugin:shell|open', {path: await API.withSession(location.origin + endpoint)});
            } catch (error) {
                console.error('[Export CSV] Échec du téléchargement', error);
            }
            return;
        }
        downloadLink(await API.withSession(API.fullUrl(endpoint)), '');
    },

    downloadBackup: () => downloadArchive('/api/backup/download', 'profile'),
    downloadAutoBackup: (filename: string) => downloadArchive('/api/backup/auto/download/' + encodeURIComponent(filename), 'automatic', filename),
    downloadAllProfilesBackup: () => downloadArchive('/api/backup/download-all', 'global'),
};
