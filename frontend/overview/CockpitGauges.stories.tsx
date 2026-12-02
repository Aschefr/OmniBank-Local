import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { AnalogGauge, DonutGauge } from './GaugeGraphics';

function SpendingGauge({ spent, planned }: { spent: number; planned: number }) {
    return <div style={{ width: 180 }}><DonutGauge id="expenses" percent={spent} planned={planned} tooltip="Dépenses prévues" variant="planned-purple" /></div>;
}
export default { title: 'Cockpit/Jauge de dépenses', component: SpendingGauge } satisfies Meta<typeof SpendingGauge>;

export const UpcomingExpenses: StoryObj<typeof SpendingGauge> = {
    args: { spent: 30, planned: 60 },
    play: async ({ canvasElement }) => {
        await expect(canvasElement.querySelector('#cockpitArc_expenses_planned title')).toHaveTextContent('Dépenses prévues');
        await expect(canvasElement.querySelector('#cockpitArc_expenses')).toBeInTheDocument();
    },
};
export const FullySpent: StoryObj<typeof SpendingGauge> = {
    args: { spent: 60, planned: 60 },
    play: async ({ canvasElement }) => {
        await expect(canvasElement.querySelector('#cockpitArc_expenses_planned')).toBeNull();
        await expect(canvasElement.querySelector('#cockpitArc_expenses')).toBeInTheDocument();
    },
};

export const OrganizationRunway: StoryObj = {
    render: () => <AnalogGauge needleAngle={45} labels={{ avg: '6m', zero: '0m', max: '12m', isRunway: true }} />,
    play: async ({ canvasElement }) => {
        const needle = canvasElement.querySelector<SVGGElement>('#cockpitNeedle_cadence');
        await expect(needle?.style.transform).toBe('rotate(45deg)');
        await expect(canvasElement.querySelector('#cockpitRunwayGrad stop')).toHaveAttribute('stop-color', '#ef4444');
    },
};
