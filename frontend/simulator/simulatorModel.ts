import type { Chart } from 'chart.js';
import type { SimulatorScreenProps } from './SimulatorScreen';
import type { EventInput, Preset, ScenarioInput } from './SimulatorDialog';
import type { SimulationEvent } from './ScenarioEvents';
import type { ForecastMonth } from './MonthlyTable';
import type { BalancePoint } from './trajectoryData';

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

export class SimulatorModel {
    constructor(readonly host: Host) {}
    scenarios: Scenario[] = [];
    activeScenarioId: number | null = null;
    presets: SimulationPreset[] = [];
    horizonMonths = 36;
    accountId: number | null = null;
    accounts: Account[] = [];
    simulationData: Simulation | null = null;
    chart: Chart<'line'> | null = null;
    isLoading = false;
    simMode: 'recommended' | 'advanced' = 'recommended';
    incomeMode = 'historical_n1';
    customIncomeAmount: number | null = null;
    inflationRate = 0;
    varExpenseAdjustmentPct = 0;
    scenarioLevel = 0;
    outlierSensitivity = 2;
    seasonalityMode = 'disabled';
    usualIncomeShare = 0.5;
    private _configSyncTimer?: number;
    private _pendingConfigUpdates: Config = {};
    private _isSimulating = false;
    private _simNeedsRerun = false;
    private _simSeq = 0;
    preferencesRevision = 0;
    chartRevision = 0;
    readonly onChart = (chart: Chart<'line'> | null) => { this.chart = chart; };
    readonly t = (key: string) => this.host.i18n.t(key);
    readonly monthLabel = (month: string) => this.formatMonthLabel(month);
    private revision = 0;
    readonly getRevision = () => this.revision;
    private readonly listeners = new Set<() => void>();

