import { historyFilterChoices } from './historyFilterChoices';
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
    actions: { navigatePeriod: fn(), skipPeriod: fn(), back: fn(), pending: fn(), period: fn(), importFile: fn(),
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

export const HistoryFilterOptions: Story = {
    args:{ filterChoices:historyFilterChoices([
        {id:1, name:'Courant'}, {id:2, name:'Projet', type:'Livret A'}, {id:3, name:'Maison', type:'Prêt'},
    ], [{date_operation:'2026-12-10'}, {date_operation:'2025-04-01'}, {date_operation:'2026-12-08'}], 'fr') },
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByRole('group', {name:'2026'})).toBeInTheDocument();
        const month = canvas.getByRole('option', {name:'décembre'}).closest('select')!;
        await userEvent.selectOptions(month, '2026-12');
        await expect(args.actions.changePeriod).toHaveBeenCalledOnce();
        const account = canvas.getByRole('option', {name:'🏦 Projet'}).closest('select')!;
        await userEvent.selectOptions(account, '3');
        await expect(account).toHaveDisplayValue('📑 Maison');
        await expect(args.actions.filter).toHaveBeenCalledOnce();
    },
};

export const MobileToolbar: Story = {
    args: {filterCount: 2},
    play: async ({canvas, canvasElement, userEvent}) => {
        const filters = canvasElement.querySelector<HTMLButtonElement>('.mobile-filters-toggle')!;
        const menu = canvasElement.querySelector<HTMLButtonElement>('.mobile-actions-toggle')!;
        await userEvent.click(menu);
        await expect(menu).toHaveAttribute('aria-expanded','true');
        await userEvent.click(filters);
        await expect(menu).toHaveAttribute('aria-expanded','false');
        await expect(filters).toHaveAttribute('aria-expanded','true');
        await expect(filters).toHaveTextContent('2');
        await userEvent.click(filters);
        await expect(filters).toHaveAttribute('aria-expanded','false');
        await expect(canvas.getByPlaceholderText(fr.ph_search)).toBeInTheDocument();
    },
};
