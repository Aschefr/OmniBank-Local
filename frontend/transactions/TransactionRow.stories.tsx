import {reconciliationStates} from './reconciliation';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { TransactionRow, type RowServices } from './TransactionRow';

const services: RowServices = {
    view:'all_operations', t:key => (fr as Record<string,string>)[key] ?? key,
    date:value => value ?? '', money:(value,currency = 'EUR') => value.toFixed(2)+' '+currency, typeLabel:() => fr.type_expense_fixed,
    overdue:() => false, account:() => undefined, budget:() => 'Énergie', reconciliationState:() => 'match_confirmed',
    budgetOpen:fn(), attachmentsOpen:fn(), review:fn(), reconcile:fn(), fast:fn(), edit:fn(), duplicate:fn(), remove:fn(), skip:fn(),
};
const meta = { title:'Opérations/Ligne du journal', component:TransactionRow,
    decorators:[Story => <table className="data-table"><tbody><Story/></tbody></table>],
    args:{s:services,tx:{id:47,description:'Abonnement <test>',category:'Services',type:'expense_fixed',amount:24.35,date_operation:'2026-11-30',
        from_account_id:1, recurrence_id:2, attachments:'facture.pdf', cross_profile_label:'Association', cross_profile_status:'pending',
        original_amount:31.02, original_currency:'USD', is_monthly:true, slip_number:'R-22'}},
} satisfies Meta<typeof TransactionRow>;
export default meta;
type Story = StoryObj<typeof meta>;
export const BankMatch: Story = {
    play: async ({canvas,args,userEvent}) => {
        await expect(canvas.getByText('Abonnement <test>')).toBeVisible();
        await expect(canvas.getByText('31.02 USD')).toBeVisible();
        await expect(canvas.getByText('R-22')).toBeVisible();
        await userEvent.click(canvas.getByTitle(fr.bank_badge_found_online_tooltip));
        await expect(args.s.fast).toHaveBeenCalledWith(47);
        await userEvent.click(canvas.getByTitle(fr.label_more_actions));
        await userEvent.click(await within(document.body).findByRole('menuitem', {name:fr.tooltip_duplicate}));
        await expect(args.s.duplicate).toHaveBeenCalledWith(47);
        await waitFor(() => expect(document.querySelector('.row-actions-menu')).toBeNull());
        await userEvent.click(canvas.getByTitle('facture.pdf'));
        await expect(args.s.attachmentsOpen).toHaveBeenCalledWith('facture.pdf');
    },
};
export const Review: Story = {
    args:{s:{...services,view:'timeline',reconciliationState:() => 'reconciled_needs_review'},
        tx:{...meta.args.tx, reconciliation_date:'2026-11-30',needs_review:true,confidence_score:82}},
    play: async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name:/À confirmer \(82%\)/}));
        await expect(args.s.review).toHaveBeenCalled();
        await userEvent.click(canvas.getByTitle(fr.tooltip_cancel_reconciliation));
        await expect(args.s.reconcile).toHaveBeenCalledWith(47);
    },
};

export const Discrepancy: Story = {
    args:{s:{...services,reconciliationState:()=> 'reconciled_discrepancy'},
        tx:{...meta.args.tx,reconciliation_date:'2026-12-01'}},
    play:async ({canvas,args,userEvent})=>{
        await expect(canvas.getByTitle(fr.bank_badge_discrepancy_tooltip)).toBeVisible();
        const date=canvas.getByRole('button',{name:'2026-12-01'});
        date.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.s.reconcile).toHaveBeenCalledWith(47);
        await expect(args.s.fast).not.toHaveBeenCalled();
    },
};

export const SkippedBeforeReview: Story = {
    args:{s:{...services,reconciliationState:tx=>reconciliationStates.state(tx)},
        tx:{...meta.args.tx,is_skipped:true,needs_review:true,reconciliation_date:'2026-12-01'}},
    play:async ({canvas})=>{
        await expect(canvas.getByText(fr.rec_status_skipped,{selector:'.recon-skipped'})).toBeVisible();
        await expect(canvas.queryByTitle(fr.tooltip_cancel_reconciliation)).toBeNull();
    },
};

