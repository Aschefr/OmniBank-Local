import {Fragment,useLayoutEffect,useMemo,useRef,useState,type PointerEvent} from 'react';
import {formatCurrency} from '../common/format';
import {balancePath,plotScale,sampledBalance,type BalanceSeries} from './balancePlot';
import {analyticsCharts as charts} from './charts';
import {analyticsTrends as trends} from './trends';
import {useChartSize} from './useChartSize';
import {useOutsideChartPointer} from './useOutsideChartPointer';

function hasBalances(list?:BalanceSeries[]):list is BalanceSeries[] {
    return !!list?.[0]?.points.some(point=>point.balance!==null);
}

function Swatch({series}:{series:BalanceSeries}) {
    return <i className={'an-swatch'+(series.k ? ' is-dashed' : '')} style={{background:series.color}}/>;
}

export function BalanceLegend({list}:{list?:BalanceSeries[]}) {
    return <div className="an-legend-inline" id="anBalanceLegend">{hasBalances(list) && list.length>1 &&
        list.map(series=><span key={series.k}><Swatch series={series}/>{series.label}</span>)}</div>;
}

function BalanceTable({list}:{list:BalanceSeries[]}) {
    const headers=[['analytics_balance_col_period','Période'],['analytics_balance_col_start','Début'],
        ['analytics_balance_col_end','Fin'],['trends_th_variation','Variation'],['trends_th_average','Moyenne']];
    return <div className="an-compare-table-wrap"><table className="an-compare-table">
        <thead><tr>{headers.map(([key,label])=><th scope="col" key={key}>{trends._t(key,label)}</th>)}</tr></thead>
        <tbody>{list.map(series=>{
            const values=series.points.flatMap(point=>point.balance===null ? [] : [point.balance]);
            if(!values.length) return null;
            const first=values[0],last=values[values.length-1],diff=last-first;
            const average=values.reduce((sum,value)=>sum+value,0)/values.length;
            return <tr key={series.k}><th scope="row"><Swatch series={series}/>{series.label}</th>
                {[formatCurrency(first),formatCurrency(last),(diff>0 ? '+' : '')+formatCurrency(diff),formatCurrency(average)].map((value,i)=>
                    <td key={i}><span className="privacy-blur">{value}</span></td>)}</tr>;
        })}</tbody></table></div>;
}

function geometry(list:BalanceSeries[],width:number) {
    const {idx,lo,hi}=sampledBalance(list,trends.MAX_POINTS);
    const ticks=trends._rangeTicks(lo,hi,4);
    const labels=ticks.map(value=>(value<0 ? '−' : '')+charts._compact(Math.abs(value)));
    const view=window.AnalyticsView;
    const pad=Math.ceil(Math.max(...labels.map(label=>view._measureText(label,11))))+10;
    const plotWidth=width-pad-6;
    const x=plotScale(0,idx.length-1,pad,width-6);
    const y=plotScale(ticks[0],ticks[ticks.length-1],216,8);
    const points=list[0].points;
    const starts=idx.flatMap((i,j)=>{
        const month=points[i].date.slice(0,7);
        return j===0 || month!==points[idx[j-1]].date.slice(0,7) ? [{j,month}] : [];
    });
    const labelWidth=view._measureText(view.formatShortMonth(starts[0].month),11)+10;
    const every=Math.max(1,Math.ceil(labelWidth/(plotWidth/starts.length)));
    const months=starts.filter(({j},k)=>k%every===0 && (k===0 || x(j)-labelWidth/2>=x(0)+labelWidth) && x(j)+labelWidth/2<=width)
        .map(({j,month},k)=>({edge:k===0 && x(j)-labelWidth/2<pad-4,j,label:view.formatShortMonth(month)}));
    const paths=list.slice().reverse().map(series=>({series,d:balancePath(series.points,idx,x,y)}));
    return {idx,ticks,labels,pad,plotWidth,x,y,months,paths};
}

