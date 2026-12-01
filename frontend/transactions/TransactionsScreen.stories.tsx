import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { transactionTotals } from './TransactionTotals';
import fr from '../../static/i18n/fr.json';
import { TransactionsScreen } from './TransactionsScreen';
import { transactionColumnSettings } from './TransactionColumns';

export default { title: 'Écrans/Opérations', component: TransactionsScreen, args: {
    formatDate: value => value, money: value => value.toFixed(2), totals: transactionTotals([
        { type: 'transfer', amount: 15.66, from_account_id: 2, to_account_id: 1 },
        { type: 'expense_var', amount: 9.99, from_account_id: 1 },
    ], 1), view: 'history', periodOpen: false, drilldown: true, t: key => (fr as Record<string,string>)[key] ?? key,
    config: {}, settings: transactionColumnSettings({}, null), toggle: fn(),
    actions: { navigatePeriod: fn(), skipPeriod: fn(), back: fn(), pending: fn(), period: fn(), mobileActions: fn(), mobileFilters: fn(), importFile: fn(),
        sync: fn(), automations: fn(), add: fn(), filter: fn(), changePeriod: fn(), navigateMonth: fn(), resetCategories: fn() },
} } satisfies Meta<typeof TransactionsScreen>;
type Story = StoryObj<typeof TransactionsScreen>;
export const AllOperations: Story = {
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByText('5.67')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_columns }));
        const dialog = canvas.getByRole('dialog');
        await expect(within(dialog).getByRole('checkbox', { name: fr.col_date_entry })).not.toBeChecked();
        await userEvent.click(within(dialog).getAllByRole('button', { name: fr.btn_close }).at(-1)!);
        await expect(canvas.queryByRole('dialog')).toBeNull();
        await userEvent.type(canvas.getByPlaceholderText(fr.ph_search), 'Train');
        await expect(args.actions.filter).toHaveBeenCalled();
        await userEvent.click(canvas.getByTitle(fr.btn_back));
        await expect(args.actions.back).toHaveBeenCalledOnce();
    },
};
export const Journal: Story = {
    args: { view: 'timeline' },
    play: async ({ canvas, args, userEvent }) => {
        const option = canvas.getByRole('option', { name: fr.filter_period_plus_15 });
        await userEvent.selectOptions(option.closest('select')!, 'plus_15');
        await expect(args.actions.changePeriod).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.filter_reset_categories));
        await expect(args.actions.resetCategories).toHaveBeenCalledOnce();
    },
};
