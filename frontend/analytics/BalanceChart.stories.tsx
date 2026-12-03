import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fireEvent,waitFor} from 'storybook/test';
import {BalanceChart} from './BalanceChart';
import {formatCurrency} from '../common/format';

export default {
    title:'Synthèse/Évolution du solde',component:BalanceChart,
    args:{list:[
        {k:0,label:'2026',color:'#168f75',cls:'an-line-0',points:[
            {date:'2026-02-01',balance:-12.75},{date:'2026-02-02',balance:null},{date:'2026-02-03',balance:19.55},
        ]},
        {k:1,label:'2025',color:'#708397',cls:'an-line-1',points:[
            {date:'2025-02-01',balance:10},{date:'2025-02-02',balance:12},{date:'2025-02-03',balance:16},
        ]},
    ]},
    beforeEach:()=>{
        const previous=window.AnalyticsView;
        window.AnalyticsView={...previous,formatShortMonth:key=>key,_measureText:text=>text.length*6};
        return ()=>{window.AnalyticsView=previous;};
    },
} satisfies Meta<typeof BalanceChart>;

export const TraceAndCompare:StoryObj<typeof BalanceChart>={
    play:async({canvas,canvasElement,userEvent})=>{
        const plot=canvas.getByRole('group');
        plot.focus();
        const tip=await canvas.findByRole('tooltip');
        await expect(tip.querySelector('b')?.textContent).toBe(formatCurrency(-12.75));
        await userEvent.keyboard('{ArrowRight}');
        await expect(tip.querySelectorAll('b')).toHaveLength(1);
        await expect(tip.querySelector('b')?.textContent).toBe(formatCurrency(12));
        await userEvent.keyboard('{ArrowRight}');
        await expect(tip.querySelector('b')?.textContent).toBe(formatCurrency(19.55));
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('tooltip')).toBeNull();
        const rect=plot.getBoundingClientRect();
        await fireEvent.pointerDown(plot,{pointerType:'touch',clientX:rect.left});
        await fireEvent.pointerMove(plot,{pointerType:'touch',clientX:rect.right,buttons:1});
        await waitFor(()=>expect(canvas.getByRole('tooltip').querySelector('b')?.textContent).toBe(formatCurrency(19.55)));
        await fireEvent.pointerDown(canvasElement.ownerDocument.body,{pointerType:'touch'});
        await expect(canvas.queryByRole('tooltip')).toBeNull();
        const cells=canvas.getAllByRole('row')[1].querySelectorAll('td');
        await expect(Array.from(cells,cell=>cell.textContent)).toEqual([
            formatCurrency(-12.75),formatCurrency(19.55),'+'+formatCurrency(32.30),formatCurrency(3.40),
        ]);
    },
};
