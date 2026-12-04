import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {LockTimeout} from './LockTimeout';

export default {
    title: 'Configuration/Verrouillage automatique',
    component: LockTimeout,
    args: {initialValue: '15', persist: fn(), t: key => (fr as Record<string, string>)[key] ?? key},
} satisfies Meta<typeof LockTimeout>;

export const StoredTimeout: StoryObj<typeof LockTimeout> = {
    play: async ({canvas, args, userEvent}) => {
        const timeout = canvas.getByRole('combobox');
        await expect(timeout).toHaveValue('15');
        await userEvent.selectOptions(timeout, 'off');
        await expect(args.persist).toHaveBeenCalledWith('off');
        await expect(timeout).toHaveValue('off');
    },
};
