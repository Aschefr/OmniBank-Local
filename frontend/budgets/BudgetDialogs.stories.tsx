import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {BulkDialog,PreferencesDialog} from './BudgetDialogs';

export default {title:'Budgets/Actions groupées',component:BulkDialog,args:{
    groups:[['cycle','Mensuelles',[{id:1,name:'Tram <A>'}]],['savings','Tirelires',[{id:2,name:'Voyage'},{id:3,name:'Vélo'}]]],
    confirm:fn(),close:fn(),
}} satisfies Meta<typeof BulkDialog>;

export const Selection:StoryObj<typeof BulkDialog>={
    play:async({canvas,userEvent,args})=>{
        const all=canvas.getAllByRole('checkbox')[0];
        const submit=canvas.getByRole('dialog').querySelector<HTMLButtonElement>('#bvBulkConfirm')!;
        await expect(submit).toBeDisabled();
        await userEvent.click(canvas.getByRole('checkbox',{name:/Tirelires/}));
        await expect(all).toBePartiallyChecked();
        await expect(canvas.getByRole('dialog').querySelector('#bvBulkWarn')).toBeVisible();
        await userEvent.click(submit);
        await expect(args.confirm).toHaveBeenCalledWith([2,3],args.close);
        await userEvent.click(all);
        await expect(canvas.getByRole('checkbox',{name:/Mensuelles/})).toBeChecked();
        await userEvent.keyboard('{Escape}');
        await expect(args.close).toHaveBeenCalledOnce();
    },
};
const rename=fn(),pin=fn(),save=fn();
export const Preferences:StoryObj<typeof BulkDialog>={
    render:({close})=><PreferencesDialog close={close} prefs={{org:false,envs:[{id:1,name:'Tram <A>'}],pinned:[],
        periods:{monthly:'Mensuel'},sidebarTotals:true,excludeFixed:false,pin,save,rename,
        names:()=>({items:[{key:'cycle',label:'Mensuelles'}],labels:{cycle:'Mars'}})}}/>,
    play:async({canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('checkbox',{name:/Tram <A>/}));
        await expect(pin).toHaveBeenCalledWith(1);
        const [,totals,excludeFixed]=canvas.getAllByRole('checkbox');
        await userEvent.click(totals);
        await expect(save).toHaveBeenCalledWith('budget_sidebar_totals',false);
        await userEvent.click(excludeFixed);
        await expect(save).toHaveBeenCalledWith('budget_totals_exclude_fixed',true);
        const name=canvas.getByRole('textbox');
        await userEvent.clear(name);
        await userEvent.type(name,'Avril');
        await userEvent.tab();
        await expect(rename).toHaveBeenCalledWith('cycle','Avril');
    },
};
