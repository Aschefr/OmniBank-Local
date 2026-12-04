import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {EditSeries} from './EditSeries';

export const EditPayment:StoryObj<typeof EditSeries> = {
    args:{accounts:[{id:3,name:'Checking'},{id:4,name:'Savings'}]},
    play:async({canvas,userEvent,args})=>{
        const field=(key:string)=>canvas.getByLabelText(args.t(key));
        for(const [key,value] of [['col_description','New transfer'],['col_amount','-89.21'],['wizard_th_day','22']]){
            await userEvent.clear(field(key));
            await userEvent.type(field(key),value);
        }
        await userEvent.selectOptions(field('col_type'),'transfer');
        await userEvent.selectOptions(field('label_from'),'3');
        await userEvent.selectOptions(field('label_to'),'4');
        await userEvent.click(canvas.getByRole('checkbox'));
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
        await expect(field('col_month_of_year')).toBeDisabled();
        await userEvent.selectOptions(field('wizard_th_frequency'),'Yearly');
        await userEvent.selectOptions(field('col_month_of_year'),'2');
        await userEvent.type(field('col_max_occurrences'),'2');
        await userEvent.selectOptions(field('col_type'),'income');
        await expect(field('col_category')).toHaveValue('');
        await userEvent.selectOptions(field('col_category'),'Salary');
        await userEvent.selectOptions(field('label_to'),'3');
        await userEvent.click(canvas.getByRole('button',{name:args.t('btn_save')}));
        await expect(args.save).toHaveBeenCalledWith(expect.objectContaining({amount:-100.05,category:'Salary',type:'income',to_account_id:3,
            frequency:'Yearly',month_of_year:2,max_occurrences:2}));
        await expect(args.close).toHaveBeenCalledOnce();
    },
};
