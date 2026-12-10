import type {Meta,StoryObj} from '@storybook/react-vite';
import {useState} from 'react';
import {expect,fn,spyOn,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {CountdownDisplay,SyncCountdown,syncCountdown} from './SyncCountdown';

export default {component:CountdownDisplay,title:'Auto-Pilote/Prochain relevé',args:{
    state:{kind:'locked'},inspect:fn(),unlock:fn(),t:key => (fr as Record<string,string>)[key] ?? key,
}} satisfies Meta<typeof CountdownDisplay>;

export const Locked:StoryObj<typeof CountdownDisplay> = {
    play:async ({canvas,args,userEvent}) => {
        const button=canvas.getByRole('button',{name:fr.autopilot_vault_locked_title});
        await userEvent.click(button);
        await expect(args.unlock).toHaveBeenCalledOnce();
        await expect(args.inspect).not.toHaveBeenCalled();
        button.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.unlock).toHaveBeenCalledTimes(2);
    },
};

export const Inspect:StoryObj<typeof CountdownDisplay> = {
    args:{state:{kind:'import'}},
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByText(fr.autopilot_sync_on_import));
        await expect(args.inspect).toHaveBeenCalledOnce();
        canvas.getByRole('button').focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.inspect).toHaveBeenCalledTimes(2);
    },
};

export const TimerLifecycle:StoryObj<typeof CountdownDisplay> = {
    render:args => {
        const [visible,setVisible]=useState(true);
        return <><button onClick={() => setVisible(false)}>Leave</button>{visible && <SyncCountdown {...args}/>}</>;
    },
    play:async ({canvas,userEvent}) => {
        const due=fn();
        const start=spyOn(window,'setInterval');
        const stop=spyOn(window,'clearInterval');
        try {
            syncCountdown.current!.schedule(Date.now()+1800,due);
            await waitFor(() => expect(canvas.getByText('1s')).toBeVisible());
            await waitFor(() => expect(due).toHaveBeenCalledOnce(),{timeout:3200});
            await expect(canvas.getByText(fr.autopilot_sync_running)).toBeVisible();
            syncCountdown.current!.schedule(Date.now()+60000,due);
            await waitFor(() => expect(start.mock.calls.filter(([,delay]) => delay===1000)).toHaveLength(2));
            const index=start.mock.calls.map(([,delay]) => delay).lastIndexOf(1000);
            const timer=start.mock.results[index].value;
            await userEvent.click(canvas.getByRole('button',{name:'Leave'}));
            await expect(stop).toHaveBeenCalledWith(timer);
            await expect(syncCountdown.current).toBeNull();
            await expect(due).toHaveBeenCalledOnce();
        } finally {start.mockRestore();stop.mockRestore();}
    },
};
