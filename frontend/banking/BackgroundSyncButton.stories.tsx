import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {BackgroundSyncButton, publishBackgroundSync} from './BackgroundSyncButton';

export default {
    title:'Banque/Relevé en arrière-plan', component:BackgroundSyncButton,
    args:{cockpit:true, t:key => (fr as Record<string,string>)[key] ?? key, run:fn()},
    beforeEach() {
        publishBackgroundSync({phase:'idle', available:true, label:null, progress:4, refining:false});
        return () => publishBackgroundSync({phase:'idle', available:undefined, label:null, progress:4, refining:false});
    },
} satisfies Meta<typeof BackgroundSyncButton>;

export const Progress: StoryObj<typeof BackgroundSyncButton> = {
    play:async ({canvas, userEvent, args}) => {
        const button = canvas.getByRole('button');
        await userEvent.tab();
        await userEvent.keyboard('{Enter}');
        await expect(args.run).toHaveBeenCalledTimes(1);
        publishBackgroundSync({phase:'syncing', label:'Banque <locale> · Livret', progress:63.25});
        await waitFor(() => expect(button).toBeDisabled());
        await expect(button).toHaveTextContent('Banque <locale> · Livret');
        await expect(button.style.getPropertyValue('--sync-progress')).toBe('63.25%');
        await expect(button).toHaveStyle({pointerEvents:'none'});
        await expect(args.run).toHaveBeenCalledTimes(1);
        publishBackgroundSync({phase:'success', label:null});
        await waitFor(() => expect(button).toHaveTextContent(fr.bank_sync_progress_done));
        await userEvent.click(button);
        await expect(args.run).toHaveBeenCalledTimes(2);
        publishBackgroundSync({phase:'idle', refining:true});
        await waitFor(() => expect(button).toHaveTextContent(fr.bank_sync_refining));
        publishBackgroundSync({available:false});
        await waitFor(() => expect(button).not.toBeVisible());
    },
};
