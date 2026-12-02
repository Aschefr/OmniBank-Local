import type { Chart } from 'chart.js';
import { mountUpdatingScreen } from '../mountUpdatingScreen';
import { SimulatorScreen, type SimulatorScreenProps } from './SimulatorScreen';
import { SimulatorDialog, type Dialog, type EventInput, type Preset, type ScenarioInput, type SimulatorDialogProps } from './SimulatorDialog';
import type { SimulationEvent } from './ScenarioEvents';
import type { ForecastMonth } from './MonthlyTable';
import { trajectoryData, type BalancePoint } from './trajectoryData';

type Config = Record<string, string>;
type Setting = string | number | boolean | null;
type Simulation = NonNullable<SimulatorScreenProps['data']> & { monthly_data: (ForecastMonth & BalancePoint)[] };
interface Account { id: number; name: string; is_closed?: boolean }
interface Scenario extends ScenarioInput { id: number; events: (SimulationEvent & { notes?: string })[] }
interface SimulationPreset extends Preset {
    start_next_month?: boolean; edit_after_apply?: boolean;
    events: (Pick<EventInput, 'event_type' | 'amount' | 'label' | 'notes' | 'duration_months'> &
        { label_en?: string; label_fr?: string; notes_en?: string; notes_fr?: string })[];
}
interface Host {
    app: { config: Config; accounts: Account[]; currentView: string };
    i18n: Pick<SimulatorScreenProps['table'], 't' | 'tp'> & { lang: string };
    ProfileStorage: { get(key: string): string | null; set(key: string, value: Setting): void };
    API: {
        get<T>(url: string): Promise<T>;
        post<T = unknown>(url: string, data: unknown, options?: { skipMutateEvent: boolean }): Promise<T>;
        put(url: string, data: unknown, options?: { skipMutateEvent: boolean }): Promise<unknown>;
        del(url: string, arg: null, headers: undefined, options: { skipMutateEvent: boolean }): Promise<unknown>;
    };
    showToast(message: string, kind: string): void;
    showInlineConfirm(title: string, message: string): Promise<boolean>;
    Chart: typeof Chart;
}

export class SimulatorController {
    constructor(private readonly host: Host) {}
    scenarios: Scenario[] = [];
    activeScenarioId: number | null = null;
    presets: SimulationPreset[] = [];
    horizonMonths = 36;
    accountId: number | null = null;
    accounts: Account[] = [];
    simulationData: Simulation | null = null;
    chart: Chart<'line'> | null = null;
    isLoading = false;
    editingScenario: Scenario | null = null;
    editingEvent: Scenario['events'][number] | null = null;
    simMode: 'recommended' | 'advanced' = 'recommended';
    incomeMode = 'historical_n1';
    customIncomeAmount: number | null = null;
    inflationRate = 0;
    varExpenseAdjustmentPct = 0;
    scenarioLevel = 0;
    outlierSensitivity = 2;
    seasonalityMode = 'disabled';
    private _configSyncTimer?: number;
    private _tableDebounceTimer?: number;
    private _pendingConfigUpdates: Config = {};
    private _tableMonths?: ForecastMonth[];
    private _isSimulating = false;
    private _simNeedsRerun = false;
    private _simSeq = 0;
    private _dialog: { unmount(): void } | null = null;
    private _screen: ReturnType<typeof mountUpdatingScreen<SimulatorScreenProps>> | null = null;

    _saveParam(key: string, val: Setting) {
        this.host.ProfileStorage.set(key, val);
        const strVal = (val !== null && val !== undefined) ? String(val) : '';
        this._queueSyncConfig({ [key]: strVal });
    }

    _batchSaveParams(map: Config) {
        for (const [k, v] of Object.entries(map)) {
            this.host.ProfileStorage.set(k, v);
        }
        this._queueSyncConfig(map);
    }

    _queueSyncConfig(updates: Config) {
        if (!this._pendingConfigUpdates) this._pendingConfigUpdates = {};
        Object.assign(this._pendingConfigUpdates, updates);
        if (this._configSyncTimer) clearTimeout(this._configSyncTimer);
        this._configSyncTimer = window.setTimeout(async () => {
            const payload = { ...this._pendingConfigUpdates };
            this._pendingConfigUpdates = {};
            try {
                await this.host.API.post('/api/config/', payload, { skipMutateEvent: true });
                if (this.host.app && this.host.app.config) {
                    Object.assign(this.host.app.config, payload);
                }
            } catch (err) {
                console.warn('[SimulatorView] Synchronisation de la configuration avec la base SQLite échouée:', err);
            }
        }, 350);
    }

