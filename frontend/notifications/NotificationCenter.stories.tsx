import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {NotificationPanel} from './NotificationCenter';

const t = (key:string) => (fr as Record<string,string>)[key] ?? key;
const operation = {id:1, type:'system', is_read:false, title:'Dépôt', content:'19,55 €', created_at:'2026-01-08T12:00:00Z'};
export default {
    title:'Notifications/Panneau', component:NotificationPanel,
    args:{app:{loadNotifications:fn(),markAllNotifsRead:fn(),archiveAllNotifs:fn(),clearConfirmedArchives:fn(),
        handleNotifClick:fn(),handleNotifAction:fn(),archiveNotif:fn(),unarchiveNotif:fn(),_deleteConfirmedNotice:fn()},
        data:{active:[operation,{...operation,id:2,title:'Autre',content:'12 €'}], archived:[{...operation,id:3,title:'Ancien',is_read:true}], transfers:[]},
        locale:{lang:'fr',t,tp:t},aiReady:false},
} satisfies Meta<typeof NotificationPanel>;

export const FiltersAndGroups:StoryObj<typeof NotificationPanel> = {
    play:async ({canvas,userEvent}) => {
        await userEvent.click(canvas.getByTitle('Notifications'));
        const search = canvas.getByPlaceholderText(fr.notif_search_placeholder);
        await userEvent.type(search,'depot 19.55');
        await expect(canvas.getByText('Dépôt')).toBeVisible();
        await expect(canvas.queryByText('Autre')).toBeNull();
        await userEvent.click(canvas.getByTitle(fr.notif_group_by));
        const group = canvas.getByRole('button',{expanded:true,name:/Système/});
        group.focus();
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByText('Dépôt')).not.toBeVisible();
        await userEvent.keyboard(' ');
        await expect(canvas.getByText('Dépôt')).toBeVisible();
        await userEvent.clear(search);
        await userEvent.click(canvas.getByRole('button',{name:/Archives/}));
        await expect(canvas.getByText('Ancien')).toBeVisible();
        await expect(canvas.queryByText('Autre')).toBeNull();
    },
};
export const BulkActions:StoryObj<typeof NotificationPanel> = {
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByTitle('Notifications'));
        await userEvent.click(canvas.getByTitle(fr.notif_btn_mark_all_read));
        await expect(args.app.markAllNotifsRead).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.notif_btn_archive_all));
        await expect(args.app.archiveAllNotifs).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:/Archives/}));
        const clear = canvas.getByTitle(fr.notif_btn_clear_archives);
        await userEvent.click(canvas.getByText(fr.notif_btn_clear_archives));
        await expect(clear).toBeVisible();
        await expect(args.app.clearConfirmedArchives).not.toHaveBeenCalled();
        await expect(clear).toHaveTextContent(fr.notif_btn_clear_archives_confirm);
        await userEvent.click(clear);
        await expect(args.app.clearConfirmedArchives).toHaveBeenCalledOnce();
    },
};

export const ArchiveConfirmationExpires:StoryObj<typeof NotificationPanel> = {
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByTitle('Notifications'));
        await userEvent.click(canvas.getByRole('button',{name:/Archives/}));
        const clear = canvas.getByTitle(fr.notif_btn_clear_archives);
        await userEvent.click(clear);
        await expect(clear).toHaveTextContent(fr.notif_btn_clear_archives_confirm);
        await waitFor(() => expect(clear).toHaveTextContent(fr.notif_btn_clear_archives),{timeout:5500});
        await userEvent.click(clear);
        await expect(args.app.clearConfirmedArchives).not.toHaveBeenCalled();
    },
};