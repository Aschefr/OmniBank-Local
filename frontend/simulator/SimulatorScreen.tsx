import { useState } from 'react';
import {useSimulatorScreen} from './useSimulatorScreen';
import type {SimulatorController} from './SimulatorController';
import { AdvancedPanel, type AdvancedProps, type AdvancedData } from './AdvancedPanel';
import { ForecastSources, type SourceData } from './ForecastSources';
import { BreakEvenAdvice, type BreakEvenData, type BreakEvenProps } from './BreakEvenAdvice';
import { SimulatorHeader, type SimulatorHeaderProps } from './SimulatorHeader';
import { ProjectionCards, type Projection } from './ProjectionCards';
import { ScenarioEvents, type ScenarioEventsProps } from './ScenarioEvents';
import { MonthlyTable, type MonthlyTableProps } from './MonthlyTable';
import { SimulatorDialog, type SimulatorDialogProps } from './SimulatorDialog';
import { TrajectoryChart, type TrajectoryChartProps } from './TrajectoryChart';
import {LineIcon} from '../layout/LineIcon';

export interface SimulatorScreenProps {
    header: SimulatorHeaderProps; events: ScenarioEventsProps; data: (Projection & BreakEvenData & SourceData & AdvancedData) | null;
    sources: { open: boolean; toggle(open: boolean): void; scenarioLabel(level: number): string };
    advanced: Omit<AdvancedProps, 'data' | 't'>;
    advice: Pick<BreakEvenProps, 'adjustment' | 'apply' | 'reset'>;
    preferencesRevision?: number; tableOpen: boolean; table: MonthlyTableProps; saveTableOpen(open: boolean): void;
    dialog?: SimulatorDialogProps | null; dialogKey?: number;
    chart?: TrajectoryChartProps;
}

export function ConnectedSimulatorScreen({ store }: { store: SimulatorController }) {
    return <SimulatorScreen {...useSimulatorScreen(store)} />;
}

export function SimulatorScreen({ header, events, data, advice, advanced, sources, preferencesRevision, tableOpen, table, saveTableOpen, dialog, dialogKey, chart }: SimulatorScreenProps) {
    const { t, simMode } = header;
    return <div id="simulatorRoot" className="view-root" style={{ paddingBottom: 40 }}>
        <link rel="stylesheet" href="/static/css/views/simulator.css?v=3" />
        <div className="view-header-bar" id="simHeader"><SimulatorHeader {...header} /></div>
        <div id="simRecommendedStrip" className="sim-card" style={{ display: simMode === 'recommended' ? 'flex' : 'none' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><LineIcon name="target" size={18} className="ico-accent" />
                <div><strong style={{ fontSize: 12, color: 'var(--text-main)' }}>{t('sim_recommended_mode_banner_title')}</strong>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>{t('sim_recommended_mode_banner_desc')}</span></div></div>
            <button type="button" className="btn btn-secondary btn-xs" onClick={() => header.setSimMode('advanced')}>
                <LineIcon name="gear-six" /> <span>{t('sim_btn_switch_advanced')}</span></button>
        </div>
        <div className="sim-card" id="simAdvancedCard" style={{ marginBottom: 16, padding: 0, overflow: 'hidden', display: simMode === 'advanced' ? 'block' : 'none' }}>
            <div id="simAdvancedPanelContainer"><AdvancedPanel key={preferencesRevision} {...advanced} data={data} t={t} /></div>
        </div>
        <div id="simKpiGridContainer"><ProjectionCards data={data} t={t} /></div>
        <div id="simBreakEvenBannerContainer"><BreakEvenAdvice {...advice} data={data} t={t} /></div>
        <div className="sim-main-grid">
            <div className="sim-card sim-chart-card">
                <div className="sim-card-title"><span>{t('sim_chart_title')}</span>
                    {chart?.months?.length ? <div className="sim-chart-legend">{['simulated', 'baseline', ...(data && data.variable_expense_stddev > 0 ? ['confidence'] : [])].map(key =>
                        <span className="sim-chart-key" key={key}><i className={'sim-swatch-' + key} /> <span>{t('sim_chart_legend_' + key)}</span></span>)}</div> : null}
                </div>
                {chart?.months?.length ? <div style={{ flex: 1, position: 'relative', width: '100%', height: 280 }}>
                    <TrajectoryChart {...chart} />
                </div> : <p className="sim-chart-empty">{t('sim_chart_empty')}</p>}
            </div>
            <div className="sim-card sim-events-card"><ScenarioEvents {...events} /></div>
        </div>
        <div id="simTransparencyContainer"><ForecastSources key={preferencesRevision} {...sources} data={data} t={t} /></div>
        <MonthlyFigures key={preferencesRevision} initialOpen={tableOpen} table={table}
            monthCount={data?.monthly_data?.length} saveOpen={saveTableOpen} />
        <div id="simModalsContainer">{dialog && <SimulatorDialog key={dialogKey} {...dialog} />}</div>
    </div>;
}

function MonthlyFigures({ initialOpen, table, monthCount, saveOpen }: {
    initialOpen: boolean;
    table: MonthlyTableProps;
    monthCount?: number;
    saveOpen(open: boolean): void;
}) {
    const [tableOpen, setTableOpen] = useState(initialOpen);
    const { t } = table;
    function toggleTable() {
        const open = !tableOpen;
        setTableOpen(open);
        saveOpen(open);
    }
    return <div className="sim-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="sim-collapsible-header" role="button" tabIndex={0} aria-expanded={tableOpen} onClick={toggleTable}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTable(); } }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ fontSize: 13 }}><LineIcon name="clipboard-text"/></span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-main)' }}>{t('sim_table_toggle')}</span>
                    {monthCount !== undefined && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>({monthCount} {t('sim_months_suffix')})</span>}</div>
                <span className={'sim-collapsible-chevron' + (tableOpen ? ' open' : '')} id="simTableChevron">▸</span>
            </div>
            <div id="simTableBody" className={'sim-collapsible-body' + (tableOpen ? ' open' : '')} style={{ paddingInline: 0 }}>
                <div id="simMonthlyTableContainer" style={{ overflowX: 'auto' }}>{tableOpen && <MonthlyTable {...table} />}</div>
            </div>
        </div>;
}
