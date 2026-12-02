import {TrendCards} from './TrendCards';
import {ExpenseBreakdown} from './ExpenseBreakdown';
import {AccountBadges} from './AccountBadges';
import {AnalyticsTable,type TableProps} from './AnalyticsTable';
import type {ReportData} from './report';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Account { id: number; name: string; color?: string }
export type AnalyticsContent = {kind:'empty'} | {kind:'error'; message:string} | {kind:'charts';data:ReportData} | {kind:'tables';tables:TableProps[]};
export interface AnalyticsProps {
    content?:AnalyticsContent;

    mode: string; period: string; reconciled: string; years: string[]; selectedYears: string[] | null;
    accounts: Account[]; selectedAccounts: number[] | null; customAllowed: boolean;
    custom: { enabled: boolean; start: string | null; end: string | null };
    t(key: string): string;
    actions: {
        setDisplayMode(value: string): void; changeFilter(key: string, value: string): void;
        toggleAccount(id: number): void; toggleAllAccounts(): void; showExportModal(): void;
        onYearToggle(year: string, checked: boolean): void; onCustomRangeToggle(checked: boolean): void; onCustomRangeChange(): void;
    };
}
const periods = [['m1','analytics_this_month'],['m3','analytics_rolling_3m'],['m6','analytics_rolling_6m'],['m12','analytics_rolling_12m'],['m24','analytics_rolling_24m'],['m0','analytics_all_history']];
const statuses = [['all','analytics_all_amounts'],['reconciled','analytics_reconciled_only'],['unreconciled','analytics_unreconciled_only']];

function Years({ years, selectedYears, t, actions }: AnalyticsProps) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const outside = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('click', outside);
        return () => document.removeEventListener('click', outside);
    }, [open]);
    return <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
        <button id="analyticsYearsBtn" className="btn btn-secondary toolbar-btn" onClick={() => setOpen(!open)} aria-expanded={open}>{t('analytics_btn_years')}</button>
        <div id="analyticsYearsPopover" className="years-popover print-hide" style={{ display: open ? 'flex' : 'none', position: 'absolute', right: 0, top: 'calc(100% + 5px)', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 12, boxShadow: 'var(--shadow-md)', padding: 12, minWidth: 180, zIndex: 2500, flexDirection: 'column', gap: 8, backdropFilter: 'blur(12px)' }}>
            {years.length ? <><div style={{ fontWeight: 600, fontSize: 12, borderBottom: '1px solid var(--border-color)', paddingBottom: 6, marginBottom: 6, color: 'var(--text-main)' }}>{t('analytics_popover_years_title')}</div>
                {years.map(year => <label key={year} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, color: 'var(--text-main)', userSelect: 'none', margin: '4px 0' }}>
                    <input type="checkbox" className="analytics-year-cb" value={year} checked={!selectedYears || selectedYears.includes(year)} onChange={e => actions.onYearToggle(year, e.currentTarget.checked)} style={{ accentColor: 'var(--accent)', width: 14, height: 14, cursor: 'pointer' }} /><span>{year}</span>
                </label>)}</> : <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{t('analytics_no_data')}</div>}
        </div>
    </div>;
}

function AnalyticsResults({content,t}:Pick<AnalyticsProps,'content'|'t'>) {
    const plots=useRef<HTMLDivElement>(null);
    const host=useRef<HTMLDivElement>(null);
    useLayoutEffect(()=>{
        if (content?.kind==='charts' && window.AnalyticsCharts) {
            window.AnalyticsCharts.render(plots.current!,content.data);
            return ()=>window.AnalyticsCharts?.stop();
        }
        if (content?.kind==='tables') {
            const specs=[...host.current!.querySelectorAll<HTMLElement>('[data-type]')].flatMap(card=>{
                const box=card.querySelector<HTMLElement>('.analytics-table-scroll-container');
                const head=box?.querySelector('thead');
                return box && head ? [{card,box,head,wrapClass:'analytics-table-scroll-container'}] : [];
            });
            return window.FloatingHeaders?.attach(specs);
        }
    },[content]);
    return <div ref={host} key={content?.kind} id="analyticsContainer" style={{overflowX:'auto',display:'flex',flexDirection:'column',gap:28}}>
        {content?.kind==='charts' && <div className="an-charts">
            <ExpenseBreakdown data={content.data}/>
            <div ref={plots} style={{display:'contents'}}/>
            <TrendCards content={content}/>
        </div>}
        {!content && <div style={{textAlign:'center',padding:40,color:'var(--text-muted)'}}>{t('loading')}</div>}
        {content?.kind==='empty' && <p style={{color:'var(--text-muted)',padding:20}}>{t('analytics_no_data')}</p>}
        {content?.kind==='error' && <p style={{color:'var(--color-expense)',padding:20}}>{t('title_error')} : {content.message}</p>}
        {content?.kind==='tables' && content.tables.map(table=><AnalyticsTable key={table.type} {...table}/>)}
    </div>;
}

