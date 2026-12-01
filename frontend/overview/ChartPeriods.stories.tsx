import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ChartPeriods} from './ChartPeriods';

export default {title: 'Cockpit/Périodes des graphiques', component: ChartPeriods, args: {
    periods: [{key:'current', label:'Ce mois'}, {key:'quarter', label:'Trimestre'}, {key:'year', label:'Exercice'}],
    selected: 'quarter', select: fn(),
}} satisfies Meta<typeof ChartPeriods>;

export const Organisation: StoryObj<typeof ChartPeriods> = {
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByRole('button', {name:'Trimestre', pressed:true})).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:'Exercice', pressed:false}));
        await expect(args.select).toHaveBeenCalledWith('year');
    },
};
