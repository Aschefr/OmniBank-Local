import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {SharedStorage} from './OrganizationPanels';

export default {title:'Settings/Shared storage',component:SharedStorage,
    args:{t:key=>key,enable:fn(),custom:fn(),disable:fn()}} satisfies Meta<typeof SharedStorage>;

export const Active:StoryObj<typeof SharedStorage> = {
    args:{status:{active:true,mode:'custom',path:'D:/Comptabilité <équipe>'}},
    play:async ({canvas,userEvent,args}) => {
        await expect(canvas.getByText(/Comptabilité <équipe>/)).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:'config_shared_mode_deactivate'}));
        await expect(args.disable).toHaveBeenCalledOnce();
    },
};
export const Inactive:StoryObj<typeof SharedStorage> = {
    args:{status:{active:false,mode:'',path:''}},
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('button',{name:/config_shared_mode_custom/}));
        await expect(args.custom).toHaveBeenCalledOnce();
        await expect(args.enable).not.toHaveBeenCalled();
    },
};
export const DefaultLocation:StoryObj<typeof SharedStorage> = {
    args:{status:{active:false,mode:'',path:''}},
    play:async ({canvas,userEvent,args}) => {
        const enable=canvas.getByRole('button',{name:/config_shared_mode_default_btn/});
        await userEvent.tab();
        await expect(enable).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await expect(args.enable).toHaveBeenCalledOnce();
    },
};