    async init() {
        // Chargement de la configuration serveur (SQLite) pour persistance multi-appareils
        let serverConfig = (this.host.app && this.host.app.config) ? this.host.app.config : null;
        try {
            const freshConfig = await this.host.API.get<Config>('/api/config/');
            if (freshConfig) {
                serverConfig = freshConfig;
                if (this.host.app) this.host.app.config = freshConfig;
            }
        } catch (e) {
            console.warn('[SimulatorView] Récupération config distante impossible, repli local:', e);
        }

        const getSetting = <T extends string | null,>(key: string, fallback: T): string | T => {
            if (serverConfig && serverConfig[key] !== undefined && serverConfig[key] !== null && serverConfig[key] !== '') {
                return serverConfig[key];
            }
            const local = this.host.ProfileStorage.get(key);
            if (local !== null && local !== undefined && local !== '') {
                return local;
            }
            return fallback;
        };

        this.horizonMonths = parseInt(getSetting('sim_horizon', '36')) || 36;
        const savedAcc = getSetting('sim_account', null);
        this.accountId = savedAcc && savedAcc !== 'null' && savedAcc !== '' ? parseInt(savedAcc) : null;
        const savedScId = getSetting('sim_active_scenario', null);
        this.activeScenarioId = savedScId && savedScId !== 'null' && savedScId !== '' ? parseInt(savedScId) : null;
        const rawSimMode = getSetting('sim_mode', 'recommended');
        this.simMode = (rawSimMode === 'advanced' || rawSimMode === 'custom') ? 'advanced' : 'recommended';

        this.restoreParameters(key => getSetting(key, null));
        if (this.simMode === 'recommended' && getSetting('sim_outlier_sensitivity', '4') !== '4') {
            this._batchSaveParams({ sim_outlier_sensitivity: '4' });
        }

        // Synchronisation du ProfileStorage local avec les valeurs résolues
        this.host.ProfileStorage.set('sim_mode', this.simMode);
        this.host.ProfileStorage.set('sim_horizon', this.horizonMonths);
        if (this.accountId !== null) this.host.ProfileStorage.set('sim_account', this.accountId);
        if (this.activeScenarioId !== null) this.host.ProfileStorage.set('sim_active_scenario', this.activeScenarioId);
        this.host.ProfileStorage.set('sim_income_mode', this.incomeMode);
        this.host.ProfileStorage.set('sim_custom_income', this.customIncomeAmount !== null ? this.customIncomeAmount : '');
        this.host.ProfileStorage.set('sim_inflation_rate', this.inflationRate);
        this.host.ProfileStorage.set('sim_var_expense_adj', this.varExpenseAdjustmentPct);
        this.host.ProfileStorage.set('sim_outlier_sensitivity', this.outlierSensitivity);
        this.host.ProfileStorage.set('sim_seasonality_mode', this.seasonalityMode);
        this.host.ProfileStorage.set('sim_scenario_level', this.scenarioLevel);
        this.host.ProfileStorage.set('sim_table_open', getSetting('sim_table_open', 'false') === 'true');
        this.host.ProfileStorage.set('sim_sources_open', getSetting('sim_sources_open', 'false') === 'true');

        // SWR : Rendu instantané si une simulation est déjà en mémoire de session (0 ms)
        if (this.scenarios && this.scenarios.length > 0 && this.simulationData) {
            const root = document.getElementById('simulatorRoot');
            if (root) {
                this.refreshScreen();
                this.updateLiveSimulationView(true);
            }
        }

        await this.loadData();
    }

    async loadData() {
        this.isLoading = true;
        try {
            const [scenariosRes, presetsRes, accountsRes] = await Promise.all([
                this.host.API.get<Scenario[]>('/api/simulator/scenarios'),
                this.host.API.get<SimulationPreset[]>('/api/simulator/presets'),
                (this.host.app && this.host.app.accounts && this.host.app.accounts.length > 0)
                    ? this.host.app.accounts
                    : this.host.API.get<Account[]>('/api/accounts/')
            ]);

            this.scenarios = scenariosRes || [];
            this.presets = presetsRes || [];
            this.accounts = (accountsRes || []).filter(a => !a.is_closed);

            // Auto-select first scenario if saved activeScenarioId doesn't exist
            if (this.scenarios.length > 0) {
                const exists = this.scenarios.some(s => s.id === this.activeScenarioId);
                if (!exists) {
                    this.activeScenarioId = this.scenarios[0].id;
                    this._saveParam('sim_active_scenario', this.activeScenarioId);
                }
            } else {
                this.activeScenarioId = null;
            }

            await this.runSimulation();
        } catch (err) {
            console.error("[SimulatorView] Erreur lors du chargement des données:", err);
            this.host.showToast(this.host.i18n.t('error_loading_data') || "Erreur de chargement", "error");
        } finally {
            this.isLoading = false;
            const root = document.getElementById('simulatorRoot');
            if (root) {
                this.refreshScreen();
                this.updateLiveSimulationView(true);
            } else {
                this.render();
            }
        }
    }

