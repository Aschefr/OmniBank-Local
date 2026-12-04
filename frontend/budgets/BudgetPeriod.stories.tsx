import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, fireEvent} from 'storybook/test';
import {MonthlyPeriod,YearNavigation} from './BudgetPeriod';

export default {title:'Budgets/Périodes'} satisfies Meta;
export const CycleAndDates:StoryObj<typeof MonthlyPeriod> = {
    render:args=><MonthlyPeriod {...args}/>,
    args:{title:'Février',sub:'Jour 1 sur 29',current:true,custom:{enabled:false,start:'2028-02-01',end:'2028-02-28'},
        step:fn(),toggle:fn(),today:fn(),dates:fn()},
    play:async({canvas,args,userEvent})=>{
        const [previous,next] = canvas.getAllByRole('button');
        await expect(next).toBeDisabled();
        await userEvent.click(previous);
        await expect(args.step).toHaveBeenCalledWith(-1);
        await userEvent.click(canvas.getByRole('checkbox'));
        await expect(previous).toBeDisabled();
        await expect(args.toggle).toHaveBeenCalledWith(true);
        fireEvent.change(canvas.getByDisplayValue('2028-02-28'),{target:{value:'2028-02-29'}});
        await expect(args.dates).toHaveBeenCalledWith('2028-02-01','2028-02-29');
    },
};
export const EarlierMonth:StoryObj<typeof MonthlyPeriod> = {
    render:args=><MonthlyPeriod {...args}/>,
    args:{...CycleAndDates.args!, current:false},
    play:async({canvas,args,userEvent})=>{
        const [,next,today]=canvas.getAllByRole('button');
        await userEvent.click(next);
        await expect(args.step).toHaveBeenCalledWith(1);
        await userEvent.click(today);
        await expect(args.today).toHaveBeenCalledOnce();
    },
};
export const YearInsideSummary:StoryObj<typeof YearNavigation> = {
    render:args=><details open><summary>Charges <YearNavigation {...args}/></summary></details>,
    args:{year:2028,current:true,step:fn()},
    play:async({canvas,args,userEvent})=>{
        const [previous,next]=canvas.getAllByRole('button').filter(button=>button.tagName==='BUTTON');
        await expect(next).toBeDisabled();
        await userEvent.click(previous);
        await expect(args.step).toHaveBeenCalledWith(-1);
        await expect(previous.closest('details')).toHaveAttribute('open');
    },
};
