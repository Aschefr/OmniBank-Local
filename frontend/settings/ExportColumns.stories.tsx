import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor, within} from 'storybook/test';
import {ExportColumns} from './ExportColumns';
import {backupDownloads} from './backupDownloads';
import fr from '../../static/i18n/fr.json';

export const DesktopDownload: StoryObj<typeof ExportColumns> = {
    render:()=><button onClick={()=>void backupDownloads.confirmExportCSV(['Date opération','Montant'])}>CSV</button>,
    play:async({canvas,userEvent})=>{
        const invoke=fn(async()=>{});
        const withSession=fn(async (url:string)=>url);
        const globals={API:window.API,i18n:window.i18n,showToast:window.showToast,__TAURI_INTERNALS__:window.__TAURI_INTERNALS__};
        Object.assign(window,{API:{withSession},i18n:{t:(key:string)=>key},showToast:fn(),__TAURI_INTERNALS__:{invoke}});
        try {
            await userEvent.click(canvas.getByRole('button',{name:'CSV'}));
            const url=new URL('/api/csv/export',window.location.origin);
            url.searchParams.set('cols','Date opération,Montant');
            await waitFor(()=>expect(invoke).toHaveBeenCalledOnce());
            const sessionUrl=new URL(withSession.mock.calls[0][0]);
            await expect(sessionUrl.pathname).toBe(url.pathname);
            await expect(sessionUrl.searchParams.get('cols')).toBe(url.searchParams.get('cols'));
            await expect(invoke).toHaveBeenCalledWith('plugin:shell|open',{path:sessionUrl.href});
        } finally {
            Object.assign(window,globals);
        }
    },
};

export default {title:'Settings/CSV export', component:ExportColumns, args:{translate:() => ''}} satisfies Meta<typeof ExportColumns>;

export const ChooseColumns: StoryObj<typeof ExportColumns> = {
    play:async ({canvas, userEvent}) => {
        const columns = canvas.getAllByRole('checkbox');
        await expect(columns).toHaveLength(17);
        const amount = canvas.getByRole('checkbox', {name:'Montant'});
        await expect(amount).toBeChecked();
        await userEvent.click(amount);
        await expect(amount).not.toBeChecked();
        await expect(canvas.getByRole('checkbox', {name:'Date opération'})).toBeChecked();
    },
};

export const ConfirmConfiguration: StoryObj<typeof ExportColumns> = {
    render:()=><button onClick={()=>void backupDownloads.exportCSV()}>CSV</button>,
    play:async({canvas,userEvent})=>{
        const trigger=canvas.getByRole('button',{name:'CSV'});
        const message=fn();
        const withSession=fn(async (url:string)=>url);
        const t=(key:string)=>(fr as Record<string,string>)[key] ?? key;
        const globals={i18n:window.i18n,API:window.API,showInlineMessage:window.showInlineMessage};
        const downloads:string[]=[];
        const originalClick=HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click=function(){downloads.push(this.getAttribute('href')!);};
        Object.assign(window,{i18n:{t},API:{withSession,fullUrl:(path:string)=>path},showInlineMessage:message});
        const body=within(document.body);
        try {
            await userEvent.click(trigger);
            let dialog=within(body.getByRole('dialog'));
            for (const checkbox of dialog.getAllByRole('checkbox')) await userEvent.click(checkbox);
            await userEvent.click(dialog.getByRole('button',{name:/Exporter/}));
            await expect(message).toHaveBeenCalledWith(t('title_info'),t('msg_select_columns'));
            await expect(withSession).not.toHaveBeenCalled();
            await userEvent.keyboard('{Escape}');
            await expect(body.queryByRole('dialog')).toBeNull();
            await expect(trigger).toHaveFocus();

            await userEvent.click(trigger);
            dialog=within(body.getByRole('dialog'));
            await expect(dialog.getAllByRole('checkbox').every(el=>(el as HTMLInputElement).checked)).toBe(true);
            await userEvent.click(dialog.getByRole('checkbox',{name:'Montant'}));
            await userEvent.click(dialog.getByRole('button',{name:/Exporter/}));
            await waitFor(()=>expect(downloads).toHaveLength(1));
            const url=new URL(downloads[0],window.location.origin);
            await expect(url.pathname).toBe('/api/csv/export');
            const columns=url.searchParams.get('cols')!.split(',');
            await expect(columns).toHaveLength(16);
            await expect(columns).not.toContain('Montant');
            await expect(columns[0]).toBe('Date de saisie');
            await expect(body.queryByRole('dialog')).toBeNull();
        } finally {
            if (body.queryByRole('dialog')) await userEvent.keyboard('{Escape}');
            HTMLAnchorElement.prototype.click=originalClick;
            Object.assign(window,globals);
        }
    },
};
