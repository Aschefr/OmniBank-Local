import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {EntityPopover} from './EntityPopover';

const open=fn(),close=fn();
export default {title:'Assistant/Détails financiers',component:EntityPopover,args:{
    money:n=>n.toFixed(2)+' €',t:key=>key,close,data:{kind:'category',name:'Loisirs <A>',tag:'Catégorie',date:'2026-11-30',
        recent:[{description:'Livre & carnet',amount:14.75,date:'2026-11-28'}],actions:[{label:'Voir les opérations',run:open}]},
}} satisfies Meta<typeof EntityPopover>;
export const HistoricalCategory:StoryObj<typeof EntityPopover>={
    play:async({canvas,userEvent})=>{
        await expect(canvas.getByText('Loisirs <A>')).toBeVisible();
        await expect(canvas.getByText('Livre & carnet')).toBeVisible();
        await expect(canvas.getByText('-14.75 €')).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:'Voir les opérations'}));
        await expect(open).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:'✕'}));
        await expect(close).toHaveBeenCalledOnce();
    },
};
export const ForecastBudget:StoryObj<typeof EntityPopover>={
    args:{data:{kind:'budget',name:'Voyage',budget:{pct:110,color:'#ef4444',annual:true,future:true,historical:true,year:2030,month:12},
        fields:[{label:'Engagé',value:'110.00 €'},{label:'Plafond',value:'100.00 €'}],actions:[{label:'Ouvrir',run:open}]}},
    play:async({canvas})=>{
        await expect(canvas.getByText('2030 (Annuel) (Prévu)')).toBeVisible();
        await expect(canvas.getByText('110.0%')).toBeVisible();
        await expect(canvas.getByText('100.00 €')).toBeVisible();
    },
};
