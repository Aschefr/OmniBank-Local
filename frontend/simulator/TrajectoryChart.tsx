import { useEffect, useRef } from 'react';
import type { Chart } from 'chart.js';
import { trajectoryData, type BalancePoint } from './trajectoryData';
import { useChartInspection } from '../common/useChartInspection';
import { trajectoryOptions } from './trajectoryOptions';

export interface TrajectoryChartProps {
    Chart: typeof Chart;
    months?: BalancePoint[];
    confidence: boolean;
    horizon: number;
    lang: string;
    monthLabel(month: string): string;
    t(key: string): string;
    revision: number;
    onChart(chart: Chart<'line'> | null): void;
}

export function TrajectoryChart({ Chart, months, confidence, horizon, lang, monthLabel, t, revision, onChart }: TrajectoryChartProps) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const chart = useRef<Chart<'line'> | null>(null);

    const inspection = useChartInspection(chart);

    useEffect(() => () => {
        chart.current?.destroy();
        chart.current = null;
        onChart(null);
    }, [Chart, confidence, revision, onChart]);

    useEffect(() => {
        if (!canvas.current) return;
        if (!months) {
            if (chart.current) {
                chart.current.destroy();
                chart.current = null;
                onChart(null);
            }
            return;
        }

        const data = trajectoryData(months, confidence, horizon, monthLabel, t);
        const current = chart.current;
        if (current) {
            current.data.labels = data.labels;
            data.datasets.forEach((dataset, index) => Object.assign(current.data.datasets[index], dataset));
            current.update();
        } else {
            chart.current = new Chart(canvas.current, trajectoryOptions(data,
                document.body.classList.contains('theme-dark'), window.innerWidth <= 600));
            onChart(chart.current);
        }
    }, [Chart, months, confidence, horizon, lang, monthLabel, t, revision, onChart]);

    return <canvas {...inspection} id="simChartCanvas" ref={canvas} />;
}
