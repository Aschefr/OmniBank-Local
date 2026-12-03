import {useOutsideChartPointer} from './useOutsideChartPointer';
import {Fragment,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {formatCurrency} from '../common/format';
import {plotScale} from './balancePlot';
import {analyticsCharts as charts} from './charts';

type Month=ReturnType<typeof charts._monthlySeries>[number];
type AmountKey=Exclude<keyof Month,'mk'>;
interface SeriesLabel {key:AmountKey;label:string;color:string}

function Stack({value,transfer,x,width,y,baseClass,transferClass}:{
    value:number;transfer:number;x:number;width:number;y:(n:number)=>number;baseClass:string;transferClass:string;
}) {
    const base=value>0 ? y(value)-2 : y(0);
    const height=Math.max(1,base-y(value+transfer));
    return <>
        {value>0 && <path className={baseClass} d={transfer>0
            ? `M ${x.toFixed(1)} ${y(0).toFixed(1)} V ${y(value).toFixed(1)} H ${(x+width).toFixed(1)} V ${y(0).toFixed(1)} Z`
            : charts._colPath(x,y(value),width,y(0)-y(value))}/>}
        {transfer>0 && <path className={transferClass} d={charts._colPath(x,base-height,width,height)}/>}
    </>;
}

export function MonthlyChart({data}:{data:Parameters<typeof charts._monthlySeries>[0]}) {
    const series=useMemo(()=>charts._monthlySeries(data),[data]);
    const wrap=useRef<HTMLDivElement>(null);
    const tip=useRef<HTMLDivElement>(null);
    const [selected,select]=useState<Month|null>(null);
    const [left,setLeft]=useState(0);
    const [size,setSize]=useState({width:280,height:220});
    const active=selected && series.includes(selected) ? selected : null;
    useLayoutEffect(()=>{
        const host=wrap.current!;
        const measure=()=>{
            const width=Math.max(280,host.clientWidth),height=Math.max(220,host.clientHeight);
            setSize(previous=>previous.width===width && previous.height===height ? previous : {width,height});
        };
        measure();
        if(typeof ResizeObserver==='undefined') return;
        const observer=new ResizeObserver(measure);
        observer.observe(host);
        return ()=>observer.disconnect();
    },[]);
    useOutsideChartPointer(wrap,!!active,()=>select(null));
    useLayoutEffect(()=>{
        if(!active || !tip.current || !wrap.current) return;
        const hit=wrap.current.querySelector('.is-focus .an-hit')!.getBoundingClientRect();
        const rect=wrap.current.getBoundingClientRect();
        const width=tip.current.offsetWidth;
        const rightSide=hit.left+hit.width/2-rect.left>rect.width/2;
        const position=rightSide ? hit.left-rect.left-width-6 : hit.right-rect.left+6;
        setLeft(Math.max(0,Math.min(position,rect.width-width)));
    },[active,size]);

    const flow=series.some(month=>month.tin || month.tout);
    const labels:SeriesLabel[]=[{key:'income',color:'--an-income',label:window.app.getTypeLabel('income')}];
    if(flow) labels.push({key:'tin',color:'--an-transfer-in',label:charts._t('analytics_chart_transfer_in','Transferts reçus')});
    labels.push({key:'expense',color:'--an-expense',label:charts._t('export_kpi_expenses','Dépenses')});
    if(flow) labels.push({key:'tout',color:'--an-transfer-out',label:charts._t('analytics_chart_transfer_out','Transferts envoyés')});
    const {width,height}=size;
    const max=Math.max(0,...series.map(s=>Math.max(s.income+s.tin,s.expense+s.tout)));
    const empty=series.every(s=>!s.income && !s.expense && !s.tin && !s.tout);
    const ticks=charts._niceTicks(max,4);
    const tickLabels=ticks.map(value=>charts._compact(value));
    const view=window.AnalyticsView;
    const padL=Math.ceil(Math.max(...tickLabels.map(label=>view._measureText(label,11))))+10;
    const plotHeight=height-32;
    const slot=(width-padL-4)/Math.max(1,series.length);
    const barWidth=Math.max(3,Math.min(24,(slot-6)/2));
    const y=plotScale(0,ticks[ticks.length-1] || 1,8+plotHeight,8);
    const every=series.length ? Math.max(1,Math.ceil((view._measureText(view.formatShortMonth(series[0].mk),11)+8)/slot)) : 1;
    const net=active ? active.income+active.tin-active.expense-active.tout : 0;
    return <section className="an-chart-card an-card-bars" aria-labelledby="anBarsTitle">
        <header className="an-chart-head">
            <h3 id="anBarsTitle" className="an-chart-title">{flow ? charts._t('analytics_chart_flow','Entrées et sorties par mois') : charts._t('analytics_chart_monthly','Recettes et dépenses par mois')}</h3>
            <div className="an-legend-inline">{labels.map(item=><span key={item.key}><i className="an-swatch" style={{background:`var(${item.color})`}}/>{item.label}</span>)}</div>
        </header>
        <div ref={wrap} className="an-bars-wrap" id="anBarsWrap">
            {empty ? <p className="an-chart-empty">{charts._t('analytics_no_data','Aucune donnée trouvée sur cette période.')}</p> : <>
                <svg className={'an-bars'+(active ? ' has-focus' : '')} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-labelledby="anBarsTitle"
                    onPointerLeave={event=>{if(event.pointerType==='mouse') select(null);}}>
                    <g className="privacy-blur">{ticks.map((value,index)=><Fragment key={value}>
                        <line className="an-grid" x1={padL} x2={width-4} y1={y(value).toFixed(1)} y2={y(value).toFixed(1)}/>
                        <text className="an-axis" x={padL-6} y={(y(value)+4).toFixed(1)} textAnchor="end">{tickLabels[index]}</text>
                    </Fragment>)}</g>
                    <line className="an-baseline" x1={padL} x2={width-4} y1={y(0)} y2={y(0)}/>
                    {series.map((month,i)=>{
                        const cx=padL+slot*i+slot/2;
                        return <g key={month.mk} className={'an-month'+(active===month ? ' is-focus' : '')} data-m={i} role="group" aria-label={charts._monthLong(month.mk)}
                            onPointerEnter={()=>select(month)} onPointerDown={()=>select(month)} tabIndex={0} aria-describedby={active===month ? "anMonthTooltip" : undefined}
                            onFocus={()=>select(month)} onBlur={()=>select(null)} onKeyDown={event=>{if(event.key==='Escape') select(null);}}>
                            <rect className="an-hit" x={(padL+slot*i).toFixed(1)} y={8} width={slot.toFixed(1)} height={plotHeight}/>
                            <Stack value={month.income} transfer={month.tin} x={cx-barWidth-1} width={barWidth} y={y} baseClass="an-bar-income" transferClass="an-bar-tin"/>
                            <Stack value={month.expense} transfer={month.tout} x={cx+1} width={barWidth} y={y} baseClass="an-bar-expense" transferClass="an-bar-tout"/>
                            {i%every===0 && <text className="an-axis" x={cx.toFixed(1)} y={height-6} textAnchor="middle">{view.formatShortMonth(month.mk)}</text>}
                        </g>;
                    })}
                </svg>
                <div ref={tip} className="an-tip" id="anMonthTooltip" role="tooltip" hidden={!active} style={{left}}>{active && <>
                    <div className="an-tip-title">{charts._monthLong(active.mk)}</div>
                    {labels.map(item=><div className="an-tip-row" key={item.key}><i className="an-swatch" style={{background:`var(${item.color})`}}/>{item.label}<b className="privacy-blur">{formatCurrency(active[item.key])}</b></div>)}
                    <div className="an-tip-row an-tip-net">{charts._t('analytics_chart_net','Solde')}<b className="privacy-blur">{net>0 ? '+' : ''}{formatCurrency(net)}</b></div>
                </>}</div>
            </>}
        </div>
    </section>;
}
