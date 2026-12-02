import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {SidebarBudgets, budgetRows, type SidebarBudgetStats} from './SidebarBudgets';

const actions = {budget:fn(), section:fn(), t:(_key:string, fallback:string) => fallback, money:(n:number) => n.toFixed(2)};
const stats:SidebarBudgetStats = {
    budget_pinned:[{id:4,name:'Alimentation',spent_to_date:31.07,budget_amount:50,planned:5}],
    budget_summary:{monthly:{accounts:{"L'équipe":{target:100,expenses:95,reconciled_expenses:90,account_names:["L'équipe & Cie"]}}}},
    savings_details:[{id:6,name:'Vacances',goal:300,balance:150},{id:7,name:'Clôturé',is_closed:true}],
};
export default {
    title:'Navigation/Enveloppes latérales', component:SidebarBudgets,
    args:{stats,actions,rows:budgetRows(stats,{'env:4':'Courses'},actions)},
} satisfies Meta<typeof SidebarBudgets>;

export const AccountsAndSavings:StoryObj<typeof SidebarBudgets> = {
    play:async ({canvas,userEvent,args}) => {
        await expect(canvas.getAllByRole('button')).toHaveLength(3);
        await userEvent.click(canvas.getByRole('button',{name:/Courses/}));
        await expect(args.actions.budget).toHaveBeenCalledWith(4);
        await userEvent.click(canvas.getByRole('button',{name:/équipe/}));
        await expect(args.actions.section).toHaveBeenCalledWith('monthly',"L'équipe");
        await userEvent.click(canvas.getByRole('button',{name:/Vacances/}));
        await expect(args.actions.budget).toHaveBeenCalledWith(6);
    },
};
