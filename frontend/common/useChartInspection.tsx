import {useLayoutEffect, useState, type MouseEvent, type PointerEvent, type RefObject} from 'react';
import type {ActiveDataPoint, Chart, Point} from 'chart.js';
import {getRelativePosition} from 'chart.js/helpers';

interface Inspection {
    chart: Chart<'line'>;
    points: ActiveDataPoint[];
    position: Point;
}

export function useChartInspection(chartRef: RefObject<Chart<'line'> | null>) {
    const [inspection, setInspection] = useState<Inspection | null>(null);

    useLayoutEffect(() => {
        const chart = chartRef.current;
        if (!chart || (inspection && inspection.chart !== chart)) return;
        const points = inspection?.points ?? [];
        const position = inspection?.position ?? {x: 0, y: 0};
        chart.setActiveElements(points);
        chart.tooltip?.setActiveElements(points, position);
        chart.update('none');
    }, [chartRef, inspection]);

    function inspect(event: MouseEvent<HTMLCanvasElement> | PointerEvent<HTMLCanvasElement>) {
        const chart = chartRef.current;
        if (!chart) return;
        const position = getRelativePosition(event.nativeEvent, chart);
        if (!chart.isPointInArea(position)) {
            setInspection(null);
            return;
        }
        const points = chart.getElementsAtEventForMode(event.nativeEvent, 'index', {intersect: false}, false);
        setInspection({chart, position, points: points.map(({datasetIndex, index}) => ({datasetIndex, index}))});
    }

    return {
        onPointerDown: inspect,
        onPointerMove: inspect,
        onClick: inspect,
        onPointerLeave: (event: PointerEvent<HTMLCanvasElement>) => {
            if (event.pointerType !== 'touch') setInspection(null);
        },
        onPointerCancel: () => setInspection(null),
    };
}
