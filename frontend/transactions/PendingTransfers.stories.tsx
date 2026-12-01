import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { PendingTransfers } from './PendingTransfers';

const meta = { title:'Opérations/Virements en attente', component:PendingTransfers, args:{
    t:key => (fr as Record<string,string>)[key], money:(n, currency='EUR') => n.toFixed(2) + ' ' + currency,
    items:[{ cross_profile_link_id:'id-1', description:'Voyage <été>', date_operation:'2026-12-01', amount:19.75, original_amount:20, original_currency:'USD' }],
    validate:fn(async () => {}), close:fn(),
} } satisfies Meta<typeof PendingTransfers>;
export default meta;
export const Review: StoryObj<typeof meta> = {
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText('+19.75 EUR')).toBeVisible();
        await expect(canvas.getByText('🌐 20.00 USD')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:fr.cross_profile_accept}));
        await expect(args.validate).toHaveBeenCalledWith('id-1','accept');
        await userEvent.click(canvas.getByRole('button', {name:fr.cross_profile_reject}));
        await expect(args.validate).toHaveBeenCalledWith('id-1','reject');
    },
};
export const Cleared: StoryObj<typeof meta> = {
    args:{items:[]},
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText(fr.cross_profile_pending_empty)).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:fr.btn_close}));
        await expect(args.close).toHaveBeenCalledOnce();
    },
};
