import {useLayoutEffect, useRef, useState} from 'react';
import {analyticsTrends as trends} from './trends';
import type {Rhythm} from './balancePlot';
import {formatCurrency} from '../common/format';

const units = [
    ['month', 'Mois', 1, '/ mois'],
    ['week', 'Semaine', 52/12, '/ sem.'],
    ['day', 'Jour', 365.25/12, '/ jour'],
    ['hour', 'Heure', (365.25*24)/12, '/ heure'],
] as const;
type Unit = typeof units[number][0];

export function RhythmCard({rhythm}: {rhythm: Rhythm | null}) {
    const [granularity, setGranularity] = useState(() => trends._granularity());
    const unit = units.find(([name]) => name === granularity) ?? units[0];
    const label = trends._t('unit_per_' + unit[0], unit[3]);
    const tiles = [
        ['Income', 'income', 'Revenus', rhythm?.income],
        ['Fixed', 'fixed', 'Dépenses fixes', rhythm?.fixed],
        ['Var', 'var', 'Dépenses variables', rhythm?.variable],
        ['Net', 'net', 'Solde net', rhythm && rhythm.income-rhythm.fixed-rhythm.variable],
    ] as const;
    function choose(next: Unit) {
        trends._set('analytics_rhythm_granularity',next);
        setGranularity(next);
    }
    return <section className="an-chart-card an-card-rhythm" aria-labelledby="anRhythmTitle">
        <header className="an-chart-head an-chart-head-stack"><div className="an-chart-head-row">
            <h3 id="anRhythmTitle" className="an-chart-title">{trends._t('analytics_chart_rhythm','Moyennes et rythme')}</h3>
            <div className="analytics-mode-toggle is-compact" role="group" aria-label={trends._t('overview_granularity_label','Affichage :')}>
                {units.map(([name, fallback]) => <button type="button" key={name} data-gran={name} aria-pressed={name === granularity}
                    onClick={() => choose(name)}>{trends._t('overview_granularity_'+name,fallback)}</button>)}
            </div></div>
            <div className="an-chart-sub" id="anRhythmBasis">{rhythm?.nbDays ? window.i18n.tp('analytics_rhythm_basis',{n:rhythm.nbDays},'Moyennes sur '+rhythm.nbDays+' jours de la période choisie') : ''}</div>
        </header>
        <div className="an-rhythm-grid">{tiles.map(([id,key,fallback,value]) => <div key={id} className="an-rhythm-tile">
            <span className="an-rhythm-label">{trends._t('overview_rhythm_'+key,fallback)}</span>
            <span className="an-rhythm-value privacy-blur" id={'anRhythm'+id}>{value == null ? '—' : <>
                {id === 'Net' && value > 0 ? '+' : ''}{formatCurrency(value/unit[2])} <small>{label}</small>
            </>}</span>
        </div>)}</div>
    </section>;
}

export function TrendCards({content}: {content: Extract<import('./AnalyticsScreen').AnalyticsContent,{kind:'charts'}>}) {
    const balanceWrap=useRef<HTMLDivElement>(null);
    const [result,setResult] = useState<Awaited<ReturnType<typeof trends.load>>>();
    const [compare,setCompare] = useState(() => trends._compare());
    useLayoutEffect(() => {
        setResult(undefined);
        void trends.load().then(result => { if (result) setResult(result); });
        const wrap=balanceWrap.current!;
        let frame=0;
        const observer=typeof ResizeObserver==='undefined' ? null : new ResizeObserver(()=>{
            cancelAnimationFrame(frame);
            frame=requestAnimationFrame(()=>{
                if (trends._history && Math.abs(Math.floor(wrap.clientWidth)-trends._lastWidth)>4) trends.drawBalance();
            });
        });
        observer?.observe(wrap);
        return () => {
            observer?.disconnect();
            cancelAnimationFrame(frame);
            window.AnalyticsCharts?.stop();
            trends._seq++;
        };
    }, [content]);
    return <><RhythmCard rhythm={result?.rhythm ?? null}/>
        <section className="an-chart-card an-card-balance" aria-labelledby="anBalanceTitle">
            <header className="an-chart-head an-chart-head-stack"><div className="an-chart-head-row">
                <h3 id="anBalanceTitle" className="an-chart-title">{trends._t('analytics_chart_balance','Évolution du solde')}</h3>
                <label className="an-compare-toggle" id="anCompareWrap" hidden={result && !result.canCompare}>
                    <span>{trends._t('analytics_chart_compare_years','Comparer aux années précédentes')}</span>
                    <span className="toggle-switch"><input type="checkbox" id="anCompareCheck" checked={compare} onChange={event => {
                        const checked = event.currentTarget.checked;
                        setCompare(checked);
                        trends._set('analytics_balance_compare', checked ? '1' : '0');
                        trends.drawBalance();
                    }}/><span className="slider"/></span>
                </label></div>
                <div className="an-chart-sub" id="anBalanceScope"/><div className="an-legend-inline" id="anBalanceLegend"/>
            </header>
            <div ref={balanceWrap} className="an-bars-wrap" id="anBalanceWrap"><p className="an-chart-empty">⏳</p></div><div id="anBalanceTable"/>
        </section>
    </>;
}
