import {useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, waitFor} from 'storybook/test';
import {SettingSwitch} from './SettingSwitch';

function DeferredPreference() {
    const [checked, setChecked] = useState(false);
    const [finish, setFinish] = useState<(() => void) | null>(null);
    return <>
        <label><SettingSwitch name="enable_attachments" checked={checked} onChange={value =>
            new Promise<void>(resolve => setFinish(() => () => {
                setChecked(value);
                setFinish(null);
                resolve();
            }))} />Documents joints</label>
        <button disabled={!finish} onClick={() => finish?.()}>Confirmer</button>
    </>;
}

export default {title: 'Configuration/Options', component: DeferredPreference} satisfies Meta<typeof DeferredPreference>;

export const PendingPreference: StoryObj<typeof DeferredPreference> = {
    play: async ({canvas, userEvent}) => {
        const option = canvas.getByRole('checkbox', {name: 'Documents joints'});
        await userEvent.tab();
        await userEvent.keyboard(' ');
        await expect(option).toBeDisabled();
        await expect(option).not.toBeChecked();
        await userEvent.click(canvas.getByRole('button', {name: 'Confirmer'}));
        await waitFor(() => expect(option).toBeEnabled());
        await expect(option).toBeChecked();
        await userEvent.click(option);
        await userEvent.click(canvas.getByRole('button', {name: 'Confirmer'}));
        await expect(option).not.toBeChecked();
    },
};
