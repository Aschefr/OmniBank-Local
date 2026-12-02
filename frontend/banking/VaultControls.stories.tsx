import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {AutoSyncFields,VaultIndicator} from './VaultControls';

export default {
    title:'Banque/Coffre et relevés',component:AutoSyncFields,
    args:{active:true,warning:true,interval:7,t:key => (fr as Record<string,string>)[key] ?? key,toggle:fn(),change:fn(),unlock:fn()},
} satisfies Meta<typeof AutoSyncFields>;
export const LockedSchedule:StoryObj<typeof AutoSyncFields> = {
    play:async ({canvas,args,userEvent}) => {
        await expect(canvas.getByRole('combobox')).toHaveValue('7');
        await userEvent.selectOptions(canvas.getByRole('combobox'),'48');
        await expect(args.change).toHaveBeenCalledWith('48');
        await userEvent.click(canvas.getByRole('checkbox'));
        await expect(args.toggle).toHaveBeenCalledWith(false);
        await userEvent.click(canvas.getByRole('button',{name:fr.bank_sync_auto_sync_unlock_btn}));
        await expect(args.unlock).toHaveBeenCalledOnce();
    },
};
export const ServerUnlocked:StoryObj<typeof AutoSyncFields> = {
    render:args => <VaultIndicator mode="server" time="7h 30m" t={args.t} activate={args.unlock}/>,
    play:async ({canvas,args,userEvent}) => {
        const pill = canvas.getByRole('button');
        await expect(pill).toHaveTextContent('7h 30m');
        pill.focus(); await userEvent.keyboard('{Enter}');
        await expect(args.unlock).toHaveBeenCalledOnce();
    },
};
