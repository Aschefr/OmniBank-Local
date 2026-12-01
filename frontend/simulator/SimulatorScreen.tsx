import { AdvancedPanel, type AdvancedProps, type AdvancedData } from './AdvancedPanel';
import { ForecastSources, type SourceData } from './ForecastSources';
import { BreakEvenAdvice, type BreakEvenData, type BreakEvenProps } from './BreakEvenAdvice';
import { SimulatorHeader, type SimulatorHeaderProps } from './SimulatorHeader';
import { ProjectionCards, type Projection } from './ProjectionCards';
import { ScenarioEvents, type ScenarioEventsProps } from './ScenarioEvents';
import { MonthlyTable, type MonthlyTableProps } from './MonthlyTable';

export interface SimulatorScreenProps {
    header: SimulatorHeaderProps; events: ScenarioEventsProps; data: (Projection & BreakEvenData & SourceData & AdvancedData) | null;
    sources: { open: boolean; toggle(): void; scenarioLabel(level: number): string };
    advanced: Omit<AdvancedProps, 'data' | 't'>;
    advice: Pick<BreakEvenProps, 'adjustment' | 'apply' | 'reset'>;
    tableOpen: boolean; table: MonthlyTableProps; toggleTable(): void;
}

export function SimulatorScreen({ header, events, data, advice, advanced, sources, tableOpen, table, toggleTable }: SimulatorScreenProps) {
    const { t, simMode } = header;
    return <div id="simulatorRoot" className="view-root" style={{ paddingBottom: 40 }}>
        <link rel="stylesheet" href="/static/css/views/simulator.css" />
        <div className="view-header-bar" id="simHeader"><SimulatorHeader {...header} /></div>
        <div id="simRecommendedStrip" className="sim-card" style={{ display: simMode === 'recommended' ? 'flex' : 'none' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ fontSize: 16 }}>🎯</span>
                <div><strong style={{ fontSize: 12, color: 'var(--text-main)' }}>{t('sim_recommended_mode_banner_title')}</strong>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>{t('sim_recommended_mode_banner_desc')}</span></div></div>
            <button type="button" className="btn btn-secondary btn-xs" onClick={() => header.setSimMode('advanced')}>
                <span>⚙️</span> <span>{t('sim_btn_switch_advanced')}</span></button>
        </div>
        <div className="sim-card" id="simAdvancedCard" style={{ marginBottom: 16, padding: 0, overflow: 'hidden', display: simMode === 'advanced' ? 'block' : 'none' }}>
            <div id="simAdvancedPanelContainer"><AdvancedPanel {...advanced} data={data} t={t} /></div>
        </div>
        <div id="simKpiGridContainer"><ProjectionCards data={data} t={t} /></div>
        <div id="simBreakEvenBannerContainer"><BreakEvenAdvice {...advice} data={data} t={t} /></div>
        <div className="sim-main-grid">
            <div className="sim-card sim-chart-card">
                <div className="sim-card-title"><span>{t('sim_chart_title')}</span>
                    <div className="sim-chart-legend">{['simulated', 'baseline', ...(data && data.variable_expense_stddev > 0 ? ['confidence'] : [])].map(key =>
                        <span className="sim-chart-key" key={key}><i className={'sim-swatch-' + key} /> <span>{t('sim_chart_legend_' + key)}</span></span>)}</div>
                </div>
                <div style={{ flex: 1, position: 'relative', width: '100%', height: 280 }}><canvas id="simChartCanvas" /></div>
            </div>
            <div className="sim-card sim-events-card"><ScenarioEvents {...events} /></div>
        </div>
        <div id="simTransparencyContainer"><ForecastSources {...sources} data={data} t={t} /></div>
        <div className="sim-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="sim-collapsible-header" role="button" tabIndex={0} aria-expanded={tableOpen} onClick={toggleTable}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTable(); } }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ fontSize: 13 }}>📋</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-main)' }}>{t('sim_table_toggle')}</span>
                    {data?.monthly_data && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>({data.monthly_data.length} {t('sim_months_suffix')})</span>}</div>
                <span className={'sim-collapsible-chevron' + (tableOpen ? ' open' : '')} id="simTableChevron">▸</span>
            </div>
            <div id="simTableBody" className={'sim-collapsible-body' + (tableOpen ? ' open' : '')} style={{ paddingInline: 0 }}>
                <div id="simMonthlyTableContainer" style={{ overflowX: 'auto' }}>{tableOpen && <MonthlyTable {...table} />}</div>
            </div>
        </div>
        <div id="simModalsContainer" />
    </div>;
}
