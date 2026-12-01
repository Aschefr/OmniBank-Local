import { useEffect, useRef, useState } from 'react';

interface Account { id: number; name: string; color?: string }
export interface AnalyticsProps {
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

function Accounts({ accounts, selectedAccounts, t, actions }: AnalyticsProps) {
    if (accounts.length <= 1) return null;
    const choices = [{ id: null, name: t('analytics_all_accounts'), color: 'var(--accent)' }, ...accounts];
    return choices.map(acc => {
        const all = acc.id === null;
        const color = acc.color || '#3366ff';
        const active = !selectedAccounts || (!all && selectedAccounts.includes(acc.id));
        return <button key={acc.id ?? 'all'} className="account-badge" aria-pressed={active} onClick={() => all ? actions.toggleAllAccounts() : actions.toggleAccount(acc.id)}
            style={{ cursor: 'pointer', fontSize: 12, padding: '4px 12px', background: active ? (all ? color : color + '20') : 'var(--bg-surface)',
                color: active ? (all ? '#fff' : color) : 'var(--text-muted)', border: '1px solid ' + (active ? (all ? color : color + '60') : 'var(--border-color)'), opacity: active || all ? 1 : 0.5 }}>{acc.name}</button>;
    });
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
        <div id="analyticsAccountBar" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}><Accounts {...props} /></div>
        <div id="analyticsContainer" style={{ overflowX: 'auto', display: 'flex', flexDirection: 'column', gap: 28 }}><div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>{t('loading')}</div></div>
    </div>;
}
const dateStyle = { width: 130, height: 28, fontSize: 11, padding: '2px 6px' };