function Plot({list}:{list:BalanceSeries[]}) {
    const wrap=useRef<HTMLDivElement>(null), tip=useRef<HTMLDivElement>(null), svg=useRef<SVGSVGElement>(null);
    const {width}=useChartSize(wrap,240);
    const g=useMemo(()=>geometry(list,width),[list,width]);
    const [selection,select]=useState<{series:BalanceSeries[];column:number}|null>(null);
    const [left,setLeft]=useState(0);
    const column=selection?.series===list ? selection.column : null;
    const index=column===null ? null : g.idx[column];
    useOutsideChartPointer(wrap,column!==null,()=>select(null));
    useLayoutEffect(()=>{
        if(column===null || !wrap.current || !svg.current || !tip.current) return;
        const host=wrap.current.getBoundingClientRect(), rect=svg.current.getBoundingClientRect();
        const cx=g.x(column)*rect.width/width+rect.left-host.left;
        const tooltipWidth=tip.current.offsetWidth;
        setLeft(Math.max(0,Math.min(cx>host.width/2 ? cx-tooltipWidth-10 : cx+10,host.width-tooltipWidth)));
    },[column,width,g]);
    function trace(event:PointerEvent<SVGSVGElement>) {
        const rect=event.currentTarget.getBoundingClientRect();
        if(!rect.width) return;
        const px=(event.clientX-rect.left)*width/rect.width;
        const next=Math.max(0,Math.min(g.idx.length-1,Math.round((px-g.pad)/g.plotWidth*(g.idx.length-1))));
        if(next!==column) select({series:list,column:next});
    }
    const cross=column===null ? 0 : g.x(column).toFixed(1);
    return <div ref={wrap} className="an-bars-wrap" id="anBalanceWrap">
        <svg ref={svg} className="an-bars an-balance" width={width} height={240} viewBox={`0 0 ${width} 240`} role="group" aria-labelledby="anBalanceTitle"
            tabIndex={0} aria-describedby={column===null ? undefined : 'anBalanceTooltip'}
            onFocus={()=>select(previous=>previous?.series===list ? previous : {series:list,column:0})} onBlur={()=>select(null)}
            onKeyDown={event=>{
                if(event.key==='Escape') {select(null);return;}
                if(event.key!=='ArrowRight' && event.key!=='ArrowLeft') return;
                event.preventDefault();
                select({series:list,column:Math.min(g.idx.length-1,Math.max(0,(column ?? 0)+(event.key==='ArrowRight' ? 1 : -1)))});
            }}
            onPointerMove={trace} onPointerDown={trace} onPointerLeave={event=>{if(event.pointerType==='mouse') select(null);}}>
            <g className="privacy-blur">{g.ticks.map((value,i)=><Fragment key={i}>
                <line className="an-grid" x1={g.pad} x2={width-6} y1={g.y(value).toFixed(1)} y2={g.y(value).toFixed(1)}/>
                <text className="an-axis" x={g.pad-6} y={(g.y(value)+4).toFixed(1)} textAnchor="end">{g.labels[i]}</text>
            </Fragment>)}</g>
            {g.ticks[0]<0 && g.ticks[g.ticks.length-1]>0 && <line className="an-baseline" x1={g.pad} x2={width-6} y1={g.y(0).toFixed(1)} y2={g.y(0).toFixed(1)}/>}
            <g className="privacy-blur">{g.paths.map(({series,d})=>d && <path key={series.k} className={'an-line '+series.cls} style={{stroke:series.color}} d={d}/>)}</g>
            {g.months.map(({edge,j,label})=><text key={j} className="an-axis" x={(edge ? g.pad : g.x(j)).toFixed(1)} y={234} textAnchor={edge ? 'start' : 'middle'}>{label}</text>)}
            <line className="an-cross" x1={cross} x2={cross} y1={8} y2={216} visibility={column===null ? 'hidden' : 'visible'}/>
            <g className="an-dots">{index!==null && list.map(series=>{
                const balance=series.points[index]?.balance;
                return balance!=null && <circle key={series.k} className="an-dot" cx={cross} cy={g.y(balance).toFixed(1)} r={4} style={{fill:series.color}}/>;
            })}</g>
            <rect className="an-hit" x={g.pad} y={8} width={g.plotWidth} height={208}/>
        </svg>
        <div ref={tip} className="an-tip" id="anBalanceTooltip" role="tooltip" hidden={index===null} style={{left}}>{index!==null && <>
            <div className="an-tip-title">{new Date(list[0].points[index].date+'T00:00:00').toLocaleDateString(charts._lang(),{day:'numeric',month:'long',year:'numeric'})}</div>
            {list.map(series=>{
                const balance=series.points[index]?.balance;
                return balance!=null && <div key={series.k} className="an-tip-row"><i className="an-swatch" style={{background:series.color}}/>
                    {list.length>1 ? series.label : trends._t('analytics_chart_balance_value','Solde')}<b className="privacy-blur">{formatCurrency(balance)}</b></div>;
            })}
        </>}</div>
    </div>;
}

export function BalanceChart({list}:{list?:BalanceSeries[]}) {
    const ready=hasBalances(list);
    return <>{ready ? <Plot list={list}/> : <div className="an-bars-wrap" id="anBalanceWrap"><p className="an-chart-empty">{list ? trends._t('analytics_no_data','Aucune donnée trouvée sur cette période.') : '⏳'}</p></div>}
        <div id="anBalanceTable">{ready && list.length>1 && <BalanceTable list={list}/>}</div></>;
}
