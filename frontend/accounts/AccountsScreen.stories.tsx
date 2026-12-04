import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { AccountsScreen, type AccountItem } from './AccountsScreen';

export const AccountActions: Story = {
    args: {showLinkButton:true},
    play: async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('button',{name:fr.bank_link_add_btn}));
        await expect(args.link).toHaveBeenCalledOnce();
        const row = within(canvas.getByText('Voyage').closest('tr')!);
        for (const [label,action] of [[fr.acc_btn_import_tooltip,args.importFile],[fr.acc_view_history,args.transactions],[fr.tooltip_edit,args.edit]] as const) {
            await userEvent.click(row.getByRole('button',{name:label}));
            await expect(action).toHaveBeenCalledWith(2);
        }
        const trigger = row.getByRole('button',{name:fr.acc_more_actions});
        const page = within(document.body);
        await userEvent.click(trigger);
        await userEvent.click(page.getByTitle('#36b37e'));
        await expect(args.accountActions.color).toHaveBeenCalledWith(2,'#36b37e');
        for (const [label,action] of [[fr.acc_menu_close,args.accountActions.toggle],[fr.acc_menu_delete,args.accountActions.remove]] as const) {
            await userEvent.click(trigger);
            await userEvent.click(page.getByRole('menuitem',{name:label}));
            await expect(action).toHaveBeenCalledWith(2);
        }
        const closed = within(canvas.getByText('Archivé').closest('tr')!);
        await userEvent.click(closed.getByRole('button',{name:fr.acc_more_actions}));
        await userEvent.click(page.getByRole('menuitem',{name:fr.acc_menu_reopen}));
        await expect(args.accountActions.toggle).toHaveBeenCalledWith(3);
    },
};

export const MobileSheet: Story = {
    args: {accounts: [{id:2,name:'Voyage',type:'Livret',source:'online',sourceText:'Banque',group:'savings',interest_rate:2.5,estimatedInterest:2.5,balance:100,initial_balance:100,is_closed:false}]},
    beforeEach: () => {
        const original = window.matchMedia;
        window.matchMedia = query => query === '(max-width: 768px)'
            ? new Proxy(original.call(window,query),{get(target,key){return key==='matches' ? true : Reflect.get(target,key,target);}})
            : original.call(window,query);
        return () => { window.matchMedia = original; };
    },
    play: async ({canvas,userEvent,args}) => {
        const trigger = within(canvas.getByText('Voyage').closest('tr')!).getByRole('button',{name:fr.acc_more_actions});
        const page = within(document.body);
        for (const [label,action] of [[fr.acc_view_history,args.transactions],[fr.tooltip_edit,args.edit]] as const) {
            await userEvent.click(trigger);
            await userEvent.click(page.getByRole('menuitem',{name:label}));
            await expect(action).toHaveBeenCalledWith(2);
        }
        await userEvent.click(trigger);
        await userEvent.click(page.getByRole('menuitem',{name:fr.bank_sync_run_background_btn}));
        await expect(args.sync).toHaveBeenCalledOnce();
        await userEvent.click(trigger);
        await userEvent.click(page.getByRole('menuitem',{name:fr.btn_import_statement}));
        await expect(args.importFile).toHaveBeenCalledWith(2);
        await userEvent.click(trigger);
        await userEvent.click(page.getByRole('menuitem',{name:fr.acc_btn_record_interest}));
        await expect(args.accountActions.interest).toHaveBeenCalledWith(args.accounts[0]);
        await userEvent.click(trigger);
        await userEvent.click(page.getByRole('menu').parentElement!);
        await expect(page.queryByRole('menu')).toBeNull();
        await expect(trigger).toHaveFocus();
    },
};

const checking: AccountItem = {
    id: 1, name: 'Courant', type: 'Compte courant', group: 'checking', initial_balance: 30.12,
    balance: 45.67, currency: 'EUR', estimatedInterest: 0, is_closed: false, source: 'manual', sourceText: 'Saisie manuelle',
};
const meta = {
    title: 'Écrans/Comptes', component: AccountsScreen,
    args: {
        accounts: [checking, { ...checking, id: 2, name: 'Voyage', balance: 100.05, currency: 'USD' },
            { ...checking, id: 3, name: 'Archivé', balance: 999, is_closed: true },
            { ...checking, id: 4, name: 'Prêt', group: 'loans', type: 'Emprunt', balance: -1000, monthly_payment: 50, interest_rate: 3 }],
        mainId: 1, base: 'EUR', hasConnections: false,
        t: (key: string) => (fr as Record<string, string>)[key] ?? key,
        money: (value: number, currency: string) => value.toFixed(2) + ' ' + currency,
        rate: (value: number) => value + ' %',
        add: fn(), sync: fn(), importFile: fn(), link: fn(), transactions: fn(), edit: fn(), accountActions:{main:fn(),interest:fn(),color:fn(),toggle:fn(),remove:fn()},
    },
} satisfies Meta<typeof AccountsScreen>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Balances: Story = {
    play: async ({ canvas }) => {
        const totals = canvas.getAllByText(fr.acc_total_available)[0].parentElement!;
        await expect(totals).toHaveTextContent('45.67 EUR·100.05 USD');
        const loan = within(canvas.getByText('Prêt').closest('tr')!);
        await expect(loan.getByText(/47.50 EUR/)).toBeInTheDocument();
        await expect(loan.getByText(/2.50 EUR/)).toBeInTheDocument();
    },
};

export const Empty: Story = {
    args: { accounts: [] },
    play: async ({ canvas, userEvent, args }) => {
        const row = canvas.getByText(fr.no_accounts).closest('tr')!;
        await userEvent.click(within(row).getByRole('button'));
        await expect(args.add).toHaveBeenCalledOnce();
    },
};

export const MenuDismissal: Story = {
    play: async ({canvas,userEvent,args}) => {
        const btn = within(canvas.getByText('Voyage').closest('tr')!).getByRole('button',{name:fr.acc_more_actions});
        const page = within(document.body);
        await userEvent.click(btn);
        await expect(btn).toHaveAttribute('aria-expanded','true');
        await userEvent.keyboard('{Escape}');
        await expect(btn).toHaveFocus();
        await userEvent.click(btn);
        await userEvent.click(canvas.getByRole('heading',{name:/Comptes/}));
        await expect(page.queryByRole('menu')).toBeNull();
        await userEvent.click(btn);
        page.getByRole('menu').dispatchEvent(new Event('scroll'));
        await expect(page.getByRole('menu')).toBeVisible();
        document.dispatchEvent(new Event('scroll'));
        await waitFor(() => expect(page.queryByRole('menu')).toBeNull());
        await userEvent.click(btn);
        window.dispatchEvent(new Event('resize'));
        await waitFor(() => expect(page.queryByRole('menu')).toBeNull());
        await userEvent.click(btn);
        await userEvent.click(page.getByRole('menuitem',{name:fr.acc_set_main}));
        await expect(args.accountActions.main).toHaveBeenCalledWith(2);
    },
};
