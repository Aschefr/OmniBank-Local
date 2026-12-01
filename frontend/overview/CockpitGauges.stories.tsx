import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { cockpitGauges } from './cockpitGauges';

function SpendingGauge({spent, planned}: {spent: number; planned: number}) {
    const markup = cockpitGauges._buildGaugeSVG(spent, 'expenses', planned, 'Dépenses prévues', 'planned-purple');
    return <div style={{width:180}} dangerouslySetInnerHTML={{__html:markup}} />;
}
export default {title:'Cockpit/Jauge de dépenses', component:SpendingGauge} satisfies Meta<typeof SpendingGauge>;

export const UpcomingExpenses: StoryObj<typeof SpendingGauge> = {
    args: {spent: 30, planned: 60},
    play: async ({canvasElement}) => {
        await expect(canvasElement.querySelector('#cockpitArc_expenses_planned title')).toHaveTextContent('Dépenses prévues');
        await expect(canvasElement.querySelector('#cockpitArc_expenses')).toBeInTheDocument();
    },
};
export const FullySpent: StoryObj<typeof SpendingGauge> = {
    args: {spent: 60, planned: 60},
    play: async ({canvasElement}) => {
        await expect(canvasElement.querySelector('#cockpitArc_expenses_planned')).toBeNull();
        await expect(canvasElement.querySelector('#cockpitArc_expenses')).toBeInTheDocument();
    },
};
