import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {AbandonedDetail} from './AbandonedDetail';

export default {title:'Maintenance/Récurrences abandonnées',component:AbandonedDetail} satisfies Meta<typeof AbandonedDetail>;
const operation = {id:31,description:'Retrait <local>',date_operation:'2026-03-01',amount:-32.45};
export const InspectBeforeClosing:StoryObj<typeof AbandonedDetail> = {
    args:{count:1,templates:[{id:51,description:'Eau <local>',frequency:'Monthly',amount:-32.45,reason:'Inactif',
        unpointed_count:1,suspicious_ops:[operation],recent_confirmed_sample:[operation],phantom_ops:[{...operation,id:32,description:'Prévision'}]}],
        currency:value=>value.toFixed(2),apply:fn().mockResolvedValue(true)},
    play:async({canvas,args,userEvent})=>{
        await expect(canvas.getAllByText('Retrait <local>')).toHaveLength(1);
        await userEvent.click(canvas.getByRole('button',{name:/Masquer le détail/}));
        await expect(canvas.getByText('Retrait <local>')).not.toBeVisible();
        await userEvent.click(canvas.getByRole('checkbox',{name:/Tout sélectionner/}));
        await expect(canvas.getByRole('button',{name:/Clôturer et purger/})).toBeDisabled();
        await userEvent.click(canvas.getByRole('checkbox',{name:/Eau/}));
        await userEvent.click(canvas.getByRole('checkbox',{name:/Délier/}));
        await userEvent.click(canvas.getByRole('button',{name:/Clôturer et purger/}));
        await expect(args.apply).toHaveBeenCalledWith([51],false);
    },
};