    readonly subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };

    refreshScreen() {
        this.revision++;
        this.listeners.forEach(listener => listener());
    }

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
        this.preferencesRevision++;
        this.host.ProfileStorage.set('sim_table_open', getSetting('sim_table_open', 'false') === 'true');
        this.host.ProfileStorage.set('sim_sources_open', getSetting('sim_sources_open', 'false') === 'true');
        this.host.ProfileStorage.set('sim_adv_details_open', getSetting('sim_adv_details_open', 'false') === 'true');

        // SWR : Rendu instantané si une simulation est déjà en mémoire de session (0 ms)
        if (this.simulationData) this.refreshScreen();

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
            this.refreshScreen();
        }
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
                usual_income_share: this.usualIncomeShare,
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

    formatMonthLabel(monthStr: string) {
        if (!monthStr || !monthStr.includes('-')) return monthStr || '';
        const [y, m] = monthStr.split('-').map(Number);
        const dateObj = new Date(y, m - 1, 1);
        const isEn = this.host.i18n && this.host.i18n.lang === 'en';
        const monthName = dateObj.toLocaleDateString(isEn ? 'en-US' : 'fr-FR', { month: 'long' });
        const capitalized = monthName.charAt(0).toUpperCase() + monthName.slice(1);
        return `${capitalized} ${y}`;
    }

    renderChart() {
        this.chartRevision++;
        this.refreshScreen();
    }

    // ── Handlers & Live Update ──
    _isOrgScenario(data: Simulation | null) {
        // Le profil d'abord : uncertain_income_year n'est renseigné qu'en mode recommandé
        if (String(window.app?.config?.enable_org_mode) === 'true') return true;
        return !!(data && data.scenario && data.scenario.uncertain_income_year !== null && data.scenario.uncertain_income_year !== undefined);
    }

    getScenarioLabel(level: number) {
        const t = this.host.i18n.t.bind(this.host.i18n);
        if (level < 0) return t('sim_adv_level_favorable');
        if (level === 0) return t('sim_adv_level_recommended');
        if (level >= 1) return t('sim_adv_level_hard');
        return level < 0.5 ? t('sim_adv_level_difficult') : t('sim_adv_level_very_difficult');
    }

    onScenarioInput(val: string) {
        this.scenarioLevel = (parseInt(val) || 0) / 100;
        this.refreshScreen();
        this._onCustomParamTouch();
        this._saveParam('sim_scenario_level', this.scenarioLevel);
        this._triggerLiveSimulation();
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

    async setUsualIncomeShare(value: string) {
        const share = Math.min(1, Math.max(0, parseFloat(value)));
        this.usualIncomeShare = Number.isFinite(share) ? share : 0.5;
        this._onCustomParamTouch();
        this._saveParam('sim_usual_income_share', this.usualIncomeShare);
        await this.runSimulation();
        this.updateLiveSimulationView(true);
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
        const share = parseFloat(setting('usual_income_share', '0.5'));
        this.usualIncomeShare = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0.5;
    }

    async setSimMode(mode: string) {
        const targetMode = (mode === 'advanced' || mode === 'custom') ? 'advanced' : 'recommended';
        if (targetMode === this.simMode) return;
        this.simMode = targetMode;
        this._saveParam('sim_mode', targetMode);

        this.restoreParameters(key => this.host.ProfileStorage.get(key) ?? this.host.app.config[key] ?? null);
        this._batchSaveParams({
            sim_scenario_level: String(this.scenarioLevel), sim_income_mode: this.incomeMode,
            sim_custom_income: this.customIncomeAmount === null ? '' : String(this.customIncomeAmount),
            sim_var_expense_adj: String(this.varExpenseAdjustmentPct), sim_inflation_rate: String(this.inflationRate),
            sim_seasonality_mode: this.seasonalityMode, sim_outlier_sensitivity: String(this.outlierSensitivity),
            sim_usual_income_share: String(this.usualIncomeShare),
        });
        this.refreshScreen();
        await this.runSimulation();
        this.refreshScreen();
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
            sim_custom_outlier_sensitivity: String(this.outlierSensitivity),
            sim_custom_usual_income_share: String(this.usualIncomeShare)
        });
    }

    toggleSection(section: 'table' | 'sources') {
        if (section === 'table') {
            const open = this.host.ProfileStorage.get('sim_table_open') !== 'true';
            this._saveParam('sim_table_open', open);
            this.preferencesRevision++;
            this.refreshScreen();
        } else if (section === 'sources') {
            this._saveParam('sim_sources_open', this.host.ProfileStorage.get('sim_sources_open') !== 'true');
            this.preferencesRevision++;
            this.refreshScreen();
        }
    }

    updateLiveSimulationView(_updateTable = false) {
        this.refreshScreen();
    }

    async onIncomeModeChange(val: string) {
        this.incomeMode = val;
        this._saveParam('sim_income_mode', val);
        if (val === 'custom' && this.customIncomeAmount === null) {
            const defaultAmt = (this.simulationData && this.simulationData.predicted_salary) ? this.simulationData.predicted_salary : 2500;
            this.customIncomeAmount = defaultAmt;
            this._saveParam('sim_custom_income', defaultAmt);
        }
        this._onCustomParamTouch();
        this.refreshScreen();
        await this.runSimulation();
        this.refreshScreen();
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
    }

    async applyBreakEvenEffort(pct: number) {
        // Arrondi au pourcent supérieur (pas de 1%), plafonné à 100%
        const targetPct = Math.min(100, Math.ceil(pct));
        this.varExpenseAdjustmentPct = -(targetPct / 100.0);
        this._onCustomParamTouch();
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
            this.updateLiveSimulationView(true);
        } catch (err) {
            console.error("[SimulatorView] Erreur toggle event:", err);
            this.host.showToast("Erreur lors de l'activation/désactivation de l'événement", "error");
        }
    }

    async saveScenario(input: ScenarioInput, scenarioId?: number) {
        try {
            if (scenarioId !== undefined) {
                await this.host.API.put(`/api/simulator/scenarios/${scenarioId}`, input, { skipMutateEvent: true });
                this.host.showToast(this.host.i18n.t('sim_toast_scenario_updated') || "Scénario mis à jour", "success");
            } else {
                const res = await this.host.API.post<{id: number}>('/api/simulator/scenarios', { ...input, events: [] }, { skipMutateEvent: true });
                this.activeScenarioId = res.id;
                this._saveParam('sim_active_scenario', res.id);
                this.host.showToast(this.host.i18n.t('sim_toast_scenario_created') || "Nouveau scénario créé", "success");
            }
            await this.loadData();
            return true;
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
            const toastMsg = (this.host.i18n.t('sim_toast_preset_applied') || 'Modèle "{name}" appliqué').replace('{name}', pName);
            this.host.showToast(toastMsg, "success");
            await this.loadData();
            const scenario = this.scenarios.find(s => s.id === created.id);
            return {editEvent: preset.edit_after_apply ? scenario?.events[0] : undefined};
        } catch (err) {
            console.error("[SimulatorView] Erreur application preset:", err);
            this.host.showToast("Erreur lors de l'application du modèle", "error");
        }
    }

    async saveEvent(payload: EventInput, scenarioId: number | null, eventId?: number) {
        if (!scenarioId) {
            this.host.showToast("Veuillez d'abord sélectionner ou créer un scénario", "warning");
            return;
        }

        try {
            if (eventId !== undefined) {
                await this.host.API.put(`/api/simulator/events/${eventId}`, payload, { skipMutateEvent: true });
                this.host.showToast(this.host.i18n.t('sim_toast_event_updated') || "Événement mis à jour", "success");
            } else {
                await this.host.API.post<{id: number}>(`/api/simulator/scenarios/${scenarioId}/events`, payload, { skipMutateEvent: true });
                this.host.showToast(this.host.i18n.t('sim_toast_event_added') || "Événement ajouté au scénario", "success");
            }
            await this.loadData();
            return true;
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

}
