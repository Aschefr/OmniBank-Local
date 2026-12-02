import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,fireEvent} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {AnalyticsTable} from './AnalyticsTable';

export default {title:'Écrans/Analyses/Tableau par catégorie',component:AnalyticsTable,args:{
    type:'transfer',title:'Transfers',emoji:'🔁',sign:'±',defaultColor:'#6366f1',savedColor:null,initialGradient:1,width:140,fit:null,initiallyExpanded:false,
    months:['2026-01','2026-02'],years:['2026'],data:{signed:true,grand_total:16.25,categories:{'Books <local>':{'2026-01':22.5,'2026-02':-6.25}},
        totals_per_cat:{'Books <local>':16.25},totals_per_month:{'2026-01':22.5,'2026-02':-6.25},annual_by_cat:{'Books <local>':{'2026':16.25}},
        annual_totals_per_year:{'2026':16.25},inactive_by_cat:{'Old plan':{'2026':-1.25}}},
    t:key=>(en as Record<string,string>)[key] ?? key,money:value=>value.toFixed(2),monthLabel:key=>key,resize:fn(),drill:fn(),setPreference:fn(),
}} satisfies Meta<typeof AnalyticsTable>;

export const ReviewCategory:StoryObj<typeof AnalyticsTable> = {
    play:async ({canvas,userEvent,args})=>{
        await userEvent.click(canvas.getByText('+22.50',{selector:'tr[data-category] .privacy-blur'}));
        await expect(args.drill).toHaveBeenCalledWith('Books <local>','2026-01',false);
        await userEvent.click(canvas.getByRole('button',{name:/👁/}));
        const annual=canvas.getByText('-1.25');
        await expect(annual).toBeVisible();
        await userEvent.click(annual);
        await expect(args.drill).toHaveBeenCalledWith('Old plan','2026',true);
        await fireEvent.change(canvas.getByRole('slider'),{target:{value:'1.03'}});
        await expect(args.setPreference).toHaveBeenCalledWith('gradient','1.03');
        await userEvent.click(await canvas.findByRole('button',{name:'Réinitialiser (Proportionnel)'}));
        await expect(args.setPreference).toHaveBeenCalledWith('gradient','1.0');
    },
};
