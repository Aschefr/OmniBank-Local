import {useRecurrenceHighlight} from './useRecurrenceHighlight';
import {useState,type CSSProperties} from 'react';
import {SegmentPopover} from './SegmentPopover';
import {MobileMoreMenu} from '../layout/MobileMoreMenu';
import { RecurrenceTable, type TableProps } from './RecurrenceTable';
import { RecurrenceTimeline, type TimelineProps } from './RecurrenceTimeline';
import styles from './recurrences.css?inline';
import {LineIcon} from '../layout/LineIcon';

export interface RecurrencesProps {
    t(key: string): string;
    back: boolean;
    year: number;
    duration: string;
    period: string;
    mode: string;
    frequencies: string[];
    timeline?: TimelineProps;
    table?: TableProps;
    /** Nombre de récurrences gardées par un lien du Cockpit (0 : liste complète) */
    focus?: number;
    stats?: { annual: string; monthly: string; count: number; percent: number; reconciled: number; instances: number };
    actions: {
        goBack(): void; openAutomationsModal(): void; changeYear(delta: number): void;
        applyFilter(query: string): void; resetAllFilters(): void; clearFocus(): void; setDurationFilter(value: string): void;
        setPeriodFilter(value: string): void; setViewMode(value: string): void;
    };
}

