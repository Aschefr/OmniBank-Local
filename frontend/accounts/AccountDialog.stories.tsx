import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { AccountDialog } from './AccountDialog';

const meta = {
    title: 'Comptes/Formulaire', component: AccountDialog,
    args: { mode: 'edit', account: { name: '', type: 'Compte courant', currency: 'EUR', color: '#3366ff', initial_balance: '' },
        t: (key: string) => (fr as Record<string, string>)[key] ?? key,
        money: (value: number, currency: string) => value.toFixed(2) + ' ' + currency,
        realign: fn(), close: fn(), save: fn(async () => {}) },
} satisfies Meta<typeof AccountDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const LoanFields: Story = {
    play: async ({ userEvent, args }) => {
        const dialog = within(await screen.findByRole('dialog'));
        await userEvent.selectOptions(dialog.getByLabelText(fr.acc_th_type), 'Prêt / Emprunt');
        await expect(dialog.getByLabelText(fr.acc_monthly_payment)).toBeVisible();
        await userEvent.selectOptions(dialog.getByLabelText(fr.acc_th_type), 'Livret');
        await expect(dialog.getByLabelText(fr.acc_monthly_payment)).not.toBeVisible();
        await expect(dialog.getByLabelText(fr.acc_interest_rate)).toBeVisible();
        await userEvent.click(dialog.getByRole('button', { name: fr.btn_add_account }));
        await expect(args.save).toHaveBeenCalledOnce();
    },
};

export const Interest: Story = {
    args: { mode: 'interest', suggestedAmount: 21.34, account: { ...meta.args.account, id: 2, name: 'Livret' } },
    play: async () => {
        const dialog = within(await screen.findByRole('dialog'));
        await expect(dialog.getByLabelText(fr.acc_interest_modal_amount)).toHaveValue(21.34);
        await expect(dialog.getByLabelText(fr.acc_interest_modal_date)).toHaveValue(new Date().getFullYear() + '-12-31');
    },
};
