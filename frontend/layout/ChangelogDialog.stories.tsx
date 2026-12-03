import type {Meta,StoryObj} from '@storybook/react-vite';
import {useState} from 'react';
import {expect,fn,spyOn,waitFor} from 'storybook/test';
import {ChangelogDialog} from './ChangelogDialog';
import {changelogRequest,requestChangelog,type Changelog} from './changelog';

export default {
    title:'Navigation/Nouveautés',
    component:ChangelogDialog,
    render:args => <>
        <button onClick={() => requestChangelog('1.13.0')}>v1.13.0</button>
        <ChangelogDialog {...args}/>
    </>,
} satisfies Meta<typeof ChangelogDialog>;

export const DismissAndRestoreFocus:StoryObj<typeof ChangelogDialog> = {
    args:{load:async () => ({version:'1.12.0'})},
    play:async ({canvas,userEvent}) => {
        const trigger = canvas.getByRole('button',{name:'v1.13.0'});
        trigger.focus();
        await userEvent.keyboard('{Enter}');
        await expect(await canvas.findByRole('heading',{name:'Nouveautés'})).toHaveFocus();
        await expect(await canvas.findByText('Aucune note de version disponible.')).toBeVisible();
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
        await expect(trigger).toHaveFocus();

        await userEvent.click(trigger);
        await userEvent.click(canvas.getAllByRole('button',{name:'Fermer'})[0]);
        await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
        await userEvent.click(trigger);
        await userEvent.click(canvas.getAllByRole('button',{name:'Fermer'})[1]);
        await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
    },
};

let finishOldRequest: (data:Changelog) => void;
export const IgnoreClosedRequest:StoryObj<typeof ChangelogDialog> = {
    args:{load:version => version === '1.12.0' ? new Promise(resolve => {finishOldRequest = resolve;}) : Promise.resolve({version})},
    play:async ({canvas,userEvent}) => {
        requestChangelog('1.12.0');
        await canvas.findByRole('dialog');
        await waitFor(() => expect(typeof finishOldRequest).toBe('function'));
        await userEvent.keyboard('{Escape}');
        await userEvent.click(canvas.getByRole('button',{name:'v1.13.0'}));
        await canvas.findByText('Aucune note de version disponible.');
        finishOldRequest({version:'1.12.0', notes:'Ancienne réponse'});
        await new Promise(requestAnimationFrame);
        await expect(canvas.queryByText('Ancienne réponse')).not.toBeInTheDocument();
        await expect(canvas.getByText('Aucune note de version disponible.')).toBeVisible();
    },
};

export const RemoveRequestListener:StoryObj<typeof ChangelogDialog> = {
    args:{load:fn(async () => ({version:'1.13.0'}))},
    render:args => {
        const [mounted,setMounted] = useState(true);
        return <>
            <button onClick={() => setMounted(false)}>Démonter</button>
            {mounted && <ChangelogDialog {...args}/>}
        </>;
    },
    play:async ({canvas,userEvent,args}) => {
        requestChangelog('1.13.0');
        await canvas.findByText('Aucune note de version disponible.');
        const removeListener = spyOn(document,'removeEventListener');
        try {
            await userEvent.click(canvas.getByRole('button',{name:'Démonter'}));
            await expect(removeListener).toHaveBeenCalledWith(changelogRequest,expect.any(Function));
        } finally {
            removeListener.mockRestore();
        }
        requestChangelog('1.13.0');
        await new Promise(requestAnimationFrame);
        await expect(args.load).toHaveBeenCalledOnce();
        await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
    },
};
