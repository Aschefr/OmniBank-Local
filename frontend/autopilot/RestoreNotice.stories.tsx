import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import {RestoreNotice} from './RestoreNotice';

export default {title:'Auto-Pilote/Retour de restauration',component:RestoreNotice} satisfies Meta<typeof RestoreNotice>;

export const ReloadNotice:StoryObj<typeof RestoreNotice> = {
    render:() => {
        const [mounted,setMounted]=useState(false);
        return <><button onClick={() => setMounted(!mounted)}>Toggle shell</button>{mounted && <RestoreNotice/>}</>;
    },
    play:async ({canvas,userEvent}) => {
        const previous=window.showToast,notify=fn();
        window.showToast=notify;
        const key='omnibank_restore_notice',stored=sessionStorage.getItem(key);
        try {
            sessionStorage.setItem(key,'Restauration terminée');
            const toggle=canvas.getByRole('button');
            await userEvent.click(toggle);
            await userEvent.click(toggle);
            await expect(sessionStorage.getItem(key)).toBe('Restauration terminée');
            await userEvent.click(toggle);
            await waitFor(() => expect(notify).toHaveBeenCalledOnce(),{timeout:3500});
            await expect(notify).toHaveBeenCalledWith('Restauration terminée','success');
            await expect(sessionStorage.getItem(key)).toBeNull();
        } finally {
            window.showToast=previous;
            if (stored===null) sessionStorage.removeItem(key); else sessionStorage.setItem(key,stored);
        }
    },
};
