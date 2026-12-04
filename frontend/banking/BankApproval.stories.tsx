import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {BankApproval} from './BankApproval';

export default {title:'Banque/Validation du relevé',component:BankApproval,args:{
    app:false,message:'Validation du relevé',t:key=>fr[key as keyof typeof fr] ?? key,submit:fn(),cancel:fn(),
}} satisfies Meta<typeof BankApproval>;
export const Code: StoryObj<typeof BankApproval> = {
    play:async ({canvas,args,userEvent}) => {
        await userEvent.type(canvas.getByRole('textbox'), '123456');
        await userEvent.click(canvas.getByRole('button',{name:fr.bank_sync_2fa_send_btn}));
        await expect(args.submit).toHaveBeenCalledWith("123456");
    },
};
export const MobileConfirmation: StoryObj<typeof BankApproval> = {
    args:{app:true},
    play:async ({canvas,args,userEvent}) => {
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(canvas.getByText(fr.bank_sync_2fa_auto_detect)).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:fr.bank_sync_cancel}));
        await expect(args.cancel).toHaveBeenCalledOnce();
    },
};
