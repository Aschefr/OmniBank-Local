import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { AccountDialog } from './AccountDialog';

const meta = {
    title: 'Comptes/Formulaire', component: AccountDialog,
    args: { mode: 'edit', account: { name: '', type: 'Compte courant', currency: 'EUR', color: '#3366ff', initial_balance: '' },
        t: (key: string) => (fr as Record<string, string>)[key] ?? key,
        money: (value: number, currency: string) => value.toFixed(2) + ' ' + currency,
        realign: fn((_target:string) => 83.34), close: fn(), save: fn(async (_form:FormData) => {}) },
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
    play: async ({userEvent}) => {
        const dialog = within(await screen.findByRole('dialog'));
        await expect(dialog.getByLabelText(fr.acc_interest_modal_amount)).toHaveValue(21.34);
        await expect(dialog.getByLabelText(fr.acc_interest_modal_date)).toHaveValue(new Date().getFullYear() + '-12-31');
        await userEvent.click(dialog.getByRole('button',{name:fr.acc_interest_modal_submit}));
        await expect(meta.args.save.mock.lastCall?.[0].get('accInterestAmount')).toBe('21.34');
    },
};

export const EditBalance:Story = {
    args:{account:{...meta.args.account,id:1,name:'Courant',initial_balance:25,current_balance:41.66}},
    play:async ({userEvent,args}) => {
        const dialog = within(await screen.findByRole('dialog'));
        await userEvent.selectOptions(dialog.getByLabelText(fr.acc_th_type),'__other__');
        await userEvent.type(dialog.getByPlaceholderText(fr.acc_ph_type),'Club');
        await userEvent.click(dialog.getByTitle('#36b37e'));
        await expect(dialog.getByTitle('#36b37e')).toHaveAttribute('aria-pressed','true');
        await userEvent.type(dialog.getByLabelText(fr.acc_realign_ph),'100');
        await userEvent.click(dialog.getByRole('button',{name:fr.acc_realign_btn}));
        await expect(args.realign).toHaveBeenCalledWith('100');
        await expect(dialog.getByLabelText(fr.acc_th_initial_balance)).toHaveValue(83.34);
        await userEvent.click(dialog.getByRole('button',{name:fr.btn_save_changes}));
        const form = meta.args.save.mock.lastCall?.[0];
        await expect(form?.get('accEditTypeCustom')).toBe('Club');
        await expect(form?.get('accEditBalance')).toBe('83.34');
        await expect(form?.get('accEditColor')).toBe('#36b37e');
    },
};

export const DismissEditor:Story = {
    play:async ({userEvent,args}) => {
        const dialog = within(await screen.findByRole('dialog'));
        await userEvent.keyboard('{Escape}');
        await expect(args.close).toHaveBeenCalledTimes(1);
        await userEvent.click(dialog.getByRole('button',{name:fr.btn_cancel}));
        await expect(args.close).toHaveBeenCalledTimes(2);
    },
};