export function AnalyticsScreen(props: AnalyticsProps) {
    const { actions, t, custom } = props;
    const periodRef = useRef<HTMLSelectElement>(null);
    useEffect(() => { if (periodRef.current) periodRef.current.value = props.period; }, [props.period, props.years]);
    return <div style={{ padding: 0 }}>
        <div className="view-header-bar">
            <div className="view-header-title-group"><h2 className="view-header-title">📊 <span>{t('analytics_title')}</span></h2></div>
            <div className="view-header-toolbar">
                <div className="analytics-mode-toggle" role="group" aria-label={t('analytics_display_mode')}>
                    {['tables','charts'].map(mode => <button type="button" key={mode} data-mode={mode} aria-pressed={props.mode === mode} onClick={() => actions.setDisplayMode(mode)}>{t('analytics_mode_' + mode)}</button>)}
                </div>
                <div id="analyticsPeriodWrapper" className="filter-pill" style={{ display: custom.enabled ? 'none' : undefined }}>
                    <span className="filter-pill-label">📅 <span>{t('budget_label_period')}</span></span>
                    <select ref={periodRef} id="analyticsPeriod" className="filter-pill-select" disabled={custom.enabled} style={{ minWidth: 140 }} onChange={e => actions.changeFilter('period', e.currentTarget.value)}>
                        {periods.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
                        <option disabled>{t('analytics_years_separator')}</option>
                        {props.years.map(year => <option key={year} value={'y' + year}>{t('label_year').replace('{year}', year)}</option>)}
                    </select>
                </div>
                <div className="filter-pill"><span className="filter-pill-label">🔒 <span>{t('col_status')}</span></span>
                    <select id="analyticsReconciled" className="filter-pill-select" style={{ minWidth: 140 }} value={props.reconciled} onChange={e => actions.changeFilter('reconciled', e.currentTarget.value)}>
                        {statuses.map(([value,key]) => <option key={value} value={value}>{t(key)}</option>)}
                    </select>
                </div>
                <Years {...props} />
                <button className="btn btn-secondary toolbar-btn" onClick={() => actions.showExportModal()} title={t('tooltip_export_pdf')}>{t('btn_export_pdf')}</button>
                <div id="analyticsCustomRangeWrapper" className="filter-pill" style={{ display: props.customAllowed ? 'flex' : 'none' }}>
                    <label className="filter-pill-toggle"><span>{t('analytics_custom_range_toggle')}</span><span className="toggle-switch">
                        <input type="checkbox" id="analyticsCustomRangeToggle" checked={custom.enabled} onChange={e => actions.onCustomRangeToggle(e.currentTarget.checked)} /><span className="slider" /></span></label>
                    <div id="analyticsCustomRangeInputs" style={{ display: custom.enabled ? 'flex' : 'none', alignItems: 'center', gap: 4, marginLeft: 6 }}>
                        <input key={'start' + custom.start} type="date" id="analyticsCustomStart" className="inline-input" defaultValue={custom.start ?? ''} style={dateStyle} onChange={() => actions.onCustomRangeChange()} />
                        <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>→</span>
                        <input key={'end' + custom.end} type="date" id="analyticsCustomEnd" className="inline-input" defaultValue={custom.end ?? ''} style={dateStyle} onChange={() => actions.onCustomRangeChange()} />
                    </div>
                </div>
            </div>
        </div>
        <div id="analyticsAccountBar" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}><AccountBadges accounts={props.accounts} selectedAccounts={props.selectedAccounts} allLabel={t('analytics_all_accounts')}
            toggle={id => id === null ? actions.toggleAllAccounts() : actions.toggleAccount(id)}/></div>
        <AnalyticsResults content={props.content} t={t}/>
    </div>;
}
const dateStyle = { width: 130, height: 28, fontSize: 11, padding: '2px 6px' };
