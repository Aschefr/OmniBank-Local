import {useState} from 'react';
import {renderContainer} from '../containerRoot';
import {BudgetIcon} from './BudgetIcon';
import {t} from './labels';

interface Arrows {previous:string;next:string;size:number;step(delta:number):void;atEnd:boolean;locked?:boolean}
function PeriodArrows({previous,next,size,step,atEnd,locked,children}:Arrows & {children:React.ReactNode}) {
    return <>
        <button type="button" className="bv-icon-btn" aria-label={previous} disabled={locked} onClick={()=>step(-1)}><BudgetIcon name="chevronLeft" size={size}/></button>
        {children}
        <button type="button" className="bv-icon-btn" aria-label={next} disabled={locked || atEnd} onClick={()=>step(1)}><BudgetIcon name="chevronRight" size={size}/></button>
    </>;
}
export interface MonthlyPeriodProps {
    title:string;sub:string;current:boolean;
    custom:{enabled:boolean;start:string|null;end:string|null};
    step(delta:number):void;today():void;toggle(enabled:boolean):void;dates(start:string|null,end:string|null):void;
}
export function MonthlyPeriod({title,sub,current,custom,step,today,toggle,dates}:MonthlyPeriodProps) {
    const [enabled,setEnabled] = useState(custom.enabled);
    const [range,setRange] = useState({start:custom.start,end:custom.end});
    function changeDate(field:'start'|'end',value:string) {
        const updated = {...range,[field]:value || null};
        setRange(updated);
        dates(updated.start,updated.end);
    }
    return <section className="bv-period" aria-label={t('bv_period_label','Période des enveloppes')}>
        <div className="bv-period-nav">
            <PeriodArrows previous={t('bv_period_prev','Période précédente')} next={t('bv_period_next','Période suivante')}
                size={18} step={step} locked={enabled} atEnd={current}>
                <div className="bv-period-label"><strong>{title}</strong>{sub && <span>{sub}</span>}</div>
            </PeriodArrows>
        </div>
        <div className="bv-period-extra">
            {(!current || enabled) && <button type="button" className="btn btn-secondary bv-btn-compact" onClick={today}>{t('btn_today',"Aujourd'hui")}</button>}
            <label className="bv-switch"><input type="checkbox" id="budgetCustomPeriodToggle" checked={enabled}
                onChange={event=>{setEnabled(event.target.checked);toggle(event.target.checked);}}/><span>{t('budget_custom_period','Période personnalisée')}</span></label>
            <div id="budgetCustomPeriodInputs" className="bv-custom-dates" hidden={!enabled}>
                <input type="date" id="budgetCustomStart" className="inline-input" value={range.start || ''} aria-label={t('bv_custom_start','Début')} onChange={event=>changeDate('start',event.target.value)}/>
                <span aria-hidden="true">→</span>
                <input type="date" id="budgetCustomEnd" className="inline-input" value={range.end || ''} aria-label={t('bv_custom_end','Fin')} onChange={event=>changeDate('end',event.target.value)}/>
            </div>
        </div>
    </section>;
}
interface YearProps {year:number;current:boolean;step(delta:number):void}
export function YearNavigation({year,current,step}:YearProps) {
    return <span className="bv-year-nav" onClick={event=>{event.preventDefault();event.stopPropagation();}}>
        <PeriodArrows previous={t('bv_year_prev','Année précédente')} next={t('bv_year_next','Année suivante')}
            size={14} step={step} atEnd={current}><span className="bv-year-label">{year}</span></PeriodArrows>
    </span>;
}
export function renderMonthlyPeriod(host:HTMLElement,props:MonthlyPeriodProps) {
    renderContainer(host,<MonthlyPeriod {...props}/>);
}
export function renderYearNavigation(host:HTMLElement,props:YearProps) {
    renderContainer(host,<YearNavigation {...props}/>);
}
