import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {OverdraftAlert} from './OverdraftAlert';

const t=(key:string)=>(fr as Record<string,string>)[key] ?? key;
export default {component:OverdraftAlert,title:'Comptes/Alerte de trésorerie',args:{
    warning:{transaction_id:73,date:'2026-12-19',transaction_description:'Loyer <B>',projected_balance:-19.97,
        covered_by_income:true,planned_income_before_risk:21.03},money:v=>v.toFixed(2)+' €',date:v=>v,t,
    tp:(key,values)=>Object.entries(values).reduce((s,[k,v])=>s.replaceAll('{'+k+'}',v),t(key)),locate:fn(),
}} satisfies Meta<typeof OverdraftAlert>;
export const Covered:StoryObj<typeof OverdraftAlert> = {
    play:async({canvas,userEvent,args})=>{
        await expect(canvas.getByText('-19.97 €')).toBeVisible();
        await expect(canvas.getByText(/Loyer <B>/)).toBeVisible();
        canvas.getByRole('button').focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.locate).toHaveBeenCalledWith(73);
    },
};
