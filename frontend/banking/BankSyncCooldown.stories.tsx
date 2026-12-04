import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {BankSyncCooldown} from './BankSecurityDialogs';

export default {
    title:'Banque/Délai de synchronisation',
    component:BankSyncCooldown,
    args:{operationCount:4, elapsedSeconds:120, remainingMinutes:3, t:key => en[key as keyof typeof en] ?? key, reopen:fn(), force:fn(), close:fn()},
} satisfies Meta<typeof BankSyncCooldown>;

type Story = StoryObj<typeof BankSyncCooldown>;

export const CachedStatement: Story = {
    play:async ({canvas, args, userEvent}) => {
        await expect(canvas.getByRole('dialog', {name:en.bank_sync_cooldown_title})).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:en.bank_sync_reopen_cached_btn + ' (4)'}));
        await expect(args.reopen).toHaveBeenCalledOnce();
        await expect(args.force).not.toHaveBeenCalled();
    },
};

export const NoCachedStatement: Story = {
    args:{operationCount:null},
    play:async ({canvas, args, userEvent}) => {
        await expect(canvas.queryByText(en.bank_sync_reopen_cached_btn, {exact:false})).toBeNull();
        await userEvent.click(canvas.getByRole('button', {name:en.bank_sync_force_sync_btn}));
        await expect(args.force).toHaveBeenCalledOnce();
    },
};
