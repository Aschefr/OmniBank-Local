import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {EditSeries} from './EditSeries';

export const EditPayment:StoryObj<typeof EditSeries> = {
    args:{accounts:[{id:3,name:'Checking'},{id:4,name:'Savings'}]},
    play:async({canvas,userEvent,args})=>{
        const field=(key:string)=>canvas.getByLabelText(args.t(key));
        for(const [key,value] of [['edit_rec_label','New transfer'],['col_amount','-89.21'],['wizard_th_day','22']]){
            await userEvent.clear(field(key));
            await userEvent.type(field(key),value);
        }
        await userEvent.selectOptions(field('col_type'),'transfer');
        await userEvent.selectOptions(field('edit_rec_from'),'3');
        await userEvent.selectOptions(field('edit_rec_to'),'4');
        await userEvent.click(canvas.getByRole('switch'));
        await userEvent.click(canvas.getByRole('button',{name:args.t('btn_save')}));
        await expect(args.save).toHaveBeenCalledWith(expect.objectContaining({description:'New transfer',amount:-89.21,day_of_month:22,
            from_account_id:3,to_account_id:4,type:'transfer',is_closed:true}));
    },
};

export default {
    title:'Écrans/Récurrences/Modifier', component:EditSeries,
    args:{series:{id:92,description:'Rent & utilities',amount:-100.05,frequency:'Monthly',category:'Rent',type:'expense_fixed'},
        description:'Rent & utilities',initiallyClosed:false,accounts:[{id:3,name:'Checking'}],
        categories:[{id:1,name:'Rent',type:'expense_fixed',is_closed:false},{id:2,name:'Salary',type:'income',is_closed:false}],
        t:key=>(en as Record<string,string>)[key] ?? key, close:fn(),save:fn(async()=>true)},
} satisfies Meta<typeof EditSeries>;

export const ChangeFrequency:StoryObj<typeof EditSeries> = {
    play:async ({canvas,userEvent,args}) => {
        const field=(key:string)=>canvas.getByLabelText(args.t(key));
        await expect(canvas.queryByLabelText(args.t('col_month_of_year'))).toBeNull();
        await expect(canvas.queryByLabelText(args.t('edit_rec_to'))).toBeNull();
        await userEvent.selectOptions(field('wizard_th_frequency'),'Yearly');
        await userEvent.selectOptions(field('col_month_of_year'),'2');
        await userEvent.type(field('edit_rec_limit'),'2');
        await userEvent.selectOptions(field('col_type'),'income');
        await expect(field('col_category')).toHaveValue('');
        await userEvent.selectOptions(field('col_category'),'Salary');
        await userEvent.selectOptions(field('edit_rec_to'),'3');
        await userEvent.click(canvas.getByRole('button',{name:args.t('btn_save')}));
        await expect(args.save).toHaveBeenCalledWith(expect.objectContaining({amount:-100.05,category:'Salary',type:'income',to_account_id:3,
            frequency:'Yearly',month_of_year:2,max_occurrences:2}));
        await expect(args.close).toHaveBeenCalledOnce();
    },
};

export const SkipMonths:StoryObj<typeof EditSeries> = {
    args:{series:{id:93,description:'Local tax',amount:-72,frequency:'Monthly',category:'Rent',type:'expense_fixed',day_of_month:15,excluded_months:[12]}},
    play:async ({canvas,userEvent,args}) => {
        const month=(name:string)=>canvas.getByRole('button',{name});
        await expect(month('décembre')).toHaveAttribute('aria-pressed','false');
        await userEvent.click(month('novembre'));
        await expect(canvas.queryByText(/nov/,{selector:'#edit_preview_dates_list div'})).toBeNull();
        await userEvent.click(canvas.getByRole('button',{name:args.t('btn_save')}));
        await expect(args.save).toHaveBeenCalledWith(expect.objectContaining({frequency:'Monthly',excluded_months:[11,12]}));
    },
};

export const YearlyHasNoMonthPicker:StoryObj<typeof EditSeries> = {
    args:{series:{id:94,description:'Insurance',amount:-300,frequency:'Yearly',category:'Rent',type:'expense_fixed',month_of_year:3,excluded_months:[12]}},
    play:async ({canvas,userEvent,args}) => {
        await expect(canvas.queryByRole('group',{name:args.t('edit_paid_months_label')})).toBeNull();
        await userEvent.click(canvas.getByRole('button',{name:args.t('btn_save')}));
        await expect(args.save).toHaveBeenCalledWith(expect.objectContaining({frequency:'Yearly',excluded_months:[]}));
    },
};
