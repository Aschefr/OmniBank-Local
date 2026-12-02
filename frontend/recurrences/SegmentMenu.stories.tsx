import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {SegmentMenu} from './SegmentMenu';

const tx = {id: 8, recurrence_id: 4, amount: -12.75, date_operation: '2026-02-01', description: 'Music & books'};
export default {
    title: 'Écrans/Récurrences/Options de l’échéance', component: SegmentMenu,
    args: {tx, closed:false, confirm:fn(), skip:fn(), reconcile:fn(), restore:fn(), edit:fn(), toggleClosed:fn(),
        money: value => value.toFixed(2), t: key => (en as Record<string,string>)[key] ?? key},
} satisfies Meta<typeof SegmentMenu>;

export const Review: StoryObj<typeof SegmentMenu> = {
    args: {tx:{...tx, reconciliation_date:'2026-02-02', needs_review:true, confidence_score:72}},
    play: async ({canvas, args, userEvent}) => {
        await expect(canvas.getByText(/72%/)).toBeVisible();
        await expect(canvas.queryByRole('button',{name:/skip/i})).toBeNull();
        await userEvent.click(canvas.getByRole('button',{name:/confirm/i}));
        await expect(args.confirm).toHaveBeenCalledOnce();
    },
};

export const SkippedClosedSeries: StoryObj<typeof SegmentMenu> = {
    args: {tx:{...tx, is_skipped:'true', comment:'Auto-skipped'}, closed:true},
    play: async ({canvas, args, userEvent}) => {
        await expect(canvas.queryByRole('button',{name:/reconcile/i})).toBeNull();
        await userEvent.click(canvas.getByRole('button',{name:/restore/i}));
        await expect(args.skip).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:/reopen/i}));
        await expect(args.toggleClosed).toHaveBeenCalledOnce();
    },
};