export const InlineActions: Story = {
    play: async ({canvas, args, userEvent}) => {
        const budget = canvas.getByRole('button', {name:/Énergie/});
        budget.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.s.budgetOpen).toHaveBeenCalledWith('Énergie');
        const file = canvas.getByTitle('facture.pdf');
        file.focus();
        await userEvent.keyboard(' ');
        await expect(args.s.attachmentsOpen).toHaveBeenCalledWith('facture.pdf');
        await expect(args.s.edit).not.toHaveBeenCalled();
    },
};

export const MobileRowActions: Story = {
    play:async ({canvas,args,userEvent}) => {
        const oldMedia=window.matchMedia;
        window.matchMedia=query => query==='(max-width: 1024px)' ? {...oldMedia.call(window,query),matches:true} as MediaQueryList : oldMedia.call(window,query);
        try {
            await userEvent.click(canvas.getByText('Abonnement <test>'));
            await expect(args.s.edit).toHaveBeenCalledWith(47);
            await userEvent.click(canvas.getByTitle(fr.label_more_actions));
            await userEvent.click(await within(document.body).findByRole('menuitem', {name:fr.tooltip_skip}));
            await expect(args.s.skip).toHaveBeenCalledWith(47);
            await userEvent.click(canvas.getByTitle(fr.label_more_actions));
            await userEvent.click(await within(document.body).findByRole('menuitem', {name:fr.btn_delete}));
            await expect(args.s.remove).toHaveBeenCalledWith(47);
            await expect(args.s.edit).toHaveBeenCalledTimes(1);
            const edit=canvas.getByTitle(fr.tooltip_edit);
            edit.focus();
            await userEvent.keyboard('{Enter}');
            await expect(args.s.edit).toHaveBeenCalledTimes(2);
        } finally {window.matchMedia=oldMedia;}
    },
};

export const UpcomingBankMatch:Story = {
    args:{s:{...services,reconciliationState:()=> 'match_coming'}},
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByTitle(fr.bank_sync_coming_tooltip));
        await expect(args.s.fast).toHaveBeenCalledWith(47);
    },
};

export const RowMenuKeyboard: Story = {
    play:async ({canvas,args,userEvent}) => {
        const more=canvas.getByTitle(fr.label_more_actions);
        await userEvent.click(more);
        const page=within(document.body);
        await waitFor(() => expect(page.getByRole('menuitem',{name:fr.tooltip_skip})).toHaveFocus());
        await userEvent.keyboard('{ArrowDown}');
        await expect(page.getByRole('menuitem',{name:fr.tooltip_duplicate})).toHaveFocus();
        await userEvent.keyboard('{ArrowUp}{ArrowUp}');
        await expect(page.getByRole('menuitem',{name:fr.btn_delete})).toHaveFocus();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(page.queryByRole('menu')).toBeNull());
        await expect(more).toHaveFocus();
        await expect(more).toHaveAttribute('aria-expanded','false');
        await userEvent.click(more);
        await userEvent.click(document.body);
        await waitFor(() => expect(page.queryByRole('menu')).toBeNull());
        await expect(args.s.remove).not.toHaveBeenCalled();
    },
};

// Trait doré (thème Sesterix) : seulement ce qui attend d'être rapproché maintenant. Une ligne rapprochée,
// datée dans le futur ou annoncée « à venir » par la banque ne le porte pas.
export const DueRowsMarked: Story = {
    play: async ({canvasElement}) => {
        const {createRoot} = await import('react-dom/client');
        const {flushSync} = await import('react-dom');
        const cases: [string, Partial<typeof meta.args.tx> & {reconciliation_date?: string}, string, boolean][] = [
            ['passée, à rapprocher', {date_operation:'2026-01-05'}, 'unmatched', true],
            ['passée, rapprochée', {date_operation:'2026-01-05', reconciliation_date:'2026-01-06'}, 'reconciled', false],
            ['passée, annoncée à venir', {date_operation:'2026-01-05'}, 'match_coming', false],
            ['future', {date_operation:'2099-01-05'}, 'unmatched', false],
        ];
        for (const [label, change, state, marked] of cases) {
            const host = document.createElement('tbody');
            canvasElement.append(Object.assign(document.createElement('table'), {className:'data-table'}));
            canvasElement.lastElementChild!.append(host);
            flushSync(() => createRoot(host).render(<TransactionRow s={{...services, reconciliationState:() => state}} tx={{...meta.args.tx, ...change}}/>));
            await expect(host.querySelector('tr')!.classList.contains('to-reconcile-row'), label).toBe(marked);
        }
    },
};
