import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {CountdownDisplay} from './SyncCountdown';

export default {component:CountdownDisplay,title:'Auto-Pilote/Prochain relevé',args:{
    state:{kind:'locked'},inspect:fn(),unlock:fn(),t:key => (fr as Record<string,string>)[key] ?? key,
}} satisfies Meta<typeof CountdownDisplay>;

export const Locked:StoryObj<typeof CountdownDisplay> = {
    play:async ({canvas,args,userEvent}) => {
        const button=canvas.getByRole('button',{name:fr.autopilot_vault_locked});
        await userEvent.click(button);
        await expect(args.unlock).toHaveBeenCalledOnce();
        await expect(args.inspect).not.toHaveBeenCalled();
    },
};
