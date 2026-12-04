import {useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fireEvent, waitFor} from 'storybook/test';
import Chart from 'chart.js/auto';
import {ForecastTracking, type TrackingProps} from '../overview/ForecastTracking';
import {TrajectoryChart} from '../simulator/TrajectoryChart';

const label = (key: string) => key;
const ignoreChart = () => {};
const tracking: TrackingProps = {
    title: 'Tracking', status: 'normal', statusText: 'On track', open: true,
    hint: 'Forecast and actual', exercise: false, note: '',
    chart: {
        locale: 'en-US', date: label,
        data: {available: true, kind: 'period', status: 'normal', period_start: '2026-01-01',
            is_first_day: false, gap: 0, created_on: '2026-01-01', recent_history: true,
            real: [{date: '2026-01-01', balance: 125.75}, {date: '2026-01-02', balance: 152.15}],
            points: [{date: '2026-01-01', balance: 151, tolerance: 5}, {date: '2026-01-02', balance: 160.50, tolerance: 5}],
        },
    },
};
const months = [10.35, -15.75].map((amount, index) => ({
    month: '2026-0' + (index + 1), simulated_end_balance: amount, baseline_end_balance: 90,
    optimistic_end_balance: 100, pessimistic_end_balance: -100,
}));

function Charts({view}: {view: 'overview' | 'simulator'}) {
    const [mounted, setMounted] = useState(true);
    return <>
        <button onClick={() => setMounted(false)}>Leave chart</button>
        <div style={{position: 'relative', width: 450, height: 280}}>
            {mounted && (view === 'overview'
                ? <ForecastTracking model={tracking} t={label}/>
                : <TrajectoryChart Chart={Chart} months={months} confidence={false} horizon={2}
                    lang="en" monthLabel={label} t={label} revision={0} onChart={ignoreChart}/>)}
        </div>
    </>;
}

const meta = {
    title: 'Shared/Chart inspection', component: Charts,
    beforeEach() {
        const previous = Object.getOwnPropertyDescriptor(window, 'Chart');
        Object.defineProperty(window, 'Chart', {configurable: true, value: Chart});
        return () => {
            if (previous) Object.defineProperty(window, 'Chart', previous);
            else Reflect.deleteProperty(window, 'Chart');
        };
    },
} satisfies Meta<typeof Charts>;
export default meta;

const inspect: NonNullable<StoryObj<typeof Charts>['play']> = async ({canvasElement, canvas, args, userEvent}) => {
    const node = canvasElement.querySelector('canvas')!;
    await waitFor(() => expect(Chart.getChart(node)?.width).toBeGreaterThan(0));
    const chart = Chart.getChart(node)!;
    const dataset = args.view === 'overview' ? 3 : 0;
    const tip = () => chart.tooltip?.dataPoints?.find(item => item.datasetIndex === dataset)?.parsed.y;
    function at(index: number, pointerType: 'mouse' | 'touch') {
        const point = chart.getDatasetMeta(dataset).data[index];
        const box = node.getBoundingClientRect();
        return {clientX: box.left + point.x, clientY: box.top + point.y, pointerType};
    }
    await fireEvent.pointerMove(node, at(0, 'mouse'));
    await waitFor(() => expect(tip()).toBe(args.view === 'overview' ? 125.75 : 10.35));
    await fireEvent.pointerOut(node, {pointerType: 'mouse', relatedTarget: canvasElement});
    await waitFor(() => expect(chart.getActiveElements()).toHaveLength(0));
    await fireEvent.pointerDown(node, at(1, 'touch'));
    await waitFor(() => expect(tip()).toBe(args.view === 'overview' ? 152.15 : -15.75));
    await fireEvent.pointerCancel(node, {pointerType: 'touch'});
    await waitFor(() => expect(chart.getActiveElements()).toHaveLength(0));
    await userEvent.click(canvas.getByRole('button', {name: 'Leave chart'}));
    await waitFor(() => expect(Chart.getChart(node)).toBeUndefined());
};
export const ForecastBalances: StoryObj<typeof Charts> = {args: {view: 'overview'}, play: inspect};
export const ProjectedBalances: StoryObj<typeof Charts> = {args: {view: 'simulator'}, play: inspect};
