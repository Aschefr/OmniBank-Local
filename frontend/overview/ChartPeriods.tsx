interface Period {key: string; label: string}
export interface ChartPeriodProps {periods: Period[]; selected: string; select(key: string): void}

export function ChartPeriods({periods, selected, select}: ChartPeriodProps) {
    return <>{periods.map(({key, label}) =>
        <button key={key} type="button" data-period={key} aria-pressed={key === selected}
            className={'cockpit-sheet-period-btn' + (key === selected ? ' active' : '')}
            onClick={event => {event.stopPropagation(); select(key);}}>{label}</button>
    )}</>;
}
