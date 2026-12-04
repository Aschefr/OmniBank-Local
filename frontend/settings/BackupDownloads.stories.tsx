import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {backupDownloads} from './backupDownloads';

function DownloadButtons() {
    return <>
        <button onClick={() => void backupDownloads.downloadBackup()}>Current profile</button>
        <button onClick={() => void backupDownloads.downloadAllProfilesBackup()}>All profiles</button>
    </>;
}
export default {title:'Configuration/Téléchargement des sauvegardes',component:DownloadButtons} satisfies Meta<typeof DownloadButtons>;

export const BrowserArchiveCleanup: StoryObj<typeof DownloadButtons> = {
    play:async ({canvas,userEvent}) => {
        const originals = {API:window.API, i18n:window.i18n, showToast:window.showToast, showInlineMessage:window.showInlineMessage,
            fetch:window.fetch, click:HTMLAnchorElement.prototype.click, create:URL.createObjectURL, revoke:URL.revokeObjectURL,
            tauri:window.__TAURI_INTERNALS__};
        const create = fn(() => 'blob:fixture');
        const revoke = fn();
        const notice = fn();
        const files: HTMLAnchorElement[] = [];
        const fetchArchive = fn(async () => new Response('ZIP',{headers:{'Content-Disposition':'attachment; filename="archive.zip"'}}));
        try {
            Object.assign(window,{API:{isCapacitor:() => false}, i18n:{t:(key:string) => key,tp:(key:string) => key},showToast:fn(),
                showInlineMessage:notice,fetch:fetchArchive,__TAURI_INTERNALS__:undefined});
            Object.assign(URL,{createObjectURL:create,revokeObjectURL:revoke});
            HTMLAnchorElement.prototype.click = function () {
                files.push(this);
                if (files.length === 2) throw new Error('Simulated browser download failure');
            };
            await userEvent.click(canvas.getByRole('button',{name:'Current profile'}));
            await expect(fetchArchive).toHaveBeenCalledWith('/api/backup/download');
            await expect(files[0].download).toBe('archive.zip');
            await expect(files[0].isConnected).toBe(false);
            await expect(revoke).toHaveBeenCalledWith('blob:fixture');
            await userEvent.click(canvas.getByRole('button',{name:'All profiles'}));
            await expect(fetchArchive).toHaveBeenCalledWith('/api/backup/download-all');
            await expect(files[1].isConnected).toBe(false);
            await expect(revoke).toHaveBeenCalledTimes(2);
            await expect(notice).toHaveBeenCalledOnce();
        } finally {
            Object.assign(window,{API:originals.API,i18n:originals.i18n,showToast:originals.showToast,
                showInlineMessage:originals.showInlineMessage,fetch:originals.fetch,__TAURI_INTERNALS__:originals.tauri});
            Object.assign(URL,{createObjectURL:originals.create,revokeObjectURL:originals.revoke});
            HTMLAnchorElement.prototype.click = originals.click;
        }
    },
};

export const NativeArchiveHandoff: StoryObj<typeof DownloadButtons> = {
    play:async ({canvas,userEvent}) => {
        const original = {API:window.API, i18n:window.i18n, showToast:window.showToast};
        const openFile = fn(async () => {});
        try {
            Object.assign(window,{API:{isCapacitor:() => true, openFile},i18n:{t:(key:string) => key},showToast:fn()});
            const current = canvas.getByRole('button',{name:'Current profile'});
            current.focus();
            await userEvent.keyboard('{Enter}');
            await userEvent.click(canvas.getByRole('button',{name:'All profiles'}));
            await expect(openFile.mock.calls).toEqual([['/api/backup/download'],['/api/backup/download-all']]);
        } finally { Object.assign(window,original); }
    },
};
