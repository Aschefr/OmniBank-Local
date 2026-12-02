import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {BudgetNotice} from './BudgetStatus';

export default {title:'Budgets/Avis de mise à jour',component:BudgetNotice} satisfies Meta<typeof BudgetNotice>;
export const Individual:StoryObj<typeof BudgetNotice> = {
    args:{isOrg:false,dismiss:fn()},
    play:async({canvas,userEvent,args})=>{
        await expect(canvas.getAllByRole('listitem')).toHaveLength(4);
        await userEvent.click(canvas.getByRole('button'));
        await expect(args.dismiss).toHaveBeenCalledOnce();
    },
};
export const Organization:StoryObj<typeof BudgetNotice> = {
    args:{isOrg:true,dismiss:fn()},
    play:async({canvas})=>{await expect(canvas.getAllByRole('listitem')).toHaveLength(2);},
};
