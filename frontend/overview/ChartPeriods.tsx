import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';

interface Period {key: string; label: string}
interface Props {periods: Period[]; selected: string; select(key: string): void}

export function ChartPeriods({periods, selected, select}: Props) {
    return <>{periods.map(({key, label}) =>
        <button key={key} type="button" data-period={key} aria-pressed={key === selected}
            className={'cockpit-sheet-period-btn' + (key === selected ? ' active' : '')}
            onClick={event => {event.stopPropagation(); select(key);}}>{label}</button>
    )}</>;
}

export function renderChartPeriods(host: HTMLElement, periods: Period[], selected: string, select: Props['select']) {
    flushSync(() => containerRoot(host).render(<ChartPeriods periods={periods} selected={selected} select={select}/>));
}
