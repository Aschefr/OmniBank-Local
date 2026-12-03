import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fireEvent} from 'storybook/test';
import {MonthlyChart} from './MonthlyChart';
import {formatCurrency} from '../common/format';

export default {
    title:'Synthèse/Flux mensuels',component:MonthlyChart,
    args:{data:{months:['2026-01','2026-02'],by_type:{
        income:{totals_per_month:{'2026-01':100,'2026-02':20}},
        expense_var:{totals_per_month:{'2026-01':12.75,'2026-02':19.55}},
    },transfer_flow:{in:{'2026-01':3},out:{'2026-01':1}}}},
    beforeEach:()=>{
        const app=window.app,view=window.AnalyticsView;
        window.app={...app,getTypeLabel:()=> 'Recettes'};
        window.AnalyticsView={...view,formatShortMonth:key=>key,_measureText:text=>text.length*6};
        return ()=>{window.app=app;window.AnalyticsView=view;};
    },
} satisfies Meta<typeof MonthlyChart>;

export const InspectMonth:StoryObj<typeof MonthlyChart>={
    play:async({canvas,canvasElement,userEvent})=>{
        const [first,second]=canvasElement.querySelectorAll<SVGGElement>('.an-month');
        await fireEvent.pointerDown(first,{pointerType:'touch'});
        await expect(canvas.getByRole('tooltip')).toHaveTextContent(formatCurrency(12.75).replace(/\s/g,' '));
        await expect(canvasElement.querySelector('.an-tip-net b')!.textContent).toBe('+'+formatCurrency(89.25));
        await fireEvent.pointerLeave(first,{pointerType:'touch'});
        await expect(canvas.getByRole('tooltip')).toBeVisible();
        await fireEvent.pointerDown(canvasElement.ownerDocument.body,{pointerType:'touch'});
        await expect(canvas.queryByRole('tooltip')).toBeNull();
        second.focus();
        await expect(await canvas.findByRole('tooltip')).toBeVisible();
        await expect(canvasElement.querySelector('.an-tip-net b')!.textContent).toBe('+'+formatCurrency(.45));
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('tooltip')).toBeNull();
    },
};
