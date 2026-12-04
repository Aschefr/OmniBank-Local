import type {Meta,StoryObj} from '@storybook/react-vite';
import {useState} from 'react';
import {expect,fn,waitFor} from 'storybook/test';
import {BudgetNotice,BudgetStatus} from './BudgetStatus';

export default {title:'Budgets/Avis de mise à jour',component:BudgetNotice} satisfies Meta<typeof BudgetNotice>;
export const Individual:StoryObj<typeof BudgetNotice> = {
    args:{isOrg:false,dismiss:fn()},
    play:async({canvas,userEvent,args})=>{
        await expect(canvas.getAllByRole('listitem')).toHaveLength(4);
        await userEvent.click(canvas.getByRole('button'));
        await expect(args.dismiss).toHaveBeenCalledOnce();
    },
};
export const FixedChargePersistence:StoryObj<typeof BudgetStatus> = {
    beforeEach:()=>{
        const storage=Object.getOwnPropertyDescriptor(window,'ProfileStorage');
        const currency=Object.getOwnPropertyDescriptor(window,'formatCurrency');
        const values=new Map<string,string>();
        Object.assign(window,{ProfileStorage:{get:(key:string)=>values.get(key),set:(key:string,value:string)=>values.set(key,value)},
            formatCurrency:(value:number)=>value.toFixed(2)+' €'});
        return ()=>{
            for(const [key,descriptor] of [['ProfileStorage',storage],['formatCurrency',currency]] as const) {
                if(descriptor) Object.defineProperty(window,key,descriptor);
                else Reflect.deleteProperty(window,key);
            }
        };
    },
    args:{org:false,empty:false,notice:false,dismiss:fn(),year:2028,yearStep:fn(),sections:[],totals:[],
        fixed:[{id:11,name:'Tram',spent:12.75,budget_amount:24.15}],savings:[],accounts:[],cycle:false,
        hasProposals:false,attention:[],card:b=>({id:b.id,name:b.name,tone:'ok',amount:'12.75 €',limit:'24.15 €',
            status:'OK',pct:53,plannedPct:0,year:2028,month:3}),
        actions:{showDetail:fn(),editBudget:fn(),deleteBudget:fn(),showAllocationForm:fn(),openReviewModalForBudget:fn()}},
    render:function Fixture(args){
        const [version,setVersion]=useState(0);
        return <><button onClick={()=>setVersion(version+1)}>Revenir aux budgets</button><BudgetStatus key={version} {...args}/></>;
    },
    play:async({canvas,canvasElement,userEvent})=>{
        const summary=()=>canvasElement.querySelector('summary')!;
        const figures=()=>summary().querySelector('.bv-total-figures')!.textContent;
        const initial=figures();
        await expect(initial).toContain('12.75 €');
        await expect(initial).toContain('24.15 €');
        await userEvent.click(summary());
        await waitFor(()=>expect(window.ProfileStorage?.get('budget_fixed_open')).toBe('true'));
        await userEvent.click(canvas.getByRole('button',{name:'Revenir aux budgets'}));
        await expect(summary().closest('details')).toHaveAttribute('open');
        await expect(figures()).toBe(initial);
        await userEvent.click(summary());
        await waitFor(()=>expect(window.ProfileStorage?.get('budget_fixed_open')).toBe('false'));
    },
};
export const Organization:StoryObj<typeof BudgetNotice> = {
    args:{isOrg:true,dismiss:fn()},
    play:async({canvas})=>{await expect(canvas.getAllByRole('listitem')).toHaveLength(2);},
};
