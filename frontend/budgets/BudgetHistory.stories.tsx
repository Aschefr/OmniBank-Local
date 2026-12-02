import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {BudgetHistory} from './BudgetHistory';

export default {title:'Budgets/Historique des automatismes',component:BudgetHistory} satisfies Meta<typeof BudgetHistory>;
const item={decision_id:71,type:'recalibration',name:'Sport <local>',current_amount:32.45,suggested_amount:42.75};
export const ConfirmClear:StoryObj<typeof BudgetHistory> = {
    args:{initial:'executed',executed:async()=>[],dismissed:async()=>[item],change:fn().mockResolvedValue(true),money:n=>n.toFixed(2),close:fn()},
    play:async({canvas,userEvent,args})=>{
        await userEvent.click(canvas.getByRole('button',{name:/Suggestions écartées|Dismissed suggestions/i}));
        await expect(await canvas.findByText('Sport <local>')).toBeVisible();
        const clear=canvas.getByRole('button',{name:/Vider|Clear/i});
        await userEvent.click(clear);
        await expect(args.change).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button',{name:/Confirmer la purge/}));
        await expect(args.change).toHaveBeenCalledWith(undefined);
    },
};
export const RestoreAfterFailure:StoryObj<typeof BudgetHistory> = {
    args:{...ConfirmClear.args,initial:'dismissed',change:fn().mockResolvedValueOnce(false).mockResolvedValue(true)},
    play:async({canvas,userEvent,args})=>{
        const button=await canvas.findByRole('button',{name:/Réactiver|Reactivate/i});
        await userEvent.click(button);
        await expect(button).toBeEnabled();
        await userEvent.click(button);
        await expect(args.change).toHaveBeenCalledTimes(2);
        await expect(args.change).toHaveBeenCalledWith(71);
    },
};
