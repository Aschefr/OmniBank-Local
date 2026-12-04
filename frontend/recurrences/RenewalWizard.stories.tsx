import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {RecurrenceEffects} from './recurrenceEffects';
import {RenewalWizard,showRenewalWizard} from './RenewalWizard';

export const DraftSelections:StoryObj<typeof RenewalWizard> = {
    play:async({canvas,userEvent,args})=>{
        const title=canvas.getByRole('spinbutton',{name:args.t('wizard_title_prep')});
        await userEvent.clear(title);
        await userEvent.type(title,'2028');
        await userEvent.selectOptions(canvas.getByLabelText(args.t('wizard_ref_year_label')),'2026');
        const all=canvas.getByTitle(args.t('wizard_tooltip_select_all'));
        await userEvent.click(all);
        await expect(all).toBeChecked();
        await userEvent.click(all);
        await expect(all).not.toBeChecked();
        await userEvent.click(canvas.getByRole('checkbox',{name:'Rent'}));
        await userEvent.selectOptions(canvas.getAllByLabelText(args.t('wizard_th_frequency'))[0],'Weekly');
        for(const [key,value] of [['col_amount','-71.43'],['wizard_th_day','16']]){
            const input=canvas.getAllByLabelText(args.t(key))[0];
            await userEvent.clear(input);
            await userEvent.type(input,value);
        }
        await userEvent.click(canvas.getByRole('button',{name:args.t('wizard_btn_save_close')}));
        await expect(args.save).toHaveBeenCalledWith(expect.objectContaining({target_year:2028,generate_instances:false,
            updates:expect.arrayContaining([expect.objectContaining({id:1,renew:true,amount:-71.43,day_of_month:16,frequency:'Weekly'}),expect.objectContaining({id:2,renew:false})])}));
    },
};

const series = [
    {id:1,description:'Rent',frequency:'Monthly',amount:-125.75},
    {id:2,description:'Membership',frequency:'Bi-Weekly',amount:-10.25,is_closed:true},
    {id:3,description:'Former plan',frequency:'Yearly',amount:-79},
];
const transactions = series.map((s,i)=>({id:i+1,description:s.description,amount:s.amount-1.25,
    recurrence_id:s.id,date_operation:i===2 ? '2025-11-08' : '2026-05-14'}));
export default {title:'Écrans/Récurrences/Renouvellement annuel',component:RenewalWizard,args:{
    initialYear:2026,series,transactions,bimonthly:true,categories:[],close:fn(),save:fn(async()=>true),
    createCategory:fn(async()=>({name:'Local <fees>',categories:[{id:4,name:'Local <fees>',type:'expense_fixed' as const,is_closed:false}]})),
    t:key=>(en as Record<string,string>)[key] ?? key,
}} satisfies Meta<typeof RenewalWizard>;

export const RenewReferenceYear:StoryObj<typeof RenewalWizard> = {
    play:async ({canvas,userEvent,args})=>{
        const master=canvas.getByTitle(args.t('wizard_tooltip_select_all'));
        await expect(master).toBePartiallyChecked();
        await userEvent.selectOptions(canvas.getByLabelText(args.t('wizard_ref_year_label')),'2025');
        await expect(canvas.getByRole('checkbox',{name:'Former plan'})).toBeChecked();
        await userEvent.click(canvas.getByRole('button',{name:args.t('wizard_btn_reset')}));
        await expect(canvas.getByLabelText(args.t('col_amount'),{selector:'#wiz_amount_3'})).toHaveValue(-80.25);
        await userEvent.click(canvas.getByRole('button',{name:args.t('wizard_btn_add_recurrence')}));
        await userEvent.type(canvas.getByPlaceholderText(args.t('col_description')),'  New plan  ');
        await userEvent.selectOptions(canvas.getAllByRole('combobox',{name:args.t('col_category')}).at(-1)!,'__new__');
        await userEvent.click(canvas.getByRole('button',{name:args.t('wizard_btn_validate')}));
        await expect(args.save).toHaveBeenCalledWith(expect.objectContaining({target_year:2027,generate_instances:true,
            updates:expect.arrayContaining([expect.objectContaining({id:1,renew:false}),expect.objectContaining({id:3,amount:-80.25,day_of_month:8,renew:true})]),
            new_templates:[expect.objectContaining({description:'New plan',category:'Local <fees>',frequency:'Monthly'})]}));
    },
};

export const RouteExitCleanup:StoryObj<typeof RenewalWizard> = {
    render:()=><></>,
    play:async({args})=>{
        const effects=new RecurrenceEffects();
        try {
            showRenewalWizard(args,effects.signal);
            await expect(document.querySelector('#recWizardModal')).toBeVisible();
            effects.dispose();
            await expect(document.querySelector('#recWizardModal')).toBeNull();
            showRenewalWizard(args,effects.signal);
            await expect(document.querySelector('#recWizardModal')).toBeNull();
            await expect(args.save).not.toHaveBeenCalled();
        } finally { effects.dispose(); }
    },
};
