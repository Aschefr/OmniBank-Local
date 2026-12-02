import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {OccurrenceDetails} from './OccurrenceDetails';

export default {
    title: 'Écrans/Récurrences/Échéances annuelles', component: OccurrenceDetails,
    args: {
        id: 92, closed: false, modified: new Set([2]), auto: () => null,
        transactions: [
            {id: 1, recurrence_id: 92, description: 'Rent', date_operation: '2026-01-10', amount: -100.05, reconciliation_date: '2026-01-11', needs_review: true, confidence_score: 76},
            {id: 2, recurrence_id: 92, description: 'Rent', date_operation: '2026-02-10', amount: -103.75},
            {id: 3, recurrence_id: 92, description: 'Rent', date_operation: '2026-03-10', amount: -100.05, is_skipped: true},
        ],
        save: fn(), edit: fn(), toggleClosed: fn(), remove: fn(), segment: fn(), change: fn(),
        propagate: fn(), undo: fn(), restore: fn(), t: key => (en as Record<string,string>)[key] ?? key,
    },
} satisfies Meta<typeof OccurrenceDetails>;

export const EditAnnualOccurrences: StoryObj<typeof OccurrenceDetails> = {
    play: async ({canvas, userEvent, args}) => {
        const amounts = canvas.getAllByRole('spinbutton');
        await expect(amounts[0]).toBeDisabled();
        await expect(amounts[2]).toBeDisabled();
        await userEvent.clear(amounts[1]);
        await userEvent.type(amounts[1], '-109.35');
        await userEvent.tab();
        await expect(args.change).toHaveBeenCalledWith(2, {amount: -109.35});
        const review = canvas.getByRole('button', {name: /76%/});
        review.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.segment).toHaveBeenCalledWith(1, review);
        await userEvent.click(canvas.getByRole('button', {name: args.t('btn_propagate_down')}));
        await expect(args.propagate).toHaveBeenCalledWith(2);
        await userEvent.click(canvas.getByRole('button', {name: args.t('btn_save_changes')}));
        await expect(args.save).toHaveBeenCalledOnce();
    },
};
