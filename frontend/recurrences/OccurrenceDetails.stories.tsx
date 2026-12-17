import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, screen, waitFor, within} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {OccurrenceDetails} from './OccurrenceDetails';

// Ordinateur : la liste des échéances en colonnes ; un clic ouvre la fiche ancrée (rendue hors du canevas, dans le body)
const card = () => within(screen.getByRole('dialog'));

export default {
    title: 'Écrans/Récurrences/Échéances annuelles', component: OccurrenceDetails,
    args: {
        id: 92, closed: false, modified: new Set(), auto: () => null,
        transactions: [
            {id: 1, recurrence_id: 92, description: 'Rent', date_operation: '2026-01-10', amount: -100.05, reconciliation_date: '2026-01-11', needs_review: true, confidence_score: 76},
            {id: 2, recurrence_id: 92, description: 'Rent', date_operation: '2026-02-10', amount: -103.75},
            {id: 3, recurrence_id: 92, description: 'Rent', date_operation: '2026-03-10', amount: -100.05, is_skipped: true},
        ],
        save: fn(), edit: fn(), toggleClosed: fn(), remove: fn(), segment: fn(), change: fn(),
        propagate: fn(), undo: fn(), restore: fn(), skip: fn(), reconcile: fn(), confirm: fn(), openOperation: fn(),
        t: key => (en as Record<string,string>)[key] ?? key,
    },
} satisfies Meta<typeof OccurrenceDetails>;

export const EditOneOccurrence: StoryObj<typeof OccurrenceDetails> = {
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText(/2026 · 1 of 2 matched · 1 skipped · /)).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', {name: /Pending/}));
        const amount = card().getByLabelText(args.t('rec_col_amount'));
        await userEvent.clear(amount);
        await userEvent.type(amount, '-110');
        await userEvent.click(card().getByRole('button', {name: args.t('btn_save')}));
        await expect(args.change).toHaveBeenCalledWith(2, {date_operation: '2026-02-10', amount: -110});
        await expect(args.save).toHaveBeenCalledOnce();
        await expect(screen.queryByRole('dialog')).toBeNull();
    },
};

export const ApplyToFollowingAndActions: StoryObj<typeof OccurrenceDetails> = {
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(canvas.getByRole('button', {name: /Pending/}));
        const date = card().getByLabelText(args.t('rec_phone_date'));
        await userEvent.clear(date);
        await userEvent.type(date, '2026-02-12');
        await userEvent.click(card().getByRole('switch'));
        await userEvent.keyboard('{Enter}');
        await expect(args.propagate).toHaveBeenCalledWith(2);
        await expect(args.save).not.toHaveBeenCalled();
        // Échéance rapprochée : montant figé, la fiche propose de confirmer le rapprochement
        await userEvent.click(canvas.getByRole('button', {name: /76%/}));
        await expect(card().getByLabelText(args.t('rec_col_amount'))).toBeDisabled();
        await userEvent.click(card().getByRole('button', {name: args.t('rec_phone_confirm')}));
        await expect(args.confirm).toHaveBeenCalledWith(1);
        await expect(screen.queryByRole('dialog')).toBeNull();
        await userEvent.click(canvas.getByRole('button', {name: /Skipped/}));
        await userEvent.click(card().getByRole('button', {name: args.t('rec_popover_action_unskip')}));
        await expect(args.skip).toHaveBeenCalledWith(3);
        // Actions de la série, nommées dans le pied
        await userEvent.click(canvas.getByRole('button', {name: args.t('rec_occ_edit_series')}));
        await expect(args.edit).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button', {name: args.t('rec_phone_close')}));
        await expect(args.toggleClosed).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button', {name: args.t('tooltip_delete')}));
        await expect(args.remove).toHaveBeenCalledOnce();
    },
};

export const EscapeClosesAndReturnsToRow: StoryObj<typeof OccurrenceDetails> = {
    play: async ({canvas, userEvent}) => {
        const row = canvas.getByRole('button', {name: /Pending/});
        await userEvent.click(row);
        await expect(row).toHaveAttribute('aria-expanded', 'true');
        await userEvent.keyboard('{Escape}');
        await expect(screen.queryByRole('dialog')).toBeNull();
        await waitFor(() => expect(row).toHaveFocus());
    },
};

export const PendingChangeSaved: StoryObj<typeof OccurrenceDetails> = {
    args: {modified: new Set([2])},
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText(args.t('rec_occ_pending').replace('{n}', '1'))).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', {name: args.t('btn_save')}));
        await expect(args.save).toHaveBeenCalledOnce();
    },
};

export const UndoLastPropagation: StoryObj<typeof OccurrenceDetails> = {
    args: {last: {txId: 2, oldAmount: -100.05}},
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(canvas.getByRole('button', {name: /Undo the propagation/}));
        await expect(args.undo).toHaveBeenCalledOnce();
    },
};

export const WeeklyGroupedByMonth: StoryObj<typeof OccurrenceDetails> = {
    args: {
        transactions: ['2026-03-02', '2026-03-09', '2026-03-16', '2026-04-06', '2026-04-13'].map((date, index) =>
            ({id: 10 + index, recurrence_id: 92, description: 'Canteen', date_operation: date, amount: -25})),
    },
    play: async ({canvas}) => {
        const months = canvas.getAllByText(/^(March|April|mars|avril)$/i);
        await expect(months).toHaveLength(2);
        await expect(canvas.getByText(/^75[,.]00/)).toBeInTheDocument();
        await expect(canvas.getAllByRole('button', {name: /Pending/})).toHaveLength(5);
    },
};
