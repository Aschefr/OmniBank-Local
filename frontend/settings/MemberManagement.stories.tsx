import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {MemberManagement} from './MemberManagement';

let active = false;
const service = {
    list:fn(async () => [{id:3,name:'Sam',is_active:active}]),
    add:fn(async (name: string) => ({id:4,name,is_active:true})),
    rename:fn(async () => {}),
    setActive:fn(async (_id:number,value:boolean) => {active = value;}),
};
export default {
    title:'Configuration/Membres', component:MemberManagement,
    args:{service,t:key => (en as Record<string,string>)[key] ?? key},
    beforeEach() {
        active = false;
        const original = window.showToast;
        window.showToast = fn();
        return () => { window.showToast = original; };
    },
} satisfies Meta<typeof MemberManagement>;
export const ReactivateAndCancelRename: StoryObj<typeof MemberManagement> = {
    play:async ({canvas,userEvent}) => {
        await userEvent.click(await canvas.findByRole('button',{name:en.btn_reactivate}));
        await expect(service.setActive).toHaveBeenCalledWith(3,true);
        await expect(await canvas.findByText(en.label_active)).toBeVisible();
        await userEvent.click(canvas.getByTitle('Renommer'));
        const dialog = await canvas.findByRole('dialog');
        const input = dialog.querySelector('input')!;
        await userEvent.clear(input);
        await userEvent.type(input,'Draft name{Escape}');
        await expect(canvas.queryByRole('dialog')).toBeNull();
        await expect(service.rename).not.toHaveBeenCalled();
        await expect(canvas.getByText('Sam')).toBeVisible();
    },
};
