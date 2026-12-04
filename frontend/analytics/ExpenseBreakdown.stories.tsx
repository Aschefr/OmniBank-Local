import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fireEvent, fn, waitFor, within} from 'storybook/test';
import {ExpenseBreakdown} from './ExpenseBreakdown';
import {analyticsCharts} from './charts';

const drill = fn();
const categories = Object.fromEntries(Array.from({length:16}, (_, i) => ['Catégorie <'+(i+1)+'>',16-i]));

export default {
    title: 'Synthèse/Répartition des dépenses',
    component: ExpenseBreakdown,
    args: {data:{years:[], months:[], by_type:{expense_var:{
        grand_total:136, totals_per_cat:categories, totals_per_month:{}, annual_by_cat:{}, annual_totals_per_year:{}, categories:{},
    }}}},
    beforeEach() {
        const fixtures = {
            app:{getTypeLabel:(key:string) => key}, AnalyticsView:{selectedYear:2026, drillDownYear:drill},
            i18n:{t:(key:string) => key, tp:(_key:string,_args:object,fallback:string) => fallback},
            ProfileStorage:{get:()=>null, set:fn()},
        };
        const previous = new Map(Object.keys(fixtures).map(key => [key,Object.getOwnPropertyDescriptor(window,key)]));
        const expanded = analyticsCharts._showAll;
        analyticsCharts._showAll = false;
        drill.mockClear();
        Object.assign(window, fixtures);
        return () => {
            for (const [key,descriptor] of previous) {
                if (descriptor) Object.defineProperty(window,key,descriptor);
                else Reflect.deleteProperty(window,key);
            }
            analyticsCharts._showAll = expanded;
        };
    },
} satisfies Meta<typeof ExpenseBreakdown>;

export const RankedCategoriesAndRing: StoryObj<typeof ExpenseBreakdown> = {
    play: async ({canvas,canvasElement,userEvent}) => {
        await expect(canvas.getAllByRole('link')).toHaveLength(12);
        await userEvent.click(canvas.getByRole('button',{name:'Afficher les 16 catégories'}));
        const last = canvas.getByRole('link',{name:/Catégorie <16>/});
        last.focus();
        await userEvent.keyboard('{Enter}');
        await expect(drill).toHaveBeenCalledWith('Catégorie <16>',2026);
        await userEvent.click(canvas.getByRole('button',{name:'Anneau'}));
        const other = canvasElement.querySelector<HTMLElement>('.an-legend-row.is-other')!;
        other.focus();
        await waitFor(() => expect(canvasElement.querySelector('.an-center-label')).toHaveTextContent('Autres'));
        await userEvent.keyboard(' ');
        await expect(within(canvasElement.querySelector<HTMLElement>('.an-other-list')!).getByText('Catégorie <16>')).toBeVisible();
        await userEvent.keyboard('{Enter}');
        await expect(canvasElement.querySelector('.an-other-list')).not.toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:'Barres'}));
        await expect(canvas.getAllByRole('link')).toHaveLength(16);
    },
};

export const OutsidePressRestoresTotal: StoryObj<typeof ExpenseBreakdown> = {
    play: async ({canvas, canvasElement, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name:'Anneau'}));
        const slice = canvasElement.querySelector('.an-slice')!;
        const center = canvasElement.querySelector('.an-center-value')!;
        const total = center.textContent;
        fireEvent.pointerDown(slice, {pointerType:'touch'});
        await waitFor(() => expect(center.textContent).not.toBe(total));
        const amount = center.textContent;
        fireEvent.pointerDown(center, {pointerType:'touch'});
        await expect(center.textContent).toBe(amount);
        fireEvent.pointerDown(canvasElement, {pointerType:'touch'});
        await waitFor(() => expect(center.textContent).toBe(total));
    },
};
