import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, within} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {OccurrencesPhone} from './OccurrencesPhone';

export default {
    title: 'Écrans/Récurrences/Échéances sur téléphone', component: OccurrencesPhone,
    args: {
        id: 92, closed: false, modified: new Set(), auto: () => null,
        transactions: [
            {id: 1, recurrence_id: 92, description: 'Rent', date_operation: '2026-01-10', amount: -100.05, reconciliation_date: '2026-01-11', needs_review: true, confidence_score: 76},
            {id: 2, recurrence_id: 92, description: 'Rent', date_operation: '2026-02-10', amount: -103.75},
            {id: 3, recurrence_id: 92, description: 'Rent', date_operation: '2026-03-10', amount: -100.05, is_skipped: true},
        ],
        save: fn(), edit: fn(), toggleClosed: fn(), remove: fn(), segment: fn(), change: fn(),
        propagate: fn(), undo: fn(), restore: fn(), skip: fn(), reconcile: fn(), confirm: fn(), openOperation: fn(), t: key => (en as Record<string,string>)[key] ?? key,
    },
} satisfies Meta<typeof OccurrencesPhone>;

export const EditOneInstalment: StoryObj<typeof OccurrencesPhone> = {
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText(args.t('rec_phone_pointed').replace('{n}', '1').replace('{total}', '3'))).toBeInTheDocument();
        await userEvent.click(canvas.getAllByRole('button', {name: /Pending/})[0]);
        const sheet = within(canvas.getByRole('dialog'));
        const amount = sheet.getByLabelText(args.t('rec_col_amount'));
        await userEvent.clear(amount);
        await userEvent.type(amount, '-110');
        await userEvent.click(sheet.getByRole('button', {name: args.t('btn_save')}));
        await expect(args.change).toHaveBeenCalledWith(2, {date_operation: '2026-02-10', amount: -110});
        await expect(args.save).toHaveBeenCalledOnce();
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};

export const ApplyToFollowingAndOptions: StoryObj<typeof OccurrencesPhone> = {
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(canvas.getAllByRole('button', {name: /Pending/})[0]);
        let sheet = within(canvas.getByRole('dialog'));
        const date = sheet.getByLabelText(args.t('rec_phone_date'));
        await userEvent.clear(date);
        await userEvent.type(date, '2026-02-12');
        await userEvent.click(sheet.getByRole('switch'));
        await userEvent.click(sheet.getByRole('button', {name: args.t('btn_save')}));
        await expect(args.propagate).toHaveBeenCalledWith(2);
        await expect(args.save).not.toHaveBeenCalled();
        const reconciled = canvas.getByRole('button', {name: /76%/});
        await userEvent.click(reconciled);
        sheet = within(canvas.getByRole('dialog'));
        await expect(sheet.getByLabelText(args.t('rec_col_amount'))).toBeDisabled();
        await userEvent.click(sheet.getByRole('button', {name: args.t('rec_phone_confirm')}));
        await expect(args.confirm).toHaveBeenCalledWith(1);
        await expect(canvas.queryByRole('dialog')).toBeNull();
        await userEvent.click(canvas.getByRole('button', {name: /Skipped/}));
        await userEvent.click(within(canvas.getByRole('dialog')).getByRole('button', {name: args.t('rec_popover_action_unskip')}));
        await expect(args.skip).toHaveBeenCalledWith(3);
        await userEvent.click(canvas.getByRole('button', {name: new RegExp(args.t('tooltip_delete'))}));
        await expect(args.remove).toHaveBeenCalledOnce();
    },
};
