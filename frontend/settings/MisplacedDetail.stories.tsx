import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {MisplacedDetail} from './MisplacedDetail';

export default {title:'Maintenance/Reclassement',component:MisplacedDetail} satisfies Meta<typeof MisplacedDetail>;
export const KeepCategory:StoryObj<typeof MisplacedDetail> = {
    args:{currency:n=>n.toFixed(2),apply:fn().mockResolvedValue(true),preview:{count:1,total_tx_mismatches:1,
        categories:[{name:'Eau <local>',current_type:'income',suggested_type:'expense_var',total_txs:2,templates_count:0,reason:'Débit'}],
        mismatches:[{kind:'direction_conflict',action_label:'Protéger',date:'2026-03-01',amount:-32.45,description:'Mars <local>',
            category:'Eau <local>',current_type:'expense_var',category_type:'income',is_safe:false}]}},
    play:async({args,canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:/Afficher/}));
        await expect(canvas.getByRole('cell',{name:'-32.45'})).toBeVisible();
        await userEvent.click(canvas.getByRole('radio',{name:/Garder/}));
        await userEvent.click(canvas.getByRole('radio',{name:/Reclasser/}));
        await expect(canvas.getByRole('radio',{name:/Reclasser/})).toBeChecked();
        await userEvent.click(canvas.getByRole('radio',{name:/Garder/}));
        await userEvent.click(canvas.getByRole('checkbox'));
        await userEvent.click(canvas.getByRole('button',{name:/Appliquer/}));
        await expect(args.apply).toHaveBeenCalledWith([{category:'Eau <local>',new_type:'income'}],false);
    },
};
