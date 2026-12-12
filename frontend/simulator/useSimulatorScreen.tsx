import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import type {SimulatorController} from './SimulatorController';
import type {Dialog} from './SimulatorDialog';
import type {SimulatorScreenProps} from './SimulatorScreen';

export function useSimulatorScreen(store: SimulatorController): SimulatorScreenProps {
    useSyncExternalStore(store.subscribe, store.getRevision);
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const session = useRef(0);
    const scenario = store.scenarios.find(item => item.id === store.activeScenarioId);
    const close = () => { session.current++; setDialog(null); };

    function openScenario(id?: number) {
        const selected = store.scenarios.find(item => item.id === id) ?? null;
        const ticket = ++session.current;
        setDialog({kind: 'scenario', scenario: selected, save: async input => {
            if (await store.saveScenario(input, id) && ticket === session.current) close();
        }});
    }
    function openEvent(event?: NonNullable<typeof scenario>['events'][number]) {
        const ticket = ++session.current;
        const scenarioId = store.activeScenarioId;
        setDialog({kind: 'event', event: event ?? null, accounts: store.accounts,
            today: new Date().toISOString().slice(0, 10), save: async input => {
                if (await store.saveEvent(input, scenarioId, event?.id) && ticket === session.current) close();
            }});
    }
    function openPresets() {
        const ticket = ++session.current;
        setDialog({kind: 'presets', presets: store.presets, org: store._isOrgScenario(store.simulationData),
            lang: store.host.i18n.lang, apply: async id => {
                const result = await store.applyPreset(id);
                if (!result || ticket !== session.current) return;
                if (result.editEvent) openEvent(result.editEvent);
                else close();
            }});
    }
    useEffect(() => {
        store.requestEventDialog = () => openEvent();
        return () => { delete store.requestEventDialog; };
    });
    useEffect(() => () => { session.current++; }, [store]);
    const header: SimulatorScreenProps['header'] = {
        scenarios: store.scenarios, accounts: store.accounts, activeScenarioId: store.activeScenarioId,
        accountId: store.accountId, horizonMonths: store.horizonMonths, simMode: store.simMode, t: store.t,
        onScenarioChange: value => store.onScenarioChange(value), onAccountChange: value => store.onAccountChange(value),
        onHorizonChange: value => store.onHorizonChange(value), setSimMode: mode => store.setSimMode(mode),
        openPresetsModal: openPresets, openNewScenarioModal: () => openScenario(), openEditScenarioModal: openScenario,
        duplicateScenario: id => store.duplicateScenario(id), deleteScenario: id => store.deleteScenario(id),
    };
    const events: SimulatorScreenProps['events'] = {
        scenario, accounts: store.accounts, t: store.t, presets: openPresets, create: () => openScenario(),
        add: () => openEvent(), edit: id => { const event = scenario?.events.find(item => item.id === id); if (event) openEvent(event); },
        remove: id => store.deleteEvent(id), toggle: (id, checked) => store.toggleEvent(id, checked),
    };
    return {
        header, events, data: store.simulationData,
        advanced: {
            lang: store.host.i18n.lang, horizon: store.horizonMonths, level: store.scenarioLevel, adjustment: store.varExpenseAdjustmentPct,
            income: store.incomeMode || 'auto', customIncome: store.customIncomeAmount || 0, inflation: store.inflationRate,
            seasonality: store.seasonalityMode, outliers: store.outlierSensitivity, usualShare: store.usualIncomeShare, detailsOpen: store.host.ProfileStorage.get('sim_adv_details_open') === 'true',
            label: store.getScenarioLabel(store.scenarioLevel), monthLabel: month => store.formatMonthLabel(month),
            setLevel: level => store.setScenarioLevel(level), inputLevel: value => store.onScenarioInput(value),
            inputEffort: value => store.onVarExpenseAdjustmentInput(value), setOutliers: value => store.onOutlierChoice(value),
            setIncome: value => store.onIncomeModeChange(value), setAmount: value => store.onCustomIncomeChange(value),
            setInflation: value => store.onInflationChange(value), setSeasonality: value => store.setSeasonalityMode(value),
            setUsualShare: value => store.setUsualIncomeShare(value),
            setDetails: open => store.onAdvancedDetailsToggle(open), reset: () => store.setSimMode('recommended'),
        },
        sources: { open: store.host.ProfileStorage.get('sim_sources_open') === 'true', toggle: open => store._saveParam('sim_sources_open', open),
            scenarioLabel: level => store.getScenarioLabel(level) },
        advice: { adjustment: store.varExpenseAdjustmentPct, apply: pct => store.applyBreakEvenEffort(pct), reset: () => store.resetEffort() },
        preferencesRevision: store.preferencesRevision,
        tableOpen: store.host.ProfileStorage.get('sim_table_open') === 'true',
        chart: { Chart: store.host.Chart, months: store.simulationData?.monthly_data,
            confidence: (store.simulationData?.variable_expense_stddev ?? 0) > 0, horizon: store.horizonMonths,
            lang: store.host.i18n.lang, monthLabel: store.monthLabel, t: store.t, revision: store.chartRevision, onChart: store.onChart },
        dialog: dialog && {...dialog, t: store.t, close},
        dialogKey: session.current,
        table: { months: store.simulationData?.monthly_data ?? [], monthLabel: month => store.formatMonthLabel(month),
            t: key => store.host.i18n.t(key), tp: (key, params) => store.host.i18n.tp(key, params) },
        saveTableOpen: open => store._saveParam('sim_table_open', open),
    };
}
