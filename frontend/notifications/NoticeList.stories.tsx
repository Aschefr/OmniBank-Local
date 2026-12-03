import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {NoticeList} from './NoticeList';

export default {
    title:'Notifications/Liste',component:NoticeList,
    args:{
        groups:[{key:'system',title:'Système',icon:'⚙️',collapsed:false,items:[
            {id:47,title:'Compte <personnel>',content:'Vérifier le relevé',unread:true,date:'1 janv.',action:'review'},
        ]}],transfers:[],archived:false,lang:'fr',t:key => (fr as Record<string,string>)[key] ?? key,
        group:fn(),read:fn(),act:fn(),archive:fn(),restore:fn(),remove:fn(),transfer:fn(),details:fn(),
    },
} satisfies Meta<typeof NoticeList>;

export const ReadAndReview:StoryObj<typeof NoticeList> = {
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:'🔍 '+fr.notif_btn_examine}));
        await expect(args.act).toHaveBeenCalledWith(47);
        await expect(args.read).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByText('Compte <personnel>'));
        await expect(args.read).toHaveBeenCalledWith(47);
        const archive = canvas.getByRole('button',{name:fr.notif_btn_archive});
        archive.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.archive).toHaveBeenCalledOnce();
        await expect(args.archive).toHaveBeenCalledWith(47);
        await expect(args.read).toHaveBeenCalledTimes(1);
    },
};
export const Archived:StoryObj<typeof NoticeList> = {
    args:{archived:true,groups:[{key:'archive',title:'Archives',icon:'📦',collapsed:false,items:[
        {id:51,title:'Solde',content:'12,34 €',unread:false,date:'2 janv.',archivedDate:'3 janv.',action:null},
    ]}]},
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:fr.notif_btn_unarchive}));
        await expect(args.restore).toHaveBeenCalledOnce();
        await expect(args.restore).toHaveBeenCalledWith(51);
        await userEvent.click(canvas.getByTitle(fr.notif_btn_delete_perm));
        await expect(args.remove).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button',{name:'Confirmer ?'}));
        await expect(args.remove).toHaveBeenCalledWith(51);
    },
};
export const PendingTransfer:StoryObj<typeof NoticeList> = {
    args:{groups:[],transfers:[{cross_profile_link_id:"test'&",amount:-12.75,date_operation:'2026-01-02',origin_subject:'<logement>'}]},
    play:async ({canvas,args,userEvent}) => {
        await expect(canvas.getByText('+12,75 €')).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:fr.cross_profile_btn_accept}));
        await expect(args.transfer).toHaveBeenCalledWith("test'&",'accept');
        await userEvent.click(canvas.getByRole('button',{name:fr.cross_profile_btn_reject}));
        await expect(args.transfer).toHaveBeenNthCalledWith(2,"test'&",'reject');
        await userEvent.click(canvas.getByRole('button',{name:fr.cross_profile_btn_details}));
        await expect(args.details).toHaveBeenCalledOnce();
    },
};