export function RecurrencesScreen({ t, back, year, duration, period, mode, frequencies, actions, stats, table, timeline, focus = 0 }: RecurrencesProps) {
    const [query,setQuery] = useState('');
    const {host,stickyOffset}=useRecurrenceHighlight();
    const [filtersOpen,setFiltersOpen] = useState(false);
    const activeFilters = Number(duration !== 'all') + Number(period !== 'all');
    return <>
        <style>{styles}</style>
        <SegmentPopover/>
        <div className="view-header-bar" style={{ position: 'relative', top: 0, marginTop: 0, paddingTop: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="view-header-title-group"><h2 className="view-header-title"><LineIcon name="repeat" size={20} className="view-title-ico" /> <span>{t('nav_recurrences')}</span></h2>
                {back && <button className="btn btn-secondary toolbar-btn" onClick={() => actions.goBack()} title={t('btn_back')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, height: 34, borderRadius: 8, padding: '0 12px', fontWeight: 600 }}><LineIcon name="caret-left"/> <span>{t('btn_back')}</span></button>}
                <MobileMoreMenu label={t('label_more_actions')} items={[{label: t('rec_automations_btn'), icon: 'robot', onSelect: () => actions.openAutomationsModal()}]} />
            </div>
            <div className="rec-header-actions"><button className="btn btn-secondary rec-automations-btn" onClick={() => actions.openAutomationsModal()} title={t('rec_automations_title')} style={{ padding: '7px 14px', borderRadius: 8, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 8 }}><LineIcon name="gear-six"/> <span>{t('rec_automations_btn')}</span></button></div>
        </div>
        <div className={'rec-filter-bar' + (filtersOpen ? ' mobile-filters-open' : '')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 20, flexWrap: 'wrap', background: 'var(--bg-surface)', padding: '12px 20px', borderRadius: 8, border: '1px solid var(--border-color)' }}>
            <div id="recFilterChips" className="rec-filter-chips" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button className={'btn-filter btn-filter-reset' + (duration === 'all' && period === 'all' ? ' active' : '')} onClick={() => actions.resetAllFilters()}>{t('rec_filter_all')}</button>
                <div className="filter-separator" />
                {['unlimited', 'limited'].map(value => <button key={value} data-filter-duration={value} className={'btn-filter btn-filter-duration' + (duration === value ? ' active' : '')} onClick={() => actions.setDurationFilter(value)}>{t('rec_filter_' + value)}</button>)}
                <div className="filter-separator" />
                {frequencies.map(value => <button key={value} data-filter-period={value} className={'btn-filter btn-filter-period' + (period === value ? ' active' : '')} onClick={() => actions.setPeriodFilter(value)}>{t('rec_' + value) || value}</button>)}
            </div>
            <div className="rec-search-wrapper" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div className={'rec-search-box' + (query ? ' has-query' : '')}>
                    <span className="rec-search-icon" aria-hidden="true"><LineIcon name="magnifying-glass" /></span>
                    <input id="recurrenceSearch" className="inline-input rec-search-input" aria-label={t('ph_search_recurrence')} placeholder={t('ph_search_recurrence')} value={query} onChange={event => { setQuery(event.currentTarget.value); actions.applyFilter(event.currentTarget.value); }} />
                    {query && <button type="button" className="rec-search-clear" aria-label={t('btn_clear')} onClick={() => { setQuery(''); actions.applyFilter(''); }}><LineIcon name="x" /></button>}
                </div>
                <button type="button" className="btn btn-secondary rec-filters-toggle" onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen} aria-controls="recFilterChips"><span>{t('label_filters')}</span> <span className="mobile-filters-count" hidden={!activeFilters}>{activeFilters}</span></button>
                <div className="rec-view-toggle" style={{ display: 'flex', background: 'var(--bg-base)', padding: 3, borderRadius: 8, border: '1px solid var(--border-color)' }}>
                    {(['table','timeline'] as const).map(value => <button key={value} id={value === 'table' ? 'viewModeTable' : 'viewModeTimeline'} className={'btn-view-toggle' + (mode === value ? ' active' : '')} onClick={() => actions.setViewMode(value)}>
                        <LineIcon name={value === 'table' ? 'list-bullets' : 'calendar-blank'} /> <span>{t('rec_view_' + value)}</span>
                    </button>)}
                </div>
            </div>
        </div>
        <div className="recurrences-main-card" style={{ background: 'var(--bg-surface)', padding: 24, borderRadius: 10, marginTop: 20, border: '1px solid var(--border-color)', boxShadow: 'var(--shadow-sm)' }}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
                <button className="btn btn-secondary rec-year-button" onClick={() => actions.changeYear(-1)}>&lt;</button>
                <h3 id="recYearDisplay" style={{ margin: 0, width: 100, textAlign: 'center', fontSize: 26, fontWeight: 700, color: 'var(--text-main)' }}>{year}</h3>
                <button className="btn btn-secondary rec-year-button" onClick={() => actions.changeYear(1)}>&gt;</button>
            </div>
            <div id="recurrenceStatsGrid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 28 }}>
                {stats && [
                    ['rec_stat_total_annual', stats.annual], ['rec_stat_monthly_average', stats.monthly],
                    ['rec_stat_active_count', stats.count], ['rec_stat_reconciliation', <>{stats.percent}% <span>({stats.reconciled}/{stats.instances})</span></>],
                ].map(([label, value], i) => <div className="stat-box" key={String(label)}>
                    <span className="stat-label">{t(String(label))}</span><strong className={i < 2 ? 'privacy-blur' : undefined}>{value}</strong>
                </div>)}
            </div>
            {focus > 0 && <div className="rec-focus-bar" role="status">
                <LineIcon name="clock" size={16} /> <span>{t('rec_focus_label').replace('{count}', String(focus))}</span>
                <button type="button" className="btn btn-secondary rec-focus-clear" onClick={() => actions.clearFocus()}>{t('rec_focus_show_all')}</button>
            </div>}
            <div ref={host} id="recurrencesTableContainer" style={{ marginTop: 20, position: 'relative', '--sticky-offset':stickyOffset+'px' } as CSSProperties}>{timeline ? <RecurrenceTimeline {...timeline} /> : table ? <RecurrenceTable {...table} /> : stats && <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', fontSize: 16 }}>{t('msg_no_recurrences_configured_year').replace('{year}', String(year))}</div>}</div>
        </div>
    </>;
}
