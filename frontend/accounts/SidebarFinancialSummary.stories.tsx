import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {SidebarFinancialSummary,sidebarSummary} from './SidebarFinancialSummary';

export default {
    title:'Barre latérale/Indicateurs',component:SidebarFinancialSummary,
    args:{app:{showUnreconciledBeforePay:fn(),showPayHistoryModal:fn(),showPayOverrideModal:fn()},navigate:fn(),
        money:n=>n.toFixed(2),date:s=>s,t:k=>(fr as Record<string,string>)[k] ?? k,
        translateIncome:(_k,v)=>v.income+' / '+v.total},
} satisfies Meta<typeof SidebarFinancialSummary>;

export const FinanceAndNavigation:StoryObj<typeof SidebarFinancialSummary> = {
    play:async ({canvas,userEvent,args}) => {
        const stats={rest_to_live:34.58,unreconciled_income:4.11,unreconciled_expenses:20.61,total_unreconciled_expenses:29.36,
            next_pay_date:'2026-12-05',next_pay_amount:2010.03};
        sidebarSummary.current?.update(stats,false);
        await expect(await canvas.findByText('4.11 / 38.69')).toBeVisible();
        await expect(canvas.getByText('2010.03')).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:/20.61/}));
        await expect(args.app.showUnreconciledBeforePay).toHaveBeenCalledOnce();
        const history=canvas.getByTitle(fr.tooltip_estimation_details);
        history.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.app.showPayHistoryModal).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.tooltip_correct_prediction));
        await expect(args.app.showPayOverrideModal).toHaveBeenCalledOnce();
        sidebarSummary.current?.update(stats,true);
        const planned=await canvas.findByRole('button',{name:/29.36/});
        await userEvent.click(planned);
        await expect(args.navigate).toHaveBeenCalledWith('all_operations');
        await waitFor(() => expect(canvas.getByText('2010.03')).not.toBeVisible());
    },
};