    destroy() {
        this.closeModal();
        clearTimeout(this._tableDebounceTimer);
        this._screen?.unmount();
        this._screen = null;
        if (this.chart) {
            this.chart.destroy();
            this.chart = null;
        }
    }

    headerProps(): SimulatorScreenProps['header'] {
        return {
            scenarios: this.scenarios, accounts: this.accounts, activeScenarioId: this.activeScenarioId,
            accountId: this.accountId, horizonMonths: this.horizonMonths, simMode: this.simMode,
            t: key => this.host.i18n.t(key),
            onScenarioChange: value => this.onScenarioChange(value),
            onAccountChange: value => this.onAccountChange(value),
            onHorizonChange: value => this.onHorizonChange(value),
            setSimMode: mode => this.setSimMode(mode),
            openPresetsModal: () => this.openPresetsModal(),
            openNewScenarioModal: () => this.openNewScenarioModal(),
            duplicateScenario: id => this.duplicateScenario(id),
            openEditScenarioModal: id => this.openEditScenarioModal(id),
            deleteScenario: id => this.deleteScenario(id),
        };
    }

    refreshScreen() {
        this._screen?.update(this.screenProps());
    }

    eventProps(): SimulatorScreenProps['events'] {
        return {
            scenario: this.scenarios.find(s => s.id === this.activeScenarioId),
            accounts: this.accounts, t: key => this.host.i18n.t(key),
            presets: () => this.openPresetsModal(), create: () => this.openNewScenarioModal(),
            add: () => this.openAddEventModal(), edit: id => this.openEditEventModal(id),
            remove: id => this.deleteEvent(id), toggle: (id, checked) => this.toggleEvent(id, checked),
        };
    }

    async runSimulation() {
        this._simSeq = (this._simSeq || 0) + 1;
        const currentSeq = this._simSeq;
        try {
            const payload = {
                scenario_id: this.activeScenarioId,
                horizon_months: this.horizonMonths,
                account_id: this.accountId,
                projection_profile: 'recommended',
                scenario_level: this.simMode === 'advanced' ? (this.scenarioLevel || 0) : 0,
                income_mode: this.incomeMode,
                custom_income_amount: this.customIncomeAmount,
                inflation_rate: this.inflationRate || 0.0,
                variable_expense_adjustment_pct: this.varExpenseAdjustmentPct || 0.0,
                outlier_sensitivity: this.outlierSensitivity || 4,
                seasonality_mode: this.seasonalityMode || 'disabled',
            };
            const result = await this.host.API.post<Simulation>('/api/simulator/run', payload, { skipMutateEvent: true });
            if (this._simSeq === currentSeq) {
                this.simulationData = result;
            }
        } catch (err) {
            if (this._simSeq === currentSeq) {
                console.error("[SimulatorView] Erreur lors de la simulation:", err);
                this.simulationData = null;
            }
        }
    }

    screenProps(): SimulatorScreenProps {
        return {
            header: this.headerProps(), events: this.eventProps(), data: this.simulationData,
            advanced: {
                lang: this.host.i18n.lang, horizon: this.horizonMonths, level: this.scenarioLevel, adjustment: this.varExpenseAdjustmentPct,
                income: this.incomeMode || 'auto', customIncome: this.customIncomeAmount || 0, inflation: this.inflationRate,
                seasonality: this.seasonalityMode, outliers: this.outlierSensitivity, detailsOpen: this.host.ProfileStorage.get('sim_adv_details_open') === 'true',
                label: this.getScenarioLabel(this.scenarioLevel), monthLabel: month => this.formatMonthLabel(month),
                setLevel: level => this.setScenarioLevel(level), inputLevel: value => this.onScenarioInput(value),
                inputEffort: value => this.onVarExpenseAdjustmentInput(value), setOutliers: value => this.onOutlierChoice(value),
                setIncome: value => this.onIncomeModeChange(value), setAmount: value => this.onCustomIncomeChange(value),
                setInflation: value => this.onInflationChange(value), setSeasonality: value => this.setSeasonalityMode(value),
                setDetails: open => this.onAdvancedDetailsToggle(open), reset: () => this.setSimMode('recommended'),
            },
            sources: { open: this.host.ProfileStorage.get('sim_sources_open') === 'true', toggle: () => this.toggleSection('sources'),
                scenarioLabel: level => this.getScenarioLabel(level) },
            advice: { adjustment: this.varExpenseAdjustmentPct, apply: pct => this.applyBreakEvenEffort(pct), reset: () => this.resetEffort() },
            tableOpen: this.host.ProfileStorage.get('sim_table_open') === 'true',
            table: { months: this._tableMonths || [], monthLabel: month => this.formatMonthLabel(month),
                t: key => this.host.i18n.t(key), tp: (key, params) => this.host.i18n.tp(key, params) },
            toggleTable: () => this.toggleSection('table'),
        };
    }

