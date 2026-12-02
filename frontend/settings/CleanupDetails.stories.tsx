import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {OrphanDetail, TypeMismatchDetail, ZeroedDetail} from './CleanupDetails';

export default {title:'Maintenance/Correctifs'} satisfies Meta;
export const SelectedTransactions:StoryObj<typeof ZeroedDetail> = {
    render:args=><ZeroedDetail {...args}/>,
    args:{count:2,currency:n=>n.toFixed(2),apply:fn().mockResolvedValue(true),
        groups:[{template_description:'Eau <local>',fallback_amount:32.45,transactions:[
            {id:31,description:'Mars',date_operation:'2026-03-01'},{id:34,description:'Avril',date_operation:'2026-04-01'}]}]},
    play:async({args,canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('checkbox',{name:/Mars/}));
        await userEvent.click(canvas.getByRole('button'));
        await expect(args.apply).toHaveBeenCalledWith([34]);
    },
};
export const RetryCorrection:StoryObj<typeof TypeMismatchDetail> = {
    render:args=><TypeMismatchDetail {...args}/>,
    args:{count:1,categories:[{name:'Eau <local>',shared:true}],apply:fn().mockResolvedValueOnce(false).mockResolvedValue(true)},
    play:async({args,canvas,userEvent})=>{
        await expect(canvas.getByText('Eau <local>')).toBeVisible();
        await userEvent.click(canvas.getByRole('button'));
        await userEvent.click(canvas.getByRole('button',{name:/Réessayer/}));
        await expect(args.apply).toHaveBeenCalledTimes(2);
    },
};

export const SelectOrphans:StoryObj<typeof OrphanDetail> = {
    render:args=><OrphanDetail {...args}/>,
    args:{count:2,currency:n=>n.toFixed(2),apply:fn().mockResolvedValue(true),
        groups:[{template_description:'Eau <local>',is_closed:true,transactions:[
            {id:31,amount:-32.45,description:'Mars',date_operation:'2026-03-01'},
            {id:34,amount:-34.25,description:'Avril',date_operation:'2026-04-01'}]}]},
    play:async({args,canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('checkbox',{name:/Tout sélectionner/}));
        await expect(canvas.getByRole('button')).toBeDisabled();
        await userEvent.click(canvas.getByRole('checkbox',{name:/Avril/}));
        await userEvent.click(canvas.getByRole('button',{name:/sélection \(1\)/}));
        await expect(args.apply).toHaveBeenCalledWith([34]);
    },
};
