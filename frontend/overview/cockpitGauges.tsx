import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { ReactElement } from 'react';
import { AnalogGauge, DonutGauge, type GaugeLabels } from './GaugeGraphics';

function svgMarkup(element: ReactElement) {
    const host = document.createElement('div');
    const root = createRoot(host);
    try {
        flushSync(() => root.render(element));
        return host.innerHTML;
    } finally { root.unmount(); }
}
export const cockpitGauges = {
    _buildAnalogGaugeSVG(needleAngle: number, id = 'cadence', _colorClass = 'cadence-blue', labels: GaugeLabels | null = null) {
        return svgMarkup(<AnalogGauge needleAngle={needleAngle} id={id} labels={labels} animated={false} />);
    },
    _buildGaugeSVG(percent: number, id: string, plannedPercent: number | null = null, plannedTitle = '', plannedVariant = 'planned-green') {
        return svgMarkup(<DonutGauge percent={percent} id={id} planned={plannedPercent} tooltip={plannedTitle} variant={plannedVariant} animated={false} />);
    },
};
