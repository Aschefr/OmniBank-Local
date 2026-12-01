import {savingsAfterOverflow} from '../budgets/envelopeTotals';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { SidebarAccounts } from './SidebarAccounts';

const meta = { title: 'Comptes/Barre latérale', component: SidebarAccounts, args: {
    initialMode:'liquid', persist:fn(), t:key => (fr as Record<string,string>)[key] ?? key,
    money:(amount, currency = 'EUR') => amount.toFixed(2) + ' ' + currency,
    accounts:[{name:'Courant',balance:34.56}, {name:'Prêt',balance:-200.15,is_loan:true,interest_rate:1.7},
        {name:'Clôturé',balance:500,is_closed:true}], stats:{liquid_net_worth:0},
} } satisfies Meta<typeof SidebarAccounts>;
export default meta;
export const Balances: StoryObj<typeof meta> = {
    play: async ({args,canvas,userEvent}) => {
        await expect(canvas.getByText('34.56 EUR')).toBeVisible();
        await expect(canvas.getByText('0.00 EUR')).toBeVisible();
        await expect(canvas.queryByText('Clôturé')).toBeNull();
        await userEvent.click(canvas.getByTitle(fr.sidebar_next_panel));
        await expect(args.persist).toHaveBeenCalledWith('loans');
        await expect(canvas.getByText('(1.7%)')).toBeVisible();
        await expect(canvas.getAllByText('200.15 EUR')).toHaveLength(2);
        await userEvent.click(canvas.getByTitle(fr.sidebar_previous_panel));
        await expect(canvas.getByText('34.56 EUR')).toBeVisible();
    },
};

export const SavingsOverflow: StoryObj<typeof meta> = {
    play: async () => {
        const overflow = {total_savings:500, overflow_amount:120};
        await expect(savingsAfterOverflow(200, overflow)).toEqual({withdrawn:48,effective:152});
        await expect(savingsAfterOverflow(200, {total_savings:0,overflow_amount:120})).toEqual({withdrawn:0,effective:200});
        await expect(savingsAfterOverflow(200, {total_savings:500,overflow_amount:600})).toEqual({withdrawn:200,effective:0});
    },
};