    render() {
        const root = document.getElementById('mainContent');
        if (!root || this.host.app.currentView !== 'simulator') return;
        this.destroy();
        const data = this.simulationData;
        this._tableMonths = data?.monthly_data;
        this._screen = mountUpdatingScreen(root, this.screenProps(), props => <SimulatorScreen {...props} />);
        this.renderChart();
    }

    formatMonthLabel(monthStr: string) {
        if (!monthStr || !monthStr.includes('-')) return monthStr || '';
        const [y, m] = monthStr.split('-').map(Number);
        const dateObj = new Date(y, m - 1, 1);
        const isEn = this.host.i18n && this.host.i18n.lang === 'en';
        const monthName = dateObj.toLocaleDateString(isEn ? 'en-US' : 'fr-FR', { month: 'long' });
        const capitalized = monthName.charAt(0).toUpperCase() + monthName.slice(1);
        return `${capitalized} ${y}`;
    }

    updateMonthlyTable() {
        if (this.host.ProfileStorage.get('sim_table_open') !== 'true') return;
        this._tableMonths = this.simulationData?.monthly_data;
        this.refreshScreen();
    }

    chartData(data: Simulation) {
        return trajectoryData(data.monthly_data, data.variable_expense_stddev > 0,
            this.horizonMonths, month => this.formatMonthLabel(month), key => this.host.i18n.t(key));
    }

    renderChart() {
        const canvas = document.getElementById('simChartCanvas');
        if (!(canvas instanceof HTMLCanvasElement) || !this.simulationData || !this.simulationData.monthly_data) return;

        if (this.chart) {
            this.chart.destroy();
            this.chart = null;
        }

        const isDark = document.body.classList.contains('theme-dark');
        const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.07)';
        const zeroGridColor = isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(0, 0, 0, 0.22)';
        const textColor = isDark ? '#94a3b8' : '#64748b';

        const isMobile = window.innerWidth <= 600;
        const tickFontSize = isMobile ? 10 : 11;

