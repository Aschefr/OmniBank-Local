import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {AccountMappingRows} from './AccountMappingRows';

const t = (key:string) => (fr as Record<string,string>)[key] ?? key;
const remote = {id:"livret'1",label:'Livret <A>',currency:'CHF',balance:12.75};
export default {
    title:'Banque/Association des comptes',component:AccountMappingRows,
    args:{bulk:{rows:[{id:remote.id,name:remote.label,selected:false,amount:'+12.75 CHF',negative:false,description:'Livret'}],free:1,submit:fn(),t},
        cards:[{remote,detected:'Livret',mapped:'',locals:[],t,create:fn()}]},
} satisfies Meta<typeof AccountMappingRows>;

export const ConfigureAccount:StoryObj<typeof AccountMappingRows> = {
    play:async ({args,canvas,userEvent}) => {
        await expect(canvas.getByRole('button',{name:fr.bank_sync_bulk_btn_none})).toBeDisabled();
        await userEvent.click(canvas.getByRole('checkbox'));
        await expect(canvas.getByRole('button',{name:fr.bank_sync_bulk_btn_one})).toBeEnabled();
        await userEvent.click(canvas.getByTitle(fr.bank_sync_btn_create_account_tooltip));
        await expect(canvas.getByLabelText(fr.bank_sync_custom_create_name)).toHaveFocus();
        await expect(canvas.getByLabelText(fr.bank_sync_custom_create_type)).toHaveValue('Livret');
        await expect(canvas.getByLabelText(fr.bank_sync_custom_create_balance)).toHaveValue(12.75);
        await userEvent.click(canvas.getByRole('button',{name:fr.bank_sync_custom_create_submit}));
        await expect(args.cards[0].create).toHaveBeenCalledWith(remote.id,'CHF');
    },
};
