import {controllerMethods} from '../controllerMethods';
import type {Category} from '../categories/types';
import {calendarMonth, budgetStatusUrl, periods, type Filter} from './periods';
interface Envelope {id: number; name: string; budget_amount?: number; spent?: number; planned?: number}
interface Period {start?: string; end?: string}
type Periods = Partial<Record<Filter,Status | null>>;
interface Status {budgets: Envelope[]; period?: Period | null; statusByType?: Periods}
interface Capacity {savings_overflow?: unknown}
function emptyPeriods(): Periods { return {monthly:null, yearly:null, indefinite:null, custom:null}; }
interface BudgetHost {
    monthlyMonth: string; yearlyYear: number; backToView?: string; ollamaOnline: boolean;
    accounts: {id: number; name: string}[]; catAverages: Record<string,number>;
    renderStatus(): void; renderAccountCheckboxes(): void; renderCatCheckboxes(selected: string[]): void;
    renderSelectedCats?(): void; loadAutopilotSuggestions?(): Promise<void>; updateHeaderSuggestionsButton?(): void;
}
export const budgetCore = controllerMethods<BudgetHost>()({
    budgets: [] as Envelope[],
    categories: [] as Category[],
    statusData: null as Status | null,
    capacityData: null as Capacity | null,
    aiEnabled: false,
    _directEdit: false, // true when modal was opened directly in edit mode (not via detail)
    customPeriod: { enabled: false, start: null as string | null, end: null as string | null }, // custom period with toggle
    selectedCategories: [] as string[], // Persistent state for category selection during edits
    statusByType: emptyPeriods(),
    savingsOverflow: null as Capacity['savings_overflow'] | null,
    // Période des enveloppes mensuelles : cycle de paie (mode personnel) ou mois (mode organisation).
    // 0 = période en cours, -1 = précédente… Renvoyée par le serveur dans periodInfo.
    cycleOffset: 0,
    periodInfo: null as Period | null,

    async init() {
        this.cycleOffset = 0; // chaque visite s'ouvre sur la période en cours
        const now = new Date();
        // Per-type date state from localStorage (or defaults)
        this.monthlyMonth = ProfileStorage.get('budget_monthly_month') || `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
        this.yearlyYear = now.getFullYear(); // comme les cycles : chaque visite s'ouvre sur l'année en cours

        // Restore custom period state for monthly
        const savedEnabled = ProfileStorage.get('budget_custom_enabled') === 'true';
        const savedStart = ProfileStorage.get('budget_custom_start');
        const savedEnd   = ProfileStorage.get('budget_custom_end');
        this.customPeriod = { enabled: savedEnabled, start: savedStart, end: savedEnd };

        // Default custom period dates if enabled but no dates saved
        if (savedEnabled && !savedStart) {
            const {firstDay, endDay} = calendarMonth(now);
            this.customPeriod.start = firstDay;
            this.customPeriod.end = endDay;
        }

        const hasCachedData = Boolean(this.budgets && this.budgets.length > 0 && this.statusByType && this.statusByType.monthly);

        if (hasCachedData) {
            // SWR: Rendu immédiat des données déjà en mémoire de session (0 ms)
            this.renderStatus();
        } else {
            // Per-type status data
            this.statusByType = emptyPeriods();
            this.savingsOverflow = null;

            // Inject initial loading spinner while fetching all budgets/stats on cold load
            const container = document.getElementById('budgetStatusContainer');
            if (container) {
                container.innerHTML = `
                    <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:60px 20px; gap:16px; color:var(--text-muted);">
                        <div style="width:40px; height:40px; border:3px solid rgba(99, 102, 241, 0.15); border-top-color:var(--accent); border-radius:50%; animation: importSpin 0.8s linear infinite;"></div>
                        <span style="font-size:14px; font-weight:600; color:var(--text-main); animation: importPulse 1.8s ease-in-out infinite;" data-i18n="budget_loading">${window.i18n.t('budget_loading') || 'Chargement des budgets...'}</span>
                    </div>
                `;
            }
        }

        await Promise.all([
            this.loadBudgets(),
            this.loadAccounts(),
            this.loadCategories(),
            this.loadAllStatuses(),
            this.loadAutopilotSuggestions ? this.loadAutopilotSuggestions() : Promise.resolve(),
            this.checkAI()
        ]);
        // Re-render once after all data is loaded
        this.renderStatus();

        const backBtn = document.getElementById('btnBudgetsBackToSource');
        if (backBtn) {
            const hasBack = !!this.backToView;
            backBtn.classList.toggle('visible', hasBack);
            backBtn.style.display = hasBack ? 'inline-flex' : 'none';
        }
    },

    // ── Per-type navigation ────────────────────────────────────────────
    stepMonthly(delta: number) {
        // Pas de période future : on ne dépense pas encore dans le prochain cycle
        this.cycleOffset = Math.min(0, (this.cycleOffset || 0) + delta);
        this.loadStatusForType('all');
    },

    goTodayMonthly() {
        this.cycleOffset = 0;
        this.customPeriod.enabled = false;
        ProfileStorage.set('budget_custom_enabled', 'false');
        this.loadStatusForType('all');
    },

    stepYearly(delta: number) {
        this.yearlyYear = Math.min(new Date().getFullYear(), this.yearlyYear + delta);
        this.loadStatusForType('yearly');
    },

    onCustomPeriodToggle(enabled: boolean) {
        this.customPeriod.enabled = enabled;
        ProfileStorage.set('budget_custom_enabled', enabled);
        const inputs = document.querySelector<HTMLInputElement>('#budgetCustomPeriodInputs');
        if (inputs) inputs.toggleAttribute('hidden', !enabled);

        if (enabled && !this.customPeriod.start) {
            const now = new Date();
            const {firstDay, endDay} = calendarMonth(now);
            this.customPeriod.start = firstDay;
            this.customPeriod.end = endDay;
            ProfileStorage.set('budget_custom_start', firstDay);
            ProfileStorage.set('budget_custom_end', endDay);
        }
        this.loadStatusForType('monthly');
    },

    onCustomPeriodChange() {
        const start = document.querySelector<HTMLInputElement>('#budgetCustomStart')?.value || null;
        const end   = document.querySelector<HTMLInputElement>('#budgetCustomEnd')?.value   || null;
        this.customPeriod.start = start;
        this.customPeriod.end = end;
        if (start) ProfileStorage.set('budget_custom_start', start);
        if (end)   ProfileStorage.set('budget_custom_end',   end);
        this.loadStatusForType('monthly');
    },

    async checkAI() {
        try {
            const config = (window.app && window.app.config)
                ? window.app.config
                : await API.get<Record<string,unknown> | {key: string; value: unknown}[]>('/api/config/');
            let aiVal = null;
            if (Array.isArray(config)) {
                aiVal = config.find(c => c.key === 'enable_ai')?.value;
            } else if (config && typeof config === 'object') {
                aiVal = config.enable_ai;
            }
            this.aiEnabled = (aiVal === 'true' || aiVal === true);
            if (window.app && window.app.config) {
                window.app.config.enable_ai = this.aiEnabled ? 'true' : 'false';
            }
            const btn = document.getElementById('budgetAiBtn');
            if (btn) {
                btn.style.display = 'inline-flex';
                if (typeof this.updateHeaderSuggestionsButton === 'function') {
                    this.updateHeaderSuggestionsButton();
                }
            }

            if (this.aiEnabled) {
                fetch('/api/config/ollama/models', { signal: AbortSignal.timeout ? AbortSignal.timeout(2500) : undefined })
                    .then(r => r.ok ? r.json() : { reachable: false })
                    .then(d => { this.ollamaOnline = d.reachable !== false; })
                    .catch(() => { this.ollamaOnline = false; });
            } else {
                this.ollamaOnline = false;
            }
        } catch(e) {
            console.warn('[Budgets] Erreur lors de la vérification de configuration IA:', e);
        }
    },

    async loadBudgets() {
        this.budgets = await API.get('/api/budgets/');
    },

    async loadAccounts() {
        this.accounts = await API.get('/api/stats/accounts');
        this.renderAccountCheckboxes();
    },

    async loadCategories() {
        const accIds = this.getSelectedAccounts();
        const catPromise = (accIds.length > 0 && window.app?.config?.enable_org_mode === 'true')
            ? API.get<Category[]>(`/api/categories/by_accounts?account_ids=${accIds.join(',')}`)
            : API.get<Category[]>('/api/categories/');
        const avgPromise = API.get<Record<string,number>>('/api/categories/averages').catch(() => ({}));

        const [cats, averages] = await Promise.all([catPromise, avgPromise]);
        this.categories = cats;
        this.catAverages = averages;
        this.renderCatCheckboxes(this.selectedCategories);
    },

    getSelectedAccounts() {
        return [...document.querySelectorAll<HTMLInputElement>('input[name="budgetAccount"]:checked')].map(el => parseInt(el.value));
    },

    async onAccountChange(el: HTMLInputElement | null) {
        if (el?.parentElement) {
            const accColor = el.dataset.color || 'var(--accent)';
            el.parentElement.style.borderColor = el.checked ? accColor : 'var(--border-color)';
            const nameSpan = el.parentElement.querySelector<HTMLElement>('div > span');
            if (nameSpan) {
                nameSpan.style.fontWeight = el.checked ? '600' : 'normal';
                nameSpan.style.color = el.checked ? accColor : 'inherit';
            }
        }
        await this.loadCategories();
    },

    getSelectedCats() {
        return [...document.querySelectorAll<HTMLInputElement>('input[name="budgetCat"]:checked')].map(el => el.value);
    },

    toggleCategorySelection(el: HTMLInputElement) {
        el.closest('.bv-cat-opt')?.classList.toggle('is-checked', el.checked);
        const catName = el.value;
        if (el.checked) {
            if (!this.selectedCategories.includes(catName)) {
                this.selectedCategories.push(catName);
            }
        } else {
            this.selectedCategories = this.selectedCategories.filter(c => c !== catName);
        }
        if (typeof this.renderSelectedCats === 'function') this.renderSelectedCats();
    },

    _buildStatusUrl(type: Filter) {
        return budgetStatusUrl(type, this.customPeriod, this.cycleOffset, this.yearlyYear);
    },

    async loadAllStatuses() {
        try {
            const [statusRes, capacity, yearly] = await Promise.all([
                API.get<Status>(this._buildStatusUrl('all')),
                API.get<Capacity>('/api/budgets/capacity'),
                API.get<Status>(this._buildStatusUrl('yearly')),
            ]);

            if (statusRes?.period !== undefined) this.periodInfo = statusRes.period;
            if (statusRes?.statusByType) {
                this.statusByType = statusRes.statusByType;
            } else {
                this.statusByType = { monthly: statusRes, yearly: statusRes, indefinite: statusRes, custom: statusRes };
            }
            // Les enveloppes annuelles suivent l'année choisie, pas celle du cycle affiché
            this.statusByType.yearly = yearly;
            this.capacityData = capacity;
            this.savingsOverflow = capacity?.savings_overflow || null;
            this._mergeStatusData();
            // Single render is handled at the end of init()
        } catch(e) {
            const container = document.getElementById('budgetStatusContainer');
            if (container) {
                container.innerHTML = `<p style="color:#ff5630;">${window.i18n.t('title_error')} : ${escapeHtml(e instanceof Error ? e.message : String(e))}</p>`;
            }
        }
    },

    async loadStatusForType(type: Filter) {
        try {
            const [status, capacity, yearly] = await Promise.all([
                API.get<Status>(this._buildStatusUrl(type)),
                API.get<Capacity>('/api/budgets/capacity'),
                type === 'all' ? API.get<Status>(this._buildStatusUrl('yearly')) : Promise.resolve(null),
            ]);
            // La réponse annuelle ne porte pas de cycle : le cycle affiché ne change pas
            if (type !== 'yearly' && status?.period !== undefined) this.periodInfo = status.period;
            if (type === 'all' && status?.statusByType) {
                this.statusByType = status.statusByType;
                if (yearly) this.statusByType.yearly = yearly;
            } else {
                this.statusByType[type] = status;
            }
            this.capacityData = capacity;
            this.savingsOverflow = capacity?.savings_overflow || null;
            this._mergeStatusData();
            this.renderStatus();
        } catch(e) {
            console.error(`[budget] Échec du chargement de ${type}`, e);
        }
    },

    _mergeStatusData() {
        const allBudgets = [];
        for (const type of periods) {
            const data = this.statusByType[type];
            if (data?.budgets) allBudgets.push(...data.budgets);
        }
        this.statusData = { budgets: allBudgets };
    },

    async loadStatus() {
        await this.loadAllStatuses();
        this.renderStatus();
    },

    async loadSavingsOverflow() {
        if (this.capacityData?.savings_overflow !== undefined) {
            this.savingsOverflow = this.capacityData.savings_overflow;
        } else {
            try {
                const cap = await API.get<Capacity>('/api/budgets/capacity');
                this.savingsOverflow = cap.savings_overflow || null;
            } catch(e) {
                this.savingsOverflow = null;
            }
        }
    }
});