        const ctx = canvas;
        this.chart = new this.host.Chart(ctx, {
            type: 'line',
            data: this.chartData(this.simulationData),
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 250,
                    easing: 'easeOutQuad'
                },
                interaction: {
                    intersect: false,
                    mode: 'index'
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.95)',
                        titleColor: isDark ? '#fff' : '#0f172a',
                        bodyColor: isDark ? '#cbd5e1' : '#334155',
                        borderColor: isDark ? '#334155' : '#e2e8f0',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            label: function(context) {
                                let label = context.dataset.label || '';
                                if (label) label += ': ';
                                if (context.parsed.y === null) return label;
                                label += context.parsed.y.toLocaleString('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' €';
                                return label;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            color: gridColor,
                        },
                        ticks: {
                            color: textColor,
                            font: { size: tickFontSize },
                            maxTicksLimit: isMobile ? 6 : 12,
                            maxRotation: isMobile ? 35 : 0
                        }
                    },
                    y: {
                        grace: '5%',
                        grid: {
                            color: (context) => {
                                if (context.tick && context.tick.value === 0) {
                                    return zeroGridColor;
                                }
                                return gridColor;
                            },
                            lineWidth: (context) => {
                                if (context.tick && context.tick.value === 0) {
                                    return 1.5;
                                }
                                return 1;
                            },
                        },
                        ticks: {
                            color: textColor,
                            font: { size: tickFontSize },
                            maxTicksLimit: isMobile ? 5 : 8,
                            callback: function(value) {
                                if (isMobile && Math.abs(Number(value)) >= 1000) {
                                    return (Number(value) / 1000).toLocaleString('fr-FR', {maximumFractionDigits: 0}) + ' k€';
                                }
                                return value.toLocaleString('fr-FR') + ' €';
                            }
                        }
                    }
                }
            }
        });
    }

    // ── Handlers & Live Update ──
    _isOrgScenario(data: Simulation | null) {
        return !!(data && data.scenario && data.scenario.uncertain_income_year !== null && data.scenario.uncertain_income_year !== undefined);
    }

    getScenarioLabel(level: number) {
        const t = this.host.i18n.t.bind(this.host.i18n);
        if (level < 0) return t('sim_adv_level_favorable');
        if (level === 0) return t('sim_adv_level_recommended');
        if (level >= 1) return t('sim_adv_level_hard');
        return level < 0.5 ? t('sim_adv_level_difficult') : t('sim_adv_level_very_difficult');
    }

    _refreshTableSoon() {
        clearTimeout(this._tableDebounceTimer);
        this._tableDebounceTimer = window.setTimeout(() => this.updateMonthlyTable(), 150);
    }

    onScenarioInput(val: string) {
        this.scenarioLevel = (parseInt(val) || 0) / 100;
        this.refreshScreen();
        this._onCustomParamTouch();
        this._saveParam('sim_scenario_level', this.scenarioLevel);
        this._triggerLiveSimulation();
        this._refreshTableSoon();
    }

    async setScenarioLevel(level: number) {
        this.scenarioLevel = level;
        this._onCustomParamTouch();
        this._saveParam('sim_scenario_level', level);
        this.refreshScreen();
        await this.runSimulation();
        this.updateLiveSimulationView(true);
    }

    async onOutlierChoice(val: string) {
        this.outlierSensitivity = parseInt(val) || 4;
        this._onCustomParamTouch();
        this._saveParam('sim_outlier_sensitivity', this.outlierSensitivity);
        await this.runSimulation();
        this.updateLiveSimulationView(true);
    }

    onAdvancedDetailsToggle(isOpen: boolean) {
        this._saveParam('sim_adv_details_open', isOpen);
    }

    _triggerLiveSimulation() {
        if (!this._isSimulating) {
            this._runLiveSimulationLoop();
        } else {
            this._simNeedsRerun = true;
        }
    }

    async _runLiveSimulationLoop() {
        this._isSimulating = true;
        while (true) {
            this._simNeedsRerun = false;
            await this.runSimulation();
            this.updateLiveSimulationView(false); // Mise à jour instantanée du graphique & KPIs
            if (!this._simNeedsRerun) {
                break;
            }
            await new Promise(r => window.setTimeout(r, 20));
        }
        this._isSimulating = false;
    }

    async setSeasonalityMode(mode: string) {
        this.seasonalityMode = mode === 'historical' ? 'historical' : 'disabled';
        this._onCustomParamTouch();
        this._saveParam('sim_seasonality_mode', this.seasonalityMode);
        await this.runSimulation();
        this.updateLiveSimulationView(true);
    }

    private restoreParameters(read: (key: string) => string | null) {
        // Les anciens profils sans réglages avancés repartent des valeurs conseillées.
        const custom = this.simMode === 'advanced' && !!read('sim_custom_scenario_level');
        const setting = (key: string, fallback: string) => custom ? read('sim_custom_' + key) || fallback : fallback;
        this.scenarioLevel = parseFloat(setting('scenario_level', '0')) || 0;
        const income = setting('income_mode', 'auto');
        this.incomeMode = income === 'historical_n1' ? 'auto' : income;
        const amount = custom ? read('sim_custom_income') : null;
        this.customIncomeAmount = amount && amount !== 'null' ? parseFloat(amount) : null;
        this.varExpenseAdjustmentPct = parseFloat(setting('var_expense_adj', '0')) || 0;
        this.inflationRate = parseFloat(setting('inflation_rate', '0')) || 0;
        this.seasonalityMode = setting('seasonality_mode', 'disabled') === 'historical' ? 'historical' : 'disabled';
        this.outlierSensitivity = parseInt(setting('outlier_sensitivity', '4'), 10) || 4;
    }

    async setSimMode(mode: string) {
        const targetMode = (mode === 'advanced' || mode === 'custom') ? 'advanced' : 'recommended';
        if (targetMode === this.simMode) return;
        this.simMode = targetMode;
        this._saveParam('sim_mode', targetMode);

        this.restoreParameters(key => this.host.ProfileStorage.get(key));
        this._batchSaveParams({
            sim_scenario_level: String(this.scenarioLevel), sim_income_mode: this.incomeMode,
            sim_custom_income: this.customIncomeAmount === null ? '' : String(this.customIncomeAmount),
            sim_var_expense_adj: String(this.varExpenseAdjustmentPct), sim_inflation_rate: String(this.inflationRate),
            sim_seasonality_mode: this.seasonalityMode, sim_outlier_sensitivity: String(this.outlierSensitivity),
        });
        await this.runSimulation();
        this.render();
        this.host.showToast(this.host.i18n.t('sim_toast_mode_' + targetMode + '_activated'), 'info');
    }

    _onCustomParamTouch() {
        if (this.simMode === 'recommended') {
            this.simMode = 'advanced';
            this._saveParam('sim_mode', 'advanced');
            this.refreshScreen();
        }
        this._saveCustomParams();
    }

    _saveCustomParams() {
        this._batchSaveParams({
            sim_custom_scenario_level: String(this.scenarioLevel || 0),
            sim_custom_income_mode: String(this.incomeMode),
            sim_custom_income: this.customIncomeAmount !== null ? String(this.customIncomeAmount) : '',
            sim_custom_var_expense_adj: String(this.varExpenseAdjustmentPct),
            sim_custom_inflation_rate: String(this.inflationRate),
            sim_custom_seasonality_mode: String(this.seasonalityMode),
            sim_custom_outlier_sensitivity: String(this.outlierSensitivity)
        });
    }

    toggleSection(section: 'table' | 'sources') {
        if (section === 'table') {
            const open = this.host.ProfileStorage.get('sim_table_open') !== 'true';
            this._saveParam('sim_table_open', open);
            if (open) this._tableMonths = this.simulationData?.monthly_data;
            this.refreshScreen();
        } else if (section === 'sources') {
            this._saveParam('sim_sources_open', this.host.ProfileStorage.get('sim_sources_open') !== 'true');
            this.refreshScreen();
        }
    }

    updateLiveSimulationView(updateTable = false) {
        const data = this.simulationData;
        if (!data) return;

        // 1. Live Chart morphing with exact data keys
        // Le nombre de courbes dépend des bandes de confiance : s'il change, on reconstruit le graphique
        const hasConfidence = data.variable_expense_stddev > 0;
        const chart = this.chart;
        if (chart && data.monthly_data && chart.data.datasets.length === (hasConfidence ? 4 : 2)) {
            const next = this.chartData(data);
            chart.data.labels = next.labels;
            next.datasets.forEach((dataset, index) => Object.assign(chart.data.datasets[index], dataset));
            chart.update();
        } else {
            this.renderChart();
        }

        // 2. Update KPI container
        if (updateTable) this._tableMonths = data.monthly_data;

        this.refreshScreen();

    }

    async onIncomeModeChange(val: string) {
        this.incomeMode = val;
        this._onCustomParamTouch();
        this._saveParam('sim_income_mode', val);
        if (val === 'custom' && !this.customIncomeAmount) {
            const defaultAmt = (this.simulationData && this.simulationData.predicted_salary) ? this.simulationData.predicted_salary : 2500;
            this.customIncomeAmount = defaultAmt;
            this._saveParam('sim_custom_income', defaultAmt);
        }
        await this.runSimulation();
        this.render();
    }

    async onCustomIncomeChange(val: string) {
        this.customIncomeAmount = parseFloat(val) || 0;
        this._onCustomParamTouch();
        this._saveParam('sim_custom_income', this.customIncomeAmount);
        await this.runSimulation();
        this.updateLiveSimulationView(true);
    }

    async onHorizonChange(val: string) {
        this.horizonMonths = parseInt(val);
        this.refreshScreen();
        this._saveParam('sim_horizon', this.horizonMonths);
        await this.runSimulation();
        this.updateLiveSimulationView(true);
    }

    async onInflationChange(val: string) {
        this.inflationRate = (parseFloat(val) || 0) / 100;
        this._onCustomParamTouch();  // Convert from % to decimal
        this._saveParam('sim_inflation_rate', this.inflationRate);
        await this.runSimulation();
        this.updateLiveSimulationView(true);
    }

    onVarExpenseAdjustmentInput(val: string) {
        this.varExpenseAdjustmentPct = (parseInt(val) || 0) / 100.0;
        this._onCustomParamTouch();
        this.refreshScreen();
        this._saveParam('sim_var_expense_adj', this.varExpenseAdjustmentPct);
        this._triggerLiveSimulation();
        this._refreshTableSoon();
    }

    async applyBreakEvenEffort(pct: number) {
        this._onCustomParamTouch();
        // Arrondi au pourcent supérieur (pas de 1%), plafonné à 100%
        let targetPct = Math.min(100, Math.ceil(pct));
        this.varExpenseAdjustmentPct = -(targetPct / 100.0);
        this._saveParam('sim_var_expense_adj', this.varExpenseAdjustmentPct);
        this.refreshScreen();
        await this.runSimulation();
        this.updateLiveSimulationView(true);
        if (typeof this.host.showToast === 'function') {
            this.host.showToast(`${this.host.i18n.t('sim_btn_apply_break_even').replace('{pct}', String(targetPct))}`, "info");
        }
    }

    async resetEffort() {
        this.varExpenseAdjustmentPct = 0.0;
        this._onCustomParamTouch();
        this._saveParam('sim_var_expense_adj', 0.0);
        this.refreshScreen();
        await this.runSimulation();
        this.updateLiveSimulationView(true);
    }

    async onAccountChange(val: string) {
        this.accountId = val ? parseInt(val) : null;
        this.refreshScreen();
        this._saveParam('sim_account', this.accountId);
        await this.runSimulation();
        this.updateLiveSimulationView(true);
    }

    async onScenarioChange(val: string) {
        this.activeScenarioId = val ? parseInt(val) : null;
        this.refreshScreen();
        this._saveParam('sim_active_scenario', this.activeScenarioId);
        await this.runSimulation();
        this.refreshScreen();
        this.updateLiveSimulationView(true);
    }

    async toggleEvent(eventId: number, isActive: boolean) {
        try {
            await this.host.API.put(`/api/simulator/events/${eventId}`, { is_active: isActive }, { skipMutateEvent: true });
            const scenario = this.scenarios.find(s => s.id === this.activeScenarioId);
            if (scenario && scenario.events) {
                const ev = scenario.events.find(e => e.id === eventId);
                if (ev) ev.is_active = isActive;
            }
            await this.runSimulation();
            this.refreshScreen();
            this.updateLiveSimulationView(true);
        } catch (err) {
            console.error("[SimulatorView] Erreur toggle event:", err);
            this.host.showToast("Erreur lors de l'activation/désactivation de l'événement", "error");
        }
    }

    // ── Scenario CRUD Modals ──
    openNewScenarioModal() {
        this.editingScenario = null;
        this.renderScenarioModal();
    }

    openEditScenarioModal(scenarioId: number) {
        this.editingScenario = this.scenarios.find(s => s.id === scenarioId) ?? null;
        if (this.editingScenario) this.renderScenarioModal();
    }

    showDialog(options: Dialog) {
        this.closeModal();
        const container = document.getElementById('simModalsContainer');
        if (container) this._dialog = mountUpdatingScreen<SimulatorDialogProps>(container, {
            ...options, close: () => this.closeModal(), t: key => this.host.i18n.t(key),
        }, props => <SimulatorDialog {...props} />);
    }

    renderScenarioModal() {
        this.showDialog({ kind: 'scenario', scenario: this.editingScenario, save: input => this.saveScenarioModal(input) });
    }

    async saveScenarioModal(input: ScenarioInput) {
        try {
            if (this.editingScenario) {
                await this.host.API.put(`/api/simulator/scenarios/${this.editingScenario.id}`, input, { skipMutateEvent: true });
                this.host.showToast(this.host.i18n.t('sim_toast_scenario_updated') || "Scénario mis à jour", "success");
            } else {
                const res = await this.host.API.post<{id: number}>('/api/simulator/scenarios', { ...input, events: [] }, { skipMutateEvent: true });
                this.activeScenarioId = res.id;
                this._saveParam('sim_active_scenario', res.id);
                this.host.showToast(this.host.i18n.t('sim_toast_scenario_created') || "Nouveau scénario créé", "success");
            }
            this.closeModal('simScenarioModal');
            await this.loadData();
        } catch (err) {
            console.error("[SimulatorView] Erreur sauvegarde scénario:", err);
            this.host.showToast("Erreur lors de l'enregistrement", "error");
        }
    }

    async deleteScenario(scenarioId: number) {
        if (await this.host.showInlineConfirm(this.host.i18n.t('title_confirmation') || "Confirmation", this.host.i18n.t('sim_confirm_delete_scenario') || "Supprimer définitivement ce scénario et tous ses événements ?")) {
            try {
                await this.host.API.del(`/api/simulator/scenarios/${scenarioId}`, null, undefined, { skipMutateEvent: true });
                this.host.showToast(this.host.i18n.t('sim_toast_scenario_deleted') || "Scénario supprimé", "info");
                if (this.activeScenarioId === scenarioId) {
                    this.activeScenarioId = null;
                    this._saveParam('sim_active_scenario', null);
                }
                await this.loadData();
            } catch (err) {
                console.error("[SimulatorView] Erreur suppression scénario:", err);
                this.host.showToast("Erreur lors de la suppression", "error");
            }
        }
    }

    async duplicateScenario(scenarioId: number) {
        try {
            const res = await this.host.API.post<{id: number}>(`/api/simulator/scenarios/${scenarioId}/duplicate`, {}, { skipMutateEvent: true });
            this.activeScenarioId = res.id;
            this._saveParam('sim_active_scenario', res.id);
            this.host.showToast(this.host.i18n.t('sim_toast_scenario_duplicated') || "Scénario dupliqué", "success");
            await this.loadData();
        } catch (err) {
            console.error("[SimulatorView] Erreur duplication:", err);
            this.host.showToast("Erreur lors de la duplication", "error");
        }
    }

    // ── Presets Modal ──
    openPresetsModal() {
        this.showDialog({ kind: 'presets', presets: this.presets, org: this._isOrgScenario(this.simulationData),
            lang: this.host.i18n.lang, apply: id => this.applyPreset(id) });
    }

    async applyPreset(presetId: string) {
        const preset = this.presets.find(p => p.id === presetId);
        if (!preset) return;

        const isEn = this.host.i18n && this.host.i18n.lang === 'en';
        const todayStr = new Date().toISOString().split('T')[0];
        const pName = isEn ? (preset.name_en || preset.name) : (preset.name_fr || preset.name);
        const pDesc = isEn ? (preset.desc_en || preset.description) : (preset.desc_fr || preset.description);

        const nextMonth = new Date();
        nextMonth.setMonth(nextMonth.getMonth() + 1, 1);
        const pad = (n: number) => String(n).padStart(2, '0');
        const startDate = preset.start_next_month ? `${nextMonth.getFullYear()}-${pad(nextMonth.getMonth() + 1)}-01` : todayStr;

        const eventsPayload = preset.events.map(ev => ({
            label: isEn ? (ev.label_en || ev.label) : (ev.label_fr || ev.label),
            event_type: ev.event_type,
            amount: ev.amount,
            start_date: startDate,
            duration_months: ev.duration_months,
            is_active: true,
            notes: isEn ? (ev.notes_en || ev.notes) : (ev.notes_fr || ev.notes)
        }));

        try {
            const created = await this.host.API.post<{id: number}>('/api/simulator/scenarios', {
                name: pName,
                description: pDesc,
                color: preset.color,
                is_active: true,
                events: eventsPayload
            }, { skipMutateEvent: true });

            this.activeScenarioId = created.id;
            this._saveParam('sim_active_scenario', created.id);
            this.closeModal('simPresetsModal');
            const toastMsg = (this.host.i18n.t('sim_toast_preset_applied') || 'Modèle "{name}" appliqué').replace('{name}', pName);
            this.host.showToast(toastMsg, "success");
            await this.loadData();
            if (preset.edit_after_apply) {
                const scenario = this.scenarios.find(s => s.id === created.id);
                if (scenario && scenario.events && scenario.events[0]) this.openEditEventModal(scenario.events[0].id);
            }
        } catch (err) {
            console.error("[SimulatorView] Erreur application preset:", err);
            this.host.showToast("Erreur lors de l'application du modèle", "error");
        }
    }

    // ── Events CRUD Modal ──
    openAddEventModal() {
        this.editingEvent = null;
        this.renderEventModal();
    }

    openEditEventModal(eventId: number) {
        const scenario = this.scenarios.find(s => s.id === this.activeScenarioId);
        if (!scenario || !scenario.events) return;
        const ev = scenario.events.find(e => e.id === eventId);
        if (!ev) return;
        this.editingEvent = ev;
        this.renderEventModal();
    }

    renderEventModal() {
        this.showDialog({ kind: 'event', event: this.editingEvent, accounts: this.accounts,
            today: new Date().toISOString().slice(0, 10), save: input => this.saveEventModal(input) });
    }

    async saveEventModal(payload: EventInput) {
        if (!this.activeScenarioId) {
            this.host.showToast("Veuillez d'abord sélectionner ou créer un scénario", "warning");
            return;
        }

        try {
            if (this.editingEvent) {
                await this.host.API.put(`/api/simulator/events/${this.editingEvent.id}`, payload, { skipMutateEvent: true });
                this.host.showToast(this.host.i18n.t('sim_toast_event_updated') || "Événement mis à jour", "success");
            } else {
                await this.host.API.post<{id: number}>(`/api/simulator/scenarios/${this.activeScenarioId}/events`, payload, { skipMutateEvent: true });
                this.host.showToast(this.host.i18n.t('sim_toast_event_added') || "Événement ajouté au scénario", "success");
            }
            this.closeModal('simEventModal');
            await this.loadData();
        } catch (err) {
            console.error("[SimulatorView] Erreur sauvegarde événement:", err);
            this.host.showToast("Erreur lors de l'enregistrement de l'événement", "error");
        }
    }

    async deleteEvent(eventId: number) {
        if (await this.host.showInlineConfirm(this.host.i18n.t('title_confirmation') || "Confirmation", this.host.i18n.t('sim_confirm_delete_event') || "Supprimer cet événement simulé ?")) {
            try {
                await this.host.API.del(`/api/simulator/events/${eventId}`, null, undefined, { skipMutateEvent: true });
                this.host.showToast(this.host.i18n.t('sim_toast_event_deleted') || "Événement supprimé", "info");
                await this.loadData();
            } catch (err) {
                console.error("[SimulatorView] Erreur suppression événement:", err);
                this.host.showToast("Erreur lors de la suppression", "error");
            }
        }
    }

    closeModal(modalId?: string) {
        if (modalId && !document.getElementById(modalId)) return;
        this._dialog?.unmount();
        this._dialog = null;
    }
}
