import {mountForecastCards, mountForecastLoading} from './ForecastCards';
import {controllerMethods} from '../controllerMethods';
import type {cockpitFinances, CockpitStats, MonthlyAverages} from './cockpitFinances';
import type {cockpitGauges} from './cockpitGauges';
import type {LedgerTransaction} from '../transactions/TransactionRow';

interface Installment {id: number; template_id: number; date: string}
interface Installments {items?: Installment[]; count: number; total: number}
interface Stats extends CockpitStats {
    pay_history?: {date:string}[]; anticipated_recurrences?: {amount:number}[];
    late_echeances?: Installments; skip_pending_echeances?: Installments & {ids:number[]};
    budget_summary?: Record<string,{target:number;reconciled_expenses?:number;expenses?:number}>;
}
export interface ForecastMonth {
    month?: string; next_pay_date?: string;
    month_label?: string; period_start?: string; period_end?: string;
    base_variable?: number; base_variable_projected?: number; fixed_charges?: number;
    fixed_expense?: number; income?: number; net_savings?: number;
    optimistic_end_balance?: number; pessimistic_end_balance?: number; projected_end_balance?: number;
    projected_income?: number; projected_net?: number; seasonal_pct?: number;
    start_balance?: number; total_expense?: number; total_expenses?: number;
    variable_allocated?: number; variable_expense?: number; variable_expenses?: number;
}
interface PendingTransaction {
    date_operation?:string; is_coming?:boolean; _excluded?:boolean; is_dismissed?:boolean; is_auto_dismissed?:boolean;
    is_reconciled?:boolean; matched_db_id?:number; raw_amount?:number|string; amount:number|string;
}
export interface Tile {
    icon:string; title:string; value:string; valueClass:string; badge?:string; badgeClass?:string;
    subtitle?:string; rows:{label:string; value:string; valueClass?:string}[]; text?:string;
    actionBtnText?:string; onActionClick?():void;
}
export interface CockpitTileHost {
    _stats:Stats | null; _selectedAccountId:string;
    _transactions:(LedgerTransaction & {is_coming?:boolean|number|string;csv_id?:string})[];
    _cachedMonthlyAverages:MonthlyAverages & {var?:number};
    _accountsMap:Record<string,{balance:number;name:string}>;
    _pendingData?:{matches_by_tx_id?:Record<number,{is_coming?:boolean}>; accounts?:{account_id:number;transactions:PendingTransaction[]}[]};
    _overdueEcheances:Record<string,Installment[]>; _cachedCockpitTileData:Record<string,Tile>;
    _forecastSummary:{next_month?:ForecastMonth; trajectory_3m?:{months:ForecastMonth[]}; cycle_forecast?:ForecastMonth} | null;
    _cockpitGaugeContext:Record<string,number|string|boolean>;
    showCockpitTileInfo(key:string):void; enableAndOpenSimulator():void;
    _getCockpitUnreconciledCount():number; _cockpitApBadgeHtml(opensPopover:boolean):string;
}

function t(key:string, fallback = '') {
    const value = window.i18n.t(key);
    return value && value !== key ? value : fallback;
}

function openForecastSimulator() {
    if (window.OverviewView?.openSimulatorInCockpitMode) {
        window.OverviewView.openSimulatorInCockpitMode();
    } else if (window.app?.loadView) {
        if (typeof ProfileStorage !== 'undefined') ProfileStorage.set('sim_mode', 'recommended');
        window.app.loadView('simulator');
    }
}

export const cockpitTiles = controllerMethods<CockpitTileHost & typeof cockpitFinances & typeof cockpitGauges>()({
    _renderCockpit() {
        const gaugesContainer = document.getElementById('ovCockpitGauges');
        const cardsContainer = document.getElementById('ovCockpitCards');
        if (!gaugesContainer || !cardsContainer) return;

        const stats = this._stats;
        if (!stats) return;

        const tp = (key:string, params:Record<string,number|string>, fallback = '') => (window.i18n.tp ? window.i18n.tp(key, params) : null) || fallback;

        // ── Cycle calculation (Pay-cycle or calendar month) ──
        const today = new Date();
        const todayISO = this._getTodayISO(today);
        let cycleStart, cycleEnd, cycleDayLabel;
        const isOrgMode = window.app?.config?.enable_org_mode === 'true' || window.app?.config?.enable_org_mode === true;

        if (stats.next_pay_date && !isOrgMode) {
            // Cycle basé sur la paye
            cycleEnd = new Date(stats.next_pay_date);
            // Recherche de la date de paie précédente dans pay_history ou décalage d'un mois
            let prevPayDateStr = null;
            if (Array.isArray(stats.pay_history)) {
                for (const p of stats.pay_history) {
                    if (p.date && p.date < stats.next_pay_date && p.date <= todayISO) {
                        prevPayDateStr = p.date;
                        break;
                    }
                }
            }
            if (prevPayDateStr) {
                cycleStart = new Date(prevPayDateStr);
            } else {
                cycleStart = new Date(cycleEnd);
                cycleStart.setDate(cycleStart.getDate() - 30);
            }
        } else {
            // Cycle calendaire (1er → dernier jour du mois)
            cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
            cycleEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        }

        const totalCycleDays = Math.max(1, Math.ceil((cycleEnd.getTime() - cycleStart.getTime()) / (1000 * 60 * 60 * 24)));
        const elapsedDays = Math.max(0, Math.ceil((today.getTime() - cycleStart.getTime()) / (1000 * 60 * 60 * 24)));
        const remainingDays = Math.max(0, totalCycleDays - elapsedDays);

        cycleDayLabel = tp('cockpit_cycle_day', { current: elapsedDays, total: totalCycleDays }, `Jour ${elapsedDays}/${totalCycleDays}`);
        const cycleDetailText = tp('cockpit_cycle_remaining', { days: remainingDays },
            `${remainingDays} jour${remainingDays > 1 ? 's' : ''} restant${remainingDays > 1 ? 's' : ''}`);

        const cycleStartISO = `${cycleStart.getFullYear()}-${String(cycleStart.getMonth() + 1).padStart(2, '0')}-${String(cycleStart.getDate()).padStart(2, '0')}`;
        const cycleEndISO = `${cycleEnd.getFullYear()}-${String(cycleEnd.getMonth() + 1).padStart(2, '0')}-${String(cycleEnd.getDate()).padStart(2, '0')}`;

        // ── Scan des transactions du cycle pour les dépenses fixes/variables ──
        const accIdStr = this._selectedAccountId ? String(this._selectedAccountId) : null;
        let cycleReconciledExpenses = 0;
        let cycleComingExpenses = 0;
        let cyclePlannedExpenses = 0;
        let cycleReconciledVarExpenses = 0;
        // Cadence : dépenses réellement engagées (rapprochées, paiements carte « à venir » et
        // dépenses saisies déjà passées), sans attendre le rapprochement
        let cycleSpentExpenses = 0;
        let cycleSpentVarExpenses = 0;

        const pendingMatches = this._pendingData?.matches_by_tx_id || window.BankSyncView?.pendingMatches || {};
        const matchedTxIds = new Set();
        const skipPendingIds = this._skipPendingIds(stats);

        for (const tx of (this._transactions || [])) {
            if (tx.is_skipped) continue;
            if (skipPendingIds.has(String(tx.id))) continue;
            if (tx.cross_profile_status === 'pending') continue;
            if (!tx.date_operation) continue;
            if (tx.date_operation < cycleStartISO || tx.date_operation > cycleEndISO) continue;

            if (accIdStr) {
                const isFrom = String(tx.from_account_id) === accIdStr;
                const isTo = String(tx.to_account_id) === accIdStr;
                if (!isFrom) continue;
                if (isTo) continue;
            } else {
                if (tx.from_account_id && tx.to_account_id) continue;
                if (tx.type === 'income' || (!tx.type && tx.amount > 0)) continue;
            }

            const amt = Math.abs(parseFloat(String(tx.amount)) || 0);
            if (amt <= 0) continue;

            const isFixed = tx.type === 'expense_fixed' || tx.is_monthly || tx.is_yearly || !!tx.recurrence_id;
            const match = pendingMatches[tx.id];
            if (match) {
                matchedTxIds.add(tx.id);
            }
            const isComing = (match && match.is_coming) ||
                             tx.is_coming === true || tx.is_coming === 1 || tx.is_coming === 'true' ||
                             (tx.csv_id && String(tx.csv_id).startsWith('woob_coming_'));

            if (tx.reconciliation_date || isComing || tx.date_operation <= todayISO) {
                cycleSpentExpenses += amt;
                if (!isFixed) cycleSpentVarExpenses += amt;
            }

            if (tx.reconciliation_date) {
                cycleReconciledExpenses += amt;
                if (!isFixed) {
                    cycleReconciledVarExpenses += amt;
                }
            } else if (isComing) {
                cycleComingExpenses += amt;
            } else {
                cyclePlannedExpenses += amt;
            }
        }

        // Intégrer également les dépenses "À venir" bancaires non encore créées/rattachées en base (ghosts à venir)
        if (this._pendingData?.accounts && Array.isArray(this._pendingData.accounts)) {
            for (const acc of this._pendingData.accounts) {
                if (accIdStr && String(acc.account_id) !== accIdStr) continue;
                for (const g of (acc.transactions || [])) {
                    if (!g.is_coming) continue;
                    if (g._excluded || g.is_dismissed || g.is_auto_dismissed) continue;
                    if (g.is_reconciled && g.matched_db_id && matchedTxIds.has(g.matched_db_id)) continue;

                    const gDate = g.date_operation ? String(g.date_operation).substring(0, 10) : '';
                    if (gDate && (gDate < cycleStartISO || gDate > cycleEndISO)) continue;

                    const rawAmt = parseFloat(String(g.raw_amount !== undefined ? g.raw_amount : g.amount)) || 0;
                    if (rawAmt < 0) {
                        cycleComingExpenses += Math.abs(rawAmt);
                    }
                }
            }
        }

        if (stats.anticipated_recurrences && Array.isArray(stats.anticipated_recurrences)) {
            for (const cand of stats.anticipated_recurrences) {
                const cAmt = Math.abs(parseFloat(String(cand.amount)) || 0);
                if (cAmt > 0) {
                    cyclePlannedExpenses += cAmt;
                }
            }
        }

        // ── Gauge 1: Reste à vivre (% de l'enveloppe initiale du cycle) & Rentrées prévues (Mode Personnel)
        //             OU Trésorerie Nette Disponible & Capacité d'Engagement (Mode Organisation) ──
        let ravLabel = t('cockpit_rav_label', 'Reste à vivre');
        let ravAmount = 0;
        let ravPercent = 0;
        let plannedPercent = 0;
        let ravRef = 0;
        let ravDetailText = '';
        let gaugeTooltip = '';
        let plannedTooltip = '';
        let plannedSubHtml = '';
        let showPlannedArc = false;
        let ravColorClass = 'gauge-green';
        let plannedVariant = 'planned-green';
        let ravProvisionalHtml = '';
        let ravEcheancesHtml = '';

        // Variables Mode Organisation spécifiques
        let orgGrossBalance = this._liquidBalance(stats);
        if (accIdStr && this._accountsMap[this._selectedAccountId]) {
            orgGrossBalance = this._accountsMap[this._selectedAccountId].balance || 0;
        }
        const orgEngagedExpenses = cyclePlannedExpenses + cycleComingExpenses;
        const orgAvailableTreasury = Math.round((orgGrossBalance - orgEngagedExpenses) * 100) / 100;
        const orgPlannedIncome = (stats && stats.unreconciled_income !== undefined) ? stats.unreconciled_income : 0;
        const orgAvailableWithIncome = Math.round((orgAvailableTreasury + orgPlannedIncome) * 100) / 100;

        if (isOrgMode) {
            // ── Mode Organisation : Trésorerie Disponible (Capacité d'Engagement) ──
            ravLabel = t('cockpit_org_treasury_available_label', 'Trésorerie disponible');
            ravAmount = orgAvailableTreasury;
            ravRef = orgGrossBalance;

            if (orgGrossBalance > 0) {
                ravPercent = Math.max(0, Math.min(100, Math.round((orgAvailableTreasury / orgGrossBalance) * 100)));
                plannedPercent = Math.max(0, Math.min(100, Math.round((orgAvailableWithIncome / orgGrossBalance) * 100)));
                ravDetailText = tp('cockpit_org_treasury_detail', { total: formatCurrency(orgGrossBalance) }, `sur ${formatCurrency(orgGrossBalance)} de trésorerie brute`);
            } else {
                ravPercent = 0;
                plannedPercent = 0;
                ravDetailText = t('cockpit_org_treasury_deficit', 'Trésorerie en tension négative');
            }

            if (orgPlannedIncome > 0) {
                plannedTooltip = tp('cockpit_org_treasury_planned_tooltip', {
                    income: formatCurrency(orgPlannedIncome),
                    total: formatCurrency(orgAvailableWithIncome)
                }, `Trésorerie disponible avec rentrées attendues : ${formatCurrency(orgAvailableWithIncome)}`);
                gaugeTooltip = tp('cockpit_org_treasury_tooltip', {
                    available: formatCurrency(orgAvailableTreasury),
                    percent: ravPercent,
                    total: formatCurrency(orgGrossBalance)
                }, `Trésorerie nette disponible : ${formatCurrency(orgAvailableTreasury)} (${ravPercent}%). Solde brut consolidé : ${formatCurrency(orgGrossBalance)}.`);
                const subText = tp('cockpit_org_treasury_planned_income', {
                    income: formatCurrency(orgPlannedIncome),
                    total: formatCurrency(orgAvailableWithIncome)
                }, `+${formatCurrency(orgPlannedIncome)} attendus (→ ${formatCurrency(orgAvailableWithIncome)})`);
                plannedSubHtml = `<div class="cockpit-gauge-planned privacy-blur" title="${plannedTooltip}">${subText}</div>`;
            } else {
                gaugeTooltip = tp('cockpit_org_treasury_tooltip', {
                    available: formatCurrency(orgAvailableTreasury),
                    percent: ravPercent,
                    total: formatCurrency(orgGrossBalance)
                }, `Trésorerie nette disponible : ${formatCurrency(orgAvailableTreasury)} (${ravPercent}%). Solde brut consolidé : ${formatCurrency(orgGrossBalance)}.`);
            }

            showPlannedArc = orgPlannedIncome > 0 && orgAvailableWithIncome > orgAvailableTreasury;
            plannedVariant = orgAvailableWithIncome >= 0 ? 'planned-green' : (plannedPercent >= 20 ? 'planned-orange' : 'planned-red');
            ravColorClass = orgAvailableTreasury < 0 ? 'gauge-red' : (ravPercent < 30 ? 'gauge-orange' : 'gauge-green');
        } else {
            // ── Mode Personnel : Reste à vivre ──
            const ravInfo = this._getRestToLiveInfo(stats);
            const rav = ravInfo.rav;
            const plannedInc = ravInfo.plannedInc;
            const ravWithInc = ravInfo.ravWithInc;
            ravAmount = rav;

            if (stats.next_pay_date) {
                const ravInitial = Math.round((rav + cycleReconciledVarExpenses) * 100) / 100;
                const ravInitialWithInc = Math.round((ravWithInc + cycleReconciledVarExpenses) * 100) / 100;
                ravRef = plannedInc > 0 ? ravInitialWithInc : ravInitial;

                if (ravRef > 0) {
                    ravPercent = Math.max(0, Math.min(100, Math.round((rav / ravRef) * 100)));
                    plannedPercent = Math.max(0, Math.min(100, Math.round((ravWithInc / ravRef) * 100)));
                    ravDetailText = tp('cockpit_rav_detail_initial', { initial: formatCurrency(ravRef) }, `sur ${formatCurrency(ravRef)} de reste à vivre initial`);
                } else {
                    ravPercent = 0;
                    plannedPercent = 0;
                    ravDetailText = t('cockpit_rav_deficit', 'Enveloppe initiale en déficit');
                }

                if (plannedInc > 0) {
                    plannedTooltip = tp('overview_rav_planned_income_tooltip', { income: formatCurrency(plannedInc), total: formatCurrency(ravWithInc) }, `Reste à vivre avec encaissement des recettes prévues (+${formatCurrency(plannedInc)}) : ${formatCurrency(ravWithInc)}`);
                    gaugeTooltip = tp('cockpit_rav_gauge_tooltip_initial_planned', {
                        rav: formatCurrency(rav),
                        percent: ravPercent,
                        income: formatCurrency(plannedInc),
                        total: formatCurrency(ravWithInc),
                        planned_percent: plannedPercent,
                        initial: formatCurrency(ravRef),
                        consumed: formatCurrency(cycleReconciledVarExpenses)
                    }, `Reste à vivre : ${formatCurrency(rav)} (${ravPercent}%). Rentrées prévues : +${formatCurrency(plannedInc)} (soit ${formatCurrency(ravWithInc)}, ${plannedPercent}%). Enveloppe initiale : ${formatCurrency(ravRef)} (dépenses variables consommées : ${formatCurrency(cycleReconciledVarExpenses)}).`);
                } else {
                    gaugeTooltip = tp('cockpit_rav_gauge_tooltip_initial', {
                        rav: formatCurrency(rav),
                        percent: ravPercent,
                        initial: formatCurrency(ravRef),
                        consumed: formatCurrency(cycleReconciledVarExpenses)
                    }, `Reste à vivre : ${formatCurrency(rav)} sur ${formatCurrency(ravRef)} initial (${ravPercent}%). Dépenses variables consommées : ${formatCurrency(cycleReconciledVarExpenses)}.`);
                }
            } else {
                const avgIncome = this._cachedMonthlyAverages?.income || 0;
                ravRef = avgIncome;
                ravPercent = avgIncome > 0 ? Math.max(0, Math.min(100, Math.round((rav / avgIncome) * 100))) : 0;
                plannedPercent = avgIncome > 0 ? Math.max(0, Math.min(100, Math.round((ravWithInc / avgIncome) * 100))) : 0;
                ravDetailText = avgIncome > 0
                    ? (tp('cockpit_rav_detail', { income: formatCurrency(avgIncome) }, `sur ${formatCurrency(avgIncome)} de revenus`))
                    : (t('cockpit_no_income_data', 'Pas de données de revenus'));
                if (plannedInc > 0) {
                    plannedTooltip = tp('overview_rav_planned_income_tooltip', { income: formatCurrency(plannedInc), total: formatCurrency(ravWithInc) }, `Reste à vivre avec encaissement des recettes prévues (+${formatCurrency(plannedInc)}) : ${formatCurrency(ravWithInc)}`);
                    gaugeTooltip = tp('cockpit_rav_gauge_tooltip', {
                        rav: formatCurrency(rav),
                        percent: ravPercent,
                        income: formatCurrency(plannedInc),
                        total: formatCurrency(ravWithInc),
                        planned_percent: plannedPercent
                    }, `Reste à vivre : ${formatCurrency(rav)} (${ravPercent}%). Rentrées prévues non validées : +${formatCurrency(plannedInc)} (soit jusqu'à ${formatCurrency(ravWithInc)}, ${plannedPercent}%).`);
                } else {
                    gaugeTooltip = ravDetailText;
                }
            }

            if (ravPercent < 20) ravColorClass = 'gauge-red';
            else if (ravPercent < 50) ravColorClass = 'gauge-orange';
            else ravColorClass = 'gauge-green';

            // Premier relevé : des charges régulières ne sont pas encore connues, le chiffre est sans doute trop haut
            const tip = this._provisionalTip(stats);
            if (tip) {
                // Orange et rouge restent : le chiffre réel est sans doute encore plus bas. Seul le vert rassure à tort.
                if (ravColorClass === 'gauge-green') ravColorClass = 'gauge-provisional';
                ravProvisionalHtml = `<div class="cockpit-gauge-provisional" title="${tip}">⏳ ${t('cockpit_rav_provisional')}</div>`;
                gaugeTooltip = `${gaugeTooltip} ${tip}`.trim();
            }

            // Échéances récurrentes passées et non prélevées : encore déduites (en retard) ou plus déduites (saut en attente)
            const lateEch = stats.late_echeances || {count:0,total:0,items:[]};
            const skipEch = stats.skip_pending_echeances || {count:0,total:0,items:[]};
            this._overdueEcheances = { late: lateEch.items || [], skip: skipEch.items || [] };
            const echLine = (group:string, tipKey:string, textKey:string, ech:Installments) => `<div class="cockpit-gauge-detail cockpit-gauge-link privacy-blur" role="link" tabindex="0" title="${tp(tipKey, { count: ech.count })}" onclick="event.stopPropagation(); window.OverviewView.openOverdueEcheances('${group}')" onkeydown="if (event.key === 'Enter') { event.stopPropagation(); window.OverviewView.openOverdueEcheances('${group}'); }">${tp(textKey, { amount: formatCurrency(ech.total) })} →</div>`;
            if (lateEch.total > 0) {
                ravEcheancesHtml += echLine('late', 'cockpit_rav_late_echeances_tip', 'cockpit_rav_late_echeances', lateEch);
            }
            if (skipEch.total > 0) {
                ravEcheancesHtml += echLine('skip', 'cockpit_rav_skip_pending_tip', 'cockpit_rav_skip_pending', skipEch);
            }

            showPlannedArc = plannedInc > 0 && plannedPercent > ravPercent;
            plannedVariant = ravWithInc >= 0 ? 'planned-green' : (plannedPercent >= 20 ? 'planned-orange' : 'planned-red');

            if (plannedInc > 0) {
                const subText = tp('overview_rav_planned_income', { income: formatCurrency(plannedInc), total: formatCurrency(ravWithInc) }, `+${formatCurrency(plannedInc)} prévus (→ ${formatCurrency(ravWithInc)})`);
                plannedSubHtml = `<div class="cockpit-gauge-planned privacy-blur" title="${plannedTooltip}">${subText}</div>`;
            }
        }

        // ── Gauge 2: Dépenses prévues rapprochées & Opérations à venir (Mode Personnel)
        //             OU Exécution Budgétaire / Décaissements (Mode Organisation) ──
        const totalCycleExpenses = cycleReconciledExpenses + cycleComingExpenses + cyclePlannedExpenses;
        const engagedExpenses = cycleReconciledExpenses + cycleComingExpenses;
        const remainingToDebit = cycleComingExpenses + cyclePlannedExpenses;
        let expensesLabel = t('cockpit_expenses_reconciled_label', 'Dépenses pointées');
        let expensesAmount = cycleReconciledExpenses;
        let expensesPercent = 0;
        let expensesComingPercent = 0;
        let showComingArc = false;
        let expensesColorClass = 'gauge-indigo';
        let expensesTooltip = '';
        let expensesComingSubHtml = '';
        let expensesDetailText = '';
        let expensesSubText = '';

        let orgBudgetTarget = 0;
        let orgBudgetSpent = 0;

        if (isOrgMode) {
            if (stats.budget_summary) {
                for (const pData of Object.values(stats.budget_summary)) {
                    if (pData && pData.target > 0) {
                        orgBudgetTarget += pData.target;
                        orgBudgetSpent += (pData.reconciled_expenses || pData.expenses || 0);
                    }
                }
            }

            if (orgBudgetTarget > 0) {
                expensesLabel = t('cockpit_org_budget_exec_label', 'Budget engagé');
                expensesAmount = orgBudgetSpent;
                expensesPercent = Math.min(100, Math.round((orgBudgetSpent / orgBudgetTarget) * 100));
                expensesDetailText = tp('cockpit_org_budget_exec_detail', {
                    spent: formatCurrency(orgBudgetSpent),
                    total: formatCurrency(orgBudgetTarget),
                    percent: expensesPercent
                }, `${formatCurrency(orgBudgetSpent)} sur ${formatCurrency(orgBudgetTarget)} alloués (${expensesPercent}%)`);
                expensesSubText = tp('cockpit_org_budget_exec_sub', { remaining: remainingDays }, `Exercice en cours • 📅 ${remainingDays}j`);
                const remainingBudget = Math.max(0, orgBudgetTarget - orgBudgetSpent);
                expensesTooltip = tp('cockpit_org_budget_exec_tooltip', {
                    spent: formatCurrency(orgBudgetSpent),
                    total: formatCurrency(orgBudgetTarget),
                    percent: expensesPercent,
                    remaining: formatCurrency(remainingBudget)
                }, `Consommation budgétaire de l'exercice : ${formatCurrency(orgBudgetSpent)} sur ${formatCurrency(orgBudgetTarget)} votés (${expensesPercent}%). Reste ${formatCurrency(remainingBudget)} disponibles.`);
                expensesColorClass = expensesPercent > 100 ? 'gauge-red' : (expensesPercent >= 85 ? 'gauge-orange' : 'gauge-indigo');
            } else {
                expensesLabel = t('cockpit_org_disbursed_label', 'Dépenses décaissées');
                expensesAmount = cycleReconciledExpenses;
                if (totalCycleExpenses > 0) {
                    expensesPercent = Math.min(100, Math.round((cycleReconciledExpenses / totalCycleExpenses) * 100));
                    expensesComingPercent = Math.min(100, Math.round((engagedExpenses / totalCycleExpenses) * 100));
                } else {
                    expensesPercent = 100;
                    expensesComingPercent = 100;
                }
                showComingArc = cycleComingExpenses > 0 && expensesComingPercent > expensesPercent;
                expensesDetailText = remainingToDebit > 0
                    ? tp('cockpit_org_disbursed_detail', { disbursed: formatCurrency(cycleReconciledExpenses), total: formatCurrency(totalCycleExpenses) }, `${formatCurrency(cycleReconciledExpenses)} sur ${formatCurrency(totalCycleExpenses)} prévus`)
                    : t('cockpit_expenses_all_reconciled', 'Toutes dépenses prévues pointées');
                expensesSubText = remainingToDebit > 0
                    ? `${tp('cockpit_expenses_remaining_planned', { remaining: formatCurrency(remainingToDebit) }, `Reste ${formatCurrency(remainingToDebit)} à venir`)} • 📅 ${remainingDays}j`
                    : `📅 ${cycleDetailText} (${cycleDayLabel})`;
                expensesTooltip = tp('cockpit_org_disbursed_tooltip', {
                    disbursed: formatCurrency(cycleReconciledExpenses),
                    percent: expensesPercent,
                    coming: formatCurrency(cycleComingExpenses),
                    engaged_percent: expensesComingPercent,
                    total: formatCurrency(totalCycleExpenses)
                }, `Dépenses décaissées : ${formatCurrency(cycleReconciledExpenses)} (${expensesPercent}%). Opérations engagées à venir : +${formatCurrency(cycleComingExpenses)} (soit ${expensesComingPercent}%). Total prévu : ${formatCurrency(totalCycleExpenses)}.`);
                if (cycleComingExpenses > 0) {
                    const comingSubText = tp('cockpit_org_disbursed_coming_sub', {
                        coming: formatCurrency(cycleComingExpenses),
                        total: formatCurrency(engagedExpenses)
                    }, `+${formatCurrency(cycleComingExpenses)} engagés (→ ${formatCurrency(engagedExpenses)})`);
                    expensesComingSubHtml = `<div class="cockpit-gauge-planned privacy-blur" style="color: #a78bfa;" title="${expensesTooltip}">${comingSubText}</div>`;
                }
                if (expensesPercent >= 90) expensesColorClass = 'gauge-green';
                else if (expensesPercent >= 50) expensesColorClass = 'gauge-indigo';
                else expensesColorClass = 'gauge-purple';
            }
        } else {
            // Mode Personnel
            if (totalCycleExpenses > 0) {
                expensesPercent = Math.min(100, Math.round((cycleReconciledExpenses / totalCycleExpenses) * 100));
                expensesComingPercent = Math.min(100, Math.round((engagedExpenses / totalCycleExpenses) * 100));
            } else {
                expensesPercent = 100;
                expensesComingPercent = 100;
            }
            if (expensesPercent >= 90) expensesColorClass = 'gauge-green';
            else if (expensesPercent >= 50) expensesColorClass = 'gauge-indigo';
            else expensesColorClass = 'gauge-purple';

            showComingArc = cycleComingExpenses > 0 && expensesComingPercent > expensesPercent;
            if (cycleComingExpenses > 0) {
                expensesTooltip = tp('cockpit_expenses_coming_tooltip', {
                    reconciled: formatCurrency(cycleReconciledExpenses),
                    percent: expensesPercent,
                    coming: formatCurrency(cycleComingExpenses),
                    engaged_percent: expensesComingPercent,
                    total: formatCurrency(totalCycleExpenses),
                    remaining: formatCurrency(cyclePlannedExpenses)
                }, `Dépenses pointées : ${formatCurrency(cycleReconciledExpenses)} (${expensesPercent}%). Opérations à venir annoncées : +${formatCurrency(cycleComingExpenses)} (soit ${expensesComingPercent}% engagés). Total prévu : ${formatCurrency(totalCycleExpenses)}. Reste ${formatCurrency(cyclePlannedExpenses)} à débiter.`);
                const comingSubText = tp('overview_expenses_coming_sub', {
                    coming: formatCurrency(cycleComingExpenses),
                    total: formatCurrency(engagedExpenses)
                }, `+${formatCurrency(cycleComingExpenses)} à venir (→ ${formatCurrency(engagedExpenses)})`);
                expensesComingSubHtml = `<div class="cockpit-gauge-planned privacy-blur" style="color: #a78bfa;" title="${expensesTooltip}">${comingSubText}</div>`;
            } else {
                expensesTooltip = tp('cockpit_expenses_gauge_tooltip', {
                    reconciled: formatCurrency(cycleReconciledExpenses),
                    total: formatCurrency(totalCycleExpenses),
                    percent: expensesPercent,
                    remaining: formatCurrency(cyclePlannedExpenses)
                }, `${formatCurrency(cycleReconciledExpenses)} pointés sur ${formatCurrency(totalCycleExpenses)} prévus (${expensesPercent}%). Reste ${formatCurrency(cyclePlannedExpenses)} à débiter.`);
            }

            expensesDetailText = remainingToDebit > 0
                ? tp('cockpit_expenses_reconciled_detail', { reconciled: formatCurrency(cycleReconciledExpenses), total: formatCurrency(totalCycleExpenses) }, `${formatCurrency(cycleReconciledExpenses)} sur ${formatCurrency(totalCycleExpenses)} prévus`)
                : t('cockpit_expenses_all_reconciled', 'Toutes dépenses prévues pointées');
            expensesSubText = remainingToDebit > 0
                ? `${tp('cockpit_expenses_remaining_planned', { remaining: formatCurrency(remainingToDebit) }, `Reste ${formatCurrency(remainingToDebit)} à venir`)} • 📅 ${remainingDays}j`
                : `📅 ${cycleDetailText} (${cycleDayLabel})`;
        }

        // ── Gauge 3: Cadence Budgétaire (Mode Personnel) OU Runway / Réserve en Mois (Mode Organisation) ──
        const cadenceLabel = isOrgMode ? t('cockpit_org_runway_label', 'Réserve (Runway)') : t('cockpit_cadence_label', 'Cadence');
        let cadenceRatio = 1.0;
        let cadenceColorClass = 'cadence-blue';
        let cadenceStatusClass = 'status-blue';
        let cadenceStatusText = t('cockpit_cadence_on_track', 'Dans les clous');
        let cadenceSubText = '';
        let cadenceDetailText = '';
        let cadenceCycleText = '';
        let cadenceTooltip = '';
        let dailySpent = 0;
        let dailyRef = 0;
        let needleAngle = -90;
        let cadenceCenterAmount = '';
        let cadenceCenterSub = '';
        let analogLabels = null;
        let cadenceProvisionalHtml = '';

        let runwayMonths = 0;
        let runwayMonthsStr = '0.0';
        let monthlyBurn = 0;

        if (isOrgMode) {
            // Mode Organisation : Réserve Opérationnelle (Runway en Mois)
            const avgFixed = this._cachedMonthlyAverages?.fixed || 0;
            const avgVar = this._cachedMonthlyAverages?.var || 0;
            monthlyBurn = (avgFixed + avgVar);
            if (monthlyBurn <= 0) {
                monthlyBurn = totalCycleExpenses > 0 ? totalCycleExpenses : (cycleReconciledExpenses || 1);
            }
            if (monthlyBurn <= 0) monthlyBurn = 1;

            runwayMonths = Math.max(0, ravAmount / monthlyBurn);
            if (runwayMonths <= 0) {
                needleAngle = -90;
            } else if (runwayMonths <= 4.5) {
                const theta = (runwayMonths / 4.5) * 90;
                needleAngle = Math.max(-90, Math.min(0, theta - 90));
            } else {
                const theta = 90 + Math.min(1, (runwayMonths - 4.5) / 7.5) * 90;
                needleAngle = Math.max(0, Math.min(90, theta - 90));
            }

            if (runwayMonths < 2.0) {
                cadenceColorClass = 'cadence-red';
                cadenceStatusClass = 'status-red';
                cadenceStatusText = t('cockpit_org_runway_critical', 'Tension critique');
            } else if (runwayMonths < 3.0) {
                cadenceColorClass = 'cadence-orange';
                cadenceStatusClass = 'status-orange';
                cadenceStatusText = t('cockpit_org_runway_tight', 'Trésorerie serrée');
            } else if (runwayMonths <= 6.0) {
                cadenceColorClass = 'cadence-green';
                cadenceStatusClass = 'status-green';
                cadenceStatusText = t('cockpit_org_runway_safe', 'Périmètre sécurisé');
            } else {
                cadenceColorClass = 'cadence-blue';
                cadenceStatusClass = 'status-blue';
                cadenceStatusText = t('cockpit_org_runway_strong', 'Réserve confortable');
            }

            runwayMonthsStr = runwayMonths >= 10 ? Math.round(runwayMonths).toString() : runwayMonths.toFixed(1);
            cadenceCenterAmount = `${runwayMonthsStr}<span class="cockpit-gauge-unit">${t('cockpit_org_runway_unit', 'm')}</span>`;
            cadenceCenterSub = tp('cockpit_org_runway_charges', { charges: formatCurrency(monthlyBurn) }, `Charges : ${formatCurrency(monthlyBurn)}/m`);
            cadenceSubText = t('cockpit_org_runway_sub', 'Autonomie financière');
            cadenceCycleText = `📅 ${cycleDetailText} (${cycleDayLabel})`;
            cadenceTooltip = tp('cockpit_org_runway_tooltip', {
                months: runwayMonthsStr,
                status: cadenceStatusText,
                charges: formatCurrency(monthlyBurn)
            }, `Autonomie financière : ${runwayMonthsStr} mois de charges couverts (${cadenceStatusText}). Charges mensuelles moyennes : ${formatCurrency(monthlyBurn)}/mois.`);

            analogLabels = {
                zero: t('cockpit_org_runway_scale_zero', '0m'),
                avg: t('cockpit_org_runway_scale_mid', '3-6m'),
                max: t('cockpit_org_runway_scale_max', '12m+'),
                isRunway: true
            };
        } else {
            // Mode Personnel : avec cycle de paye, vie courante seule (charges fixes exclues) ;
            // sans cycle de paye, toutes les dépenses du mois
            const withPayCycle = !!stats.next_pay_date;
            const spent = withPayCycle ? cycleSpentVarExpenses : cycleSpentExpenses;
            const effectiveDays = Math.max(1, elapsedDays);
            dailySpent = spent / effectiveDays;
            if (withPayCycle) {
                const cleanDaily = this._cachedMonthlyAverages?.dailyVarClean ?? 0;
                dailyRef = cleanDaily > 0
                    ? cleanDaily
                    : (totalCycleExpenses / Math.max(1, totalCycleDays));
            } else {
                const avgDailyExp = (this._cachedMonthlyAverages?.dailyFixed || 0) + (this._cachedMonthlyAverages?.dailyVar || 0);
                dailyRef = avgDailyExp > 0 ? avgDailyExp : (totalCycleExpenses / Math.max(1, totalCycleDays));
            }
            if (dailyRef <= 0) dailyRef = 1;

            cadenceRatio = elapsedDays === 0 ? 0.0 : dailySpent / dailyRef;
            if (cadenceRatio > 0) {
                const theta = dailySpent <= dailyRef
                    ? (dailySpent / dailyRef) * 90
                    : 90 + Math.min(1, (dailySpent - dailyRef) / dailyRef) * 90;
                needleAngle = Math.max(-90, Math.min(90, theta - 90));
            } else {
                needleAngle = -90;
            }

            // Moins de 3 jours ou aucune dépense : pas de verdict tiré de quasiment aucune donnée
            const CADENCE_MIN_DAYS = 3;
            const diffPercent = Math.round(Math.abs(cadenceRatio - 1.0) * 100);
            if (elapsedDays < CADENCE_MIN_DAYS || spent === 0) {
                cadenceColorClass = 'cadence-blue';
                cadenceStatusClass = 'status-blue';
                cadenceStatusText = t('cockpit_cadence_warming', 'Pas encore assez de recul');
                cadenceSubText = spent === 0
                    ? t('cockpit_cadence_sub_no_spend', 'Aucune dépense courante depuis le début du cycle')
                    : tp('cockpit_cadence_sub_warming', { days: CADENCE_MIN_DAYS }, `Verdict à partir du jour ${CADENCE_MIN_DAYS} du cycle`);
            } else if (cadenceRatio <= 0.90) {
                cadenceColorClass = 'cadence-green';
                cadenceStatusClass = 'status-green';
                cadenceStatusText = t('cockpit_cadence_steady', 'Rythme maîtrisé');
                cadenceSubText = tp('cockpit_cadence_sub_under', { diff: diffPercent }, `-${diffPercent}% sous la moyenne`);
            } else if (cadenceRatio <= 1.10) {
                cadenceColorClass = 'cadence-blue';
                cadenceStatusClass = 'status-blue';
                cadenceStatusText = t('cockpit_cadence_on_track', 'Dans les clous');
                cadenceSubText = t('cockpit_cadence_sub_aligned', 'Dépenses alignées sur le cycle');
            } else if (cadenceRatio <= 1.30) {
                cadenceColorClass = 'cadence-orange';
                cadenceStatusClass = 'status-orange';
                cadenceStatusText = t('cockpit_cadence_moderate', 'Cadence soutenue');
                cadenceSubText = tp('cockpit_cadence_sub_over', { diff: diffPercent }, `+${diffPercent}% au-dessus du rythme`);
            } else {
                cadenceColorClass = 'cadence-red';
                cadenceStatusClass = 'status-red';
                cadenceStatusText = t('cockpit_cadence_high', 'Surconsommation');
                cadenceSubText = tp('cockpit_cadence_sub_over', { diff: diffPercent }, `+${diffPercent}% au-dessus du rythme`);
            }

            // Historique court : une moyenne tirée de quelques semaines ne permet pas de juger. L'écart reste affiché,
            // sans couleur d'alerte ni de félicitation.
            const cadenceTip = this._provisionalTip(stats);
            if (cadenceTip && elapsedDays >= CADENCE_MIN_DAYS && spent !== 0) {
                cadenceColorClass = 'cadence-blue';
                cadenceStatusClass = 'status-blue';
                cadenceStatusText = t('cockpit_cadence_provisional');
                cadenceProvisionalHtml = `<div class="cockpit-gauge-provisional" title="${cadenceTip}">⏳ ${t('cockpit_cadence_provisional_note')}</div>`;
            }

            cadenceDetailText = tp('cockpit_cadence_avg_ref', { avg: formatCurrency(dailyRef) }, `(Moyenne : ${formatCurrency(dailyRef)}/j)`);
            cadenceCycleText = withPayCycle
                ? tp('cockpit_cadence_sub_cycle', { current: elapsedDays, total: totalCycleDays, totalSpent: formatCurrency(spent) }, `${formatCurrency(spent)} vie courante au j. ${elapsedDays}/${totalCycleDays}`)
                : `📅 ${cycleDetailText} (${cycleDayLabel})`;
            cadenceTooltip = tp('cockpit_cadence_gauge_tooltip_analog', { dailySpent: formatCurrency(dailySpent), dailyRef: formatCurrency(dailyRef), status: cadenceStatusText, days: elapsedDays, totalSpent: formatCurrency(spent) }, `Cadence journalière : ${formatCurrency(dailySpent)}/j (Moyenne propre : ${formatCurrency(dailyRef)}/j — ${cadenceStatusText}). Dépenses courantes : ${formatCurrency(spent)} sur ${elapsedDays} jours.`);

            if (cadenceProvisionalHtml) cadenceTooltip = `${cadenceTooltip} ${this._provisionalTip(stats)}`;

            cadenceCenterAmount = `${formatCurrency(dailySpent)}<span class="cockpit-gauge-unit">/j</span>`;
            cadenceCenterSub = cadenceDetailText;
        }

        // ── Build Gauges HTML ──
        gaugesContainer.innerHTML = `
            <div class="cockpit-gauge-card ${ravColorClass} clickable" data-gauge="rav" title="${gaugeTooltip}" onclick="window.OverviewView.showCockpitTileInfo('rav')">
                <div class="cockpit-gauge-wrapper">
                    ${this._buildGaugeSVG(ravPercent, 'rav', showPlannedArc ? plannedPercent : null, plannedTooltip, plannedVariant)}
                    <div class="cockpit-gauge-center">
                        <div class="cockpit-gauge-percent">${ravPercent}%</div>
                        <div class="cockpit-gauge-sublabel">${ravLabel}</div>
                    </div>
                </div>
                <div class="cockpit-gauge-caption">
                    <div class="cockpit-gauge-amount privacy-blur" style="${ravAmount < 0 ? 'color: #ef4444;' : ''}">${formatCurrency(ravAmount)}</div>
                    ${plannedSubHtml}
                    <div class="cockpit-gauge-detail ${ravRef > 0 ? 'privacy-blur' : ''}">${ravDetailText}</div>
                    ${ravEcheancesHtml}
                    ${ravProvisionalHtml}
                </div>
            </div>
            <div class="cockpit-gauge-card ${expensesColorClass} clickable" data-gauge="expenses" title="${expensesTooltip}" onclick="window.OverviewView.showCockpitTileInfo('expenses')">
                <div class="cockpit-gauge-wrapper">
                    ${this._buildGaugeSVG(expensesPercent, 'expenses', showComingArc ? expensesComingPercent : null, expensesTooltip, 'planned-purple')}
                    <div class="cockpit-gauge-center">
                        <div class="cockpit-gauge-percent">${expensesPercent}%</div>
                        <div class="cockpit-gauge-sublabel">${expensesLabel}</div>
                    </div>
                </div>
                <div class="cockpit-gauge-caption">
                    <div class="cockpit-gauge-amount privacy-blur">${formatCurrency(expensesAmount)}</div>
                    ${expensesComingSubHtml}
                    <div class="cockpit-gauge-detail ${remainingToDebit > 0 ? 'privacy-blur' : ''}" style="font-weight:600; color:var(--text-main); margin-top:3px;">${expensesDetailText}</div>
                    <div class="cockpit-gauge-detail ${remainingToDebit > 0 ? 'privacy-blur' : ''}" style="color:var(--text-muted); font-size:11px; margin-top:2px;">${expensesSubText}</div>
                </div>
            </div>
            <div class="cockpit-gauge-card cockpit-analog-card ${cadenceColorClass} clickable" data-gauge="cadence" aria-label="${cadenceLabel}" title="${cadenceTooltip}" onclick="window.OverviewView.showCockpitTileInfo('cadence')">
                <div class="cockpit-gauge-wrapper cockpit-analog-wrapper">
                    ${this._buildAnalogGaugeSVG(needleAngle, 'cadence', cadenceColorClass, analogLabels)}
                    <div class="cockpit-analog-center">
                        <div class="cockpit-gauge-amount privacy-blur">${cadenceCenterAmount}</div>
                        <div class="cockpit-gauge-sublabel privacy-blur">${cadenceCenterSub}</div>
                    </div>
                </div>
                <div class="cockpit-gauge-caption">
                    <div class="cockpit-cadence-status ${cadenceStatusClass}">${cadenceStatusText}</div>
                    <div class="cockpit-gauge-detail" style="font-weight:600; color:var(--text-main); margin-top:3px;">${cadenceSubText}</div>
                    <div class="cockpit-gauge-detail ${(!isOrgMode && stats.next_pay_date) ? 'privacy-blur' : ''}" style="color:var(--text-muted); font-size:11px; margin-top:2px;">${cadenceCycleText}</div>
                    ${cadenceProvisionalHtml}
                </div>
            </div>
        `;

        // ── Build Cards HTML ──
        // Card 1: Projection Fin de Cycle / Fin de Mois
        const proj = this._calculateProjection(stats);
        const projAmount = proj.projectedEnd;
        const provisionalTip = this._provisionalTip(stats);
        const projColorClass = projAmount < 0 ? 'text-red' : (provisionalTip ? 'text-main' : 'text-green');
        const projTitle = proj.titleText || (proj.hasPayCycle ? t('cockpit_projection_cycle_title', 'Projection Fin de Cycle') : t('cockpit_projection_title', 'Projection'));
        const projSubText = proj.subText;

        let candidateSum = 0;
        if (stats.anticipated_recurrences && Array.isArray(stats.anticipated_recurrences)) {
            candidateSum = stats.anticipated_recurrences.reduce((sum, cand) => sum + (Math.abs(parseFloat(String(cand.amount))) || 0), 0);
        }
        candidateSum = Math.round(candidateSum * 100) / 100;

        let projNetSubHtml = '';
        if (candidateSum > 0) {
            const netProjAmount = Math.round((projAmount - candidateSum) * 100) / 100;
            const netSubText = tp('cockpit_proj_net_sub', { amount: formatCurrency(netProjAmount) }, `Net après charges récurrentes : ${formatCurrency(netProjAmount)}`);
            const netTooltip = tp('cockpit_proj_net_tooltip', { amount: formatCurrency(candidateSum) }, `Déduction faite de ${formatCurrency(candidateSum)} de charges récurrentes anticipées (abonnements)`);
            projNetSubHtml = `<div class="cockpit-card-sub-extra privacy-blur" title="${netTooltip}">${netSubText}</div>`;
        }

        let projBadgeHtml = '';
        if (stats.overdraft_warning) {
            if (stats.overdraft_warning.covered_by_income) {
                projBadgeHtml = `<span class="cockpit-card-badge badge-warning" style="font-size: 10px; padding: 2px 7px;" title="${t('cockpit_vigilance_tooltip', 'Tension de trésorerie temporaire absorbée par les rentrées prévues')}">${t('cockpit_vigilance_badge', '⏳ Vigilance')}</span>`;
            } else {
                projBadgeHtml = `<span class="cockpit-card-badge badge-danger" style="font-size: 10px; padding: 2px 7px;" title="${t('cockpit_overdraft_tooltip', 'Risque de découvert sans rentrées supplémentaires')}">${t('cockpit_overdraft_badge', '⚠️ Risque')}</span>`;
            }
        } else if (provisionalTip) {
            projBadgeHtml = `<span class="cockpit-card-badge badge-warning" style="font-size: 10px; padding: 2px 7px;" title="${provisionalTip}">${t('cockpit_provisional_badge')}</span>`;
        }

        // Cache tile information for mobile / click info sheets
        const netProjAmount = Math.round((projAmount - candidateSum) * 100) / 100;

        // Détection conformité & pièces jointes / remises de chèques pour mode organisation
        let missingAttachmentsCount = 0;
        let pendingCheckSlipsCount = 0;
        const enableAttach = window.app?.config?.enable_attachments === 'true';
        const enableSlips = window.app?.config?.enable_check_slips === 'true';
        for (const tx of (this._transactions || [])) {
            if (tx.is_skipped) continue;
            if (tx.type === 'transfer') continue;
            if (enableAttach && tx.amount < 0 && tx.reconciliation_date && !tx.attachments) {
                missingAttachmentsCount++;
            }
            if (enableSlips && tx.check_slip_number && !tx.reconciliation_date) {
                pendingCheckSlipsCount++;
            }
        }

        const auditCardTitle = t('cockpit_org_audit_title', 'Conformité & Audit');
        let auditBadgeHtml = '';
        let auditValue = missingAttachmentsCount > 0 ? String(missingAttachmentsCount) : (pendingCheckSlipsCount > 0 ? String(pendingCheckSlipsCount) : '0');
        let auditSubText = '';

        if (missingAttachmentsCount > 0) {
            auditBadgeHtml = `<span class="cockpit-card-badge badge-warning" style="font-size: 10px; padding: 2px 7px;">⚠️ ${tp('cockpit_org_audit_missing_docs_short', { count: missingAttachmentsCount }, `${missingAttachmentsCount} sans justificatif`)}</span>`;
            auditSubText = tp('cockpit_org_audit_missing_docs', { count: missingAttachmentsCount, s: missingAttachmentsCount > 1 ? 's' : '' }, `${missingAttachmentsCount} justificatif${missingAttachmentsCount > 1 ? 's' : ''} manquant${missingAttachmentsCount > 1 ? 's' : ''}`);
        } else if (pendingCheckSlipsCount > 0) {
            auditBadgeHtml = `<span class="cockpit-card-badge badge-info" style="font-size: 10px; padding: 2px 7px;">📋 ${tp('cockpit_org_audit_pending_slips', { count: pendingCheckSlipsCount }, `${pendingCheckSlipsCount} chèques`)}</span>`;
            auditSubText = tp('cockpit_org_audit_pending_slips', { count: pendingCheckSlipsCount }, `${pendingCheckSlipsCount} remises en attente`);
        } else {
            auditBadgeHtml = `<span class="cockpit-card-badge badge-success" style="font-size: 10px; padding: 2px 7px;">✨ ${t('cockpit_org_audit_ok', 'Comptabilité à jour')}</span>`;
            auditSubText = t('cockpit_org_audit_ok', 'Comptabilité à jour');
        }

        const auditTooltip = tp('cockpit_org_audit_tooltip', {
            missing: missingAttachmentsCount,
            slips: pendingCheckSlipsCount
        }, `Audit comptable : ${missingAttachmentsCount} opération(s) sans justificatif attaché, ${pendingCheckSlipsCount} bordereau(x) de chèques en attente.`);

        if (isOrgMode) {
            this._cachedCockpitTileData = {
                rav: {
                    icon: '🏦',
                    title: t('cockpit_org_sheet_treasury_title', 'Trésorerie Nette & Capacité d\'Engagement'),
                    value: formatCurrency(orgAvailableTreasury),
                    valueClass: orgAvailableTreasury < 0 ? 'text-red' : 'text-green',
                    badge: `${ravPercent}%`,
                    badgeClass: ravColorClass,
                    subtitle: ravDetailText,
                    rows: [
                        { label: t('cockpit_org_sheet_treasury_gross', 'Trésorerie brute consolidée'), value: formatCurrency(orgGrossBalance) },
                        { label: t('cockpit_org_sheet_treasury_engaged', 'Engagements & Dépenses à décaisser'), value: `-${formatCurrency(orgEngagedExpenses)}`, valueClass: 'text-red' },
                        ...(orgPlannedIncome > 0 ? [
                            { label: t('cockpit_org_sheet_treasury_expected', 'Subventions & Recettes attendues'), value: `+${formatCurrency(orgPlannedIncome)}`, valueClass: 'text-green' },
                            { label: 'Trésorerie disponible avec rentrées', value: formatCurrency(orgAvailableWithIncome), valueClass: 'text-green' }
                        ] : []),
                        { label: 'Trésorerie nette disponible immédiate', value: formatCurrency(orgAvailableTreasury), valueClass: orgAvailableTreasury < 0 ? 'text-red' : 'text-green' }
                    ],
                    text: gaugeTooltip
                },
                expenses: {
                    icon: '📊',
                    title: t('cockpit_org_sheet_budget_title', 'Exécution Budgétaire de l\'Exercice'),
                    value: formatCurrency(expensesAmount),
                    valueClass: 'text-main',
                    badge: `${expensesPercent}%`,
                    badgeClass: expensesColorClass,
                    subtitle: expensesDetailText,
                    rows: orgBudgetTarget > 0 ? [
                        { label: t('cockpit_org_sheet_budget_consumed', 'Dépenses imputées à date'), value: formatCurrency(orgBudgetSpent) },
                        { label: t('cockpit_org_sheet_budget_total', 'Budget total voté / alloué'), value: formatCurrency(orgBudgetTarget) },
                        { label: t('cockpit_org_sheet_budget_remaining', 'Solde budgétaire disponible'), value: formatCurrency(Math.max(0, orgBudgetTarget - orgBudgetSpent)), valueClass: 'text-green' },
                        { label: 'Jours restants dans le mois', value: `${remainingDays} j` }
                    ] : [
                        { label: 'Dépenses décaissées (débitées)', value: formatCurrency(cycleReconciledExpenses) },
                        ...(cycleComingExpenses > 0 ? [
                            { label: 'Opérations engagées à venir', value: `+${formatCurrency(cycleComingExpenses)}`, valueClass: 'text-purple' },
                            { label: 'Total engagé', value: formatCurrency(cycleReconciledExpenses + cycleComingExpenses) }
                        ] : []),
                        { label: 'Dépenses prévues restantes', value: formatCurrency(cyclePlannedExpenses) },
                        { label: 'Total prévu sur la période', value: formatCurrency(totalCycleExpenses) }
                    ],
                    text: expensesTooltip
                },
                cadence: {
                    icon: '🛡️',
                    title: t('cockpit_org_sheet_runway_title', 'Réserve Opérationnelle & Autonomie'),
                    value: `${runwayMonthsStr} mois`,
                    valueClass: 'text-main',
                    badge: cadenceStatusText,
                    badgeClass: cadenceStatusClass,
                    subtitle: `${cadenceSubText} • ${cadenceCenterSub}`,
                    rows: [
                        { label: 'Statut de la réserve', value: cadenceStatusText },
                        { label: t('cockpit_org_sheet_runway_months', 'Mois de fonctionnement couverts'), value: `${runwayMonthsStr} mois` },
                        { label: t('cockpit_org_sheet_runway_burn', 'Charges structurelles mensuelles'), value: `${formatCurrency(monthlyBurn)}/m` },
                        { label: 'Trésorerie nette disponible', value: formatCurrency(orgAvailableTreasury) },
                        { label: t('cockpit_org_sheet_runway_recom', 'Recommandation (3 à 6 mois)'), value: '3 - 6 mois' }
                    ],
                    text: cadenceTooltip
                },
                audit: {
                    icon: '🧾',
                    title: t('cockpit_org_sheet_audit_title', 'Audit Comptable & Pièces Justificatives'),
                    value: missingAttachmentsCount > 0 ? `${missingAttachmentsCount} sans justificatif` : t('cockpit_org_audit_ok', 'Comptabilité à jour'),
                    valueClass: missingAttachmentsCount > 0 ? 'text-orange' : 'text-green',
                    badge: missingAttachmentsCount > 0 ? '⚠️ À vérifier' : '✨ Conforme',
                    badgeClass: missingAttachmentsCount > 0 ? 'badge-warning' : 'badge-success',
                    subtitle: auditSubText,
                    rows: [
                        { label: t('cockpit_org_sheet_audit_missing', 'Opérations sans pièce jointe'), value: `${missingAttachmentsCount}`, valueClass: missingAttachmentsCount > 0 ? 'text-red' : 'text-green' },
                        { label: t('cockpit_org_sheet_audit_slips', 'Bordereaux de chèques non encaissés'), value: `${pendingCheckSlipsCount}` }
                    ],
                    text: auditTooltip + '\n\n💡 Conseil Trésorier : Rattachez les factures acquittées et justificatifs d\'adhésion pour garantir un bilan et un contrôle de conformité irréprochables.',
                    actionBtnText: t('cockpit_org_sheet_audit_click_action', 'Filtrer dans l\'Historique'),
                    onActionClick: () => {
                        if (window.AllOperationsView) window.AllOperationsView.pendingFilter = {
                            backToView: 'overview'
                        };
                        window.app.loadView('all_operations');
                    }
                },
                projection: {
                    icon: '🔮',
                    title: projTitle,
                    value: formatCurrency(projAmount),
                    valueClass: projColorClass,
                    badge: stats.overdraft_warning ? (stats.overdraft_warning.covered_by_income ? '⏳ Vigilance' : '⚠️ Risque') : (projAmount < 0 ? '⚠️ Déficit' : (provisionalTip ? t('cockpit_provisional_badge') : '✨ Positif')),
                    badgeClass: stats.overdraft_warning ? (stats.overdraft_warning.covered_by_income ? 'badge-warning' : 'badge-danger') : (projAmount < 0 ? 'badge-danger' : (provisionalTip ? 'badge-warning' : 'badge-success')),
                    subtitle: projSubText,
                    rows: [
                        { label: 'Solde actuel pointé', value: formatCurrency(proj.baseBalance) },
                        { label: 'Recettes à venir', value: `+${formatCurrency(proj.incomingSum)}`, valueClass: 'text-green' },
                        { label: 'Dépenses à venir', value: `-${formatCurrency(proj.outgoingSum)}`, valueClass: 'text-red' },
                        { label: 'Solde bancaire prévisionnel', value: formatCurrency(projAmount) },
                        ...(candidateSum > 0 ? [
                            { label: 'Charges récurrentes anticipées', value: `-${formatCurrency(candidateSum)}` },
                            { label: 'Net prévisionnel après récurrences', value: formatCurrency(netProjAmount), valueClass: 'text-main' }
                        ] : [])
                    ],
                    text: proj.tooltipText + (stats.overdraft_warning && stats.overdraft_warning.covered_by_income ? `\n\n${window.i18n.tp('overview_projection_dip_note', { amount: formatCurrency(stats.overdraft_warning.projected_balance), date: window.formatDate(stats.overdraft_warning.date), income: formatCurrency(stats.overdraft_warning.planned_income_before_risk || stats.overdraft_warning.planned_income_total || 0) })}` : '')
                        + (provisionalTip ? `\n\n${provisionalTip}` : '')
                }
            };
        } else {
            // Mode Personnel
            this._cachedCockpitTileData = {
                rav: {
                    icon: '💰',
                    title: t('cockpit_rav_label', 'Reste à vivre'),
                    value: formatCurrency(ravAmount),
                    valueClass: ravAmount < 0 ? 'text-red' : 'text-green',
                    badge: (orgPlannedIncome > 0) ? `${ravPercent}% (${plannedPercent}% avec rentrées)` : `${ravPercent}%`,
                    badgeClass: ravColorClass,
                    subtitle: ravDetailText,
                    rows: [
                        { label: 'Reste à vivre brut actuel', value: formatCurrency(ravAmount) },
                        ...((orgPlannedIncome > 0) ? [
                            { label: 'Rentrées prévues non pointées', value: `+${formatCurrency(orgPlannedIncome)}`, valueClass: 'text-green' },
                            { label: 'Reste à vivre avec rentrées', value: formatCurrency(ravAmount + orgPlannedIncome), valueClass: 'text-green' }
                        ] : []),
                        { label: 'Enveloppe initiale du cycle', value: formatCurrency(ravRef) },
                        { label: 'Dépenses courantes consommées', value: formatCurrency(cycleReconciledVarExpenses) }
                    ],
                    text: gaugeTooltip
                },
                expenses: {
                    icon: '💳',
                    title: t('cockpit_expenses_reconciled_label', 'Dépenses pointées'),
                    value: formatCurrency(cycleReconciledExpenses),
                    valueClass: 'text-main',
                    badge: cycleComingExpenses > 0 ? `${expensesPercent}% (${expensesComingPercent}% engagés)` : `${expensesPercent}%`,
                    badgeClass: expensesColorClass,
                    subtitle: expensesDetailText,
                    rows: [
                        { label: 'Dépenses pointées (débitées)', value: formatCurrency(cycleReconciledExpenses) },
                        ...(cycleComingExpenses > 0 ? [
                            { label: t('cockpit_expenses_coming_tile_row', 'Opérations à venir annoncées'), value: `+${formatCurrency(cycleComingExpenses)}`, valueClass: 'text-purple' },
                            { label: 'Total engagé (pointé + à venir)', value: formatCurrency(engagedExpenses), valueClass: 'text-main' }
                        ] : []),
                        { label: 'Dépenses prévues restantes non annoncées', value: formatCurrency(cyclePlannedExpenses) },
                        { label: 'Total prévu sur le cycle', value: formatCurrency(totalCycleExpenses) },
                        { label: 'Jours restants dans le cycle', value: `${remainingDays} j` }
                    ],
                    text: expensesTooltip
                },
                cadence: {
                    icon: '⏱️',
                    title: t('cockpit_cadence_label', 'Cadence'),
                    value: `${formatCurrency(dailySpent)}/j`,
                    valueClass: 'text-main',
                    badge: cadenceStatusText,
                    badgeClass: cadenceStatusClass,
                    subtitle: `${cadenceSubText} • ${cadenceDetailText}`,
                    rows: [
                        { label: 'Statut du rythme', value: cadenceStatusText },
                        { label: 'Dépenses journalières constatées', value: `${formatCurrency(dailySpent)}/j` },
                        { label: 'Moyenne propre de référence', value: `${formatCurrency(dailyRef)}/j` },
                        { label: 'Dépenses courantes cumulées', value: formatCurrency(stats.next_pay_date ? cycleSpentVarExpenses : cycleSpentExpenses) },
                        { label: 'Avancement du cycle', value: `${elapsedDays} / ${totalCycleDays} jours` }
                    ],
                    text: cadenceTooltip
                },
                projection: {
                    icon: '🔮',
                    title: projTitle,
                    value: formatCurrency(projAmount),
                    valueClass: projColorClass,
                    badge: stats.overdraft_warning ? (stats.overdraft_warning.covered_by_income ? '⏳ Vigilance' : '⚠️ Risque') : (projAmount < 0 ? '⚠️ Déficit' : (provisionalTip ? t('cockpit_provisional_badge') : '✨ Positif')),
                    badgeClass: stats.overdraft_warning ? (stats.overdraft_warning.covered_by_income ? 'badge-warning' : 'badge-danger') : (projAmount < 0 ? 'badge-danger' : (provisionalTip ? 'badge-warning' : 'badge-success')),
                    subtitle: projSubText,
                    rows: [
                        { label: 'Solde actuel pointé', value: formatCurrency(proj.baseBalance) },
                        { label: 'Recettes à venir', value: `+${formatCurrency(proj.incomingSum)}`, valueClass: 'text-green' },
                        { label: 'Dépenses à venir', value: `-${formatCurrency(proj.outgoingSum)}`, valueClass: 'text-red' },
                        { label: 'Solde bancaire prévisionnel', value: formatCurrency(projAmount) },
                        ...(candidateSum > 0 ? [
                            { label: 'Charges récurrentes anticipées', value: `-${formatCurrency(candidateSum)}` },
                            { label: 'Net prévisionnel après récurrences', value: formatCurrency(netProjAmount), valueClass: 'text-main' }
                        ] : [])
                    ],
                    text: proj.tooltipText + (stats.overdraft_warning && stats.overdraft_warning.covered_by_income ? `\n\n${window.i18n.tp('overview_projection_dip_note', { amount: formatCurrency(stats.overdraft_warning.projected_balance), date: window.formatDate(stats.overdraft_warning.date), income: formatCurrency(stats.overdraft_warning.planned_income_before_risk || stats.overdraft_warning.planned_income_total || 0) })}` : '')
                        + (provisionalTip ? `\n\n${provisionalTip}` : '')
                }
            };
        }

        this._cockpitGaugeContext = {
            totalCycleExpenses,
            ravRef,
            ravAmount,
            dailyRef,
            dailySpent,
            cycleReconciledVarExpenses,
            cycleReconciledExpenses,
            cycleComingExpenses,
            cyclePlannedExpenses,
            cycleStartISO,
            cycleEndISO,
            isOrgMode,
            orgGrossBalance: typeof orgGrossBalance !== 'undefined' ? orgGrossBalance : 0,
            orgAvailableTreasury: typeof orgAvailableTreasury !== 'undefined' ? orgAvailableTreasury : 0,
            orgBudgetTarget: typeof orgBudgetTarget !== 'undefined' ? orgBudgetTarget : 0,
            orgBudgetSpent: typeof orgBudgetSpent !== 'undefined' ? orgBudgetSpent : 0
        };

        // Card 3: Operations to reconcile
        const unreconciledCount = this._getCockpitUnreconciledCount();

        if (isOrgMode) {
            cardsContainer.innerHTML = `
                <div class="cockpit-compact-card clickable" title="${proj.tooltipText}" onclick="window.OverviewView.showCockpitTileInfo('projection')">
                    <div class="cockpit-card-header">
                        <div class="cockpit-card-title">
                            <span class="cockpit-card-icon">🔮</span>
                            <span>${projTitle}</span>
                        </div>
                        ${projBadgeHtml}
                    </div>
                    <div class="cockpit-card-value privacy-blur ${projColorClass}">${formatCurrency(projAmount)}</div>
                    <div class="cockpit-card-sub">${projSubText}</div>
                    ${projNetSubHtml}
                </div>
                <div class="cockpit-compact-card clickable" title="${auditTooltip}" onclick="window.OverviewView.showCockpitTileInfo('audit')">
                    <div class="cockpit-card-header">
                        <div class="cockpit-card-title">
                            <span class="cockpit-card-icon">🧾</span>
                            <span>${auditCardTitle}</span>
                        </div>
                        ${auditBadgeHtml}
                    </div>
                    <div class="cockpit-card-value privacy-blur">${auditValue}</div>
                    <div class="cockpit-card-sub">${auditSubText}</div>
                    <span class="cockpit-card-arrow">→</span>
                </div>
                <div class="cockpit-compact-card clickable" onclick="window.app.loadView('dashboard')" title="${window.i18n ? (window.i18n.t('nav_dashboard') || 'Dashboard') : 'Dashboard'}">
                    <div class="cockpit-card-header">
                        <div class="cockpit-card-title">
                            <span class="cockpit-card-icon">📋</span>
                            <span>${t('cockpit_reconcile_title', 'À rapprocher')}</span>
                        </div>
                        ${this._cockpitApBadgeHtml(true)}
                    </div>
                    <div class="cockpit-card-value">${unreconciledCount}</div>
                    <div class="cockpit-card-sub">${t('cockpit_reconcile_sub', 'opérations en attente')}</div>
                    <span class="cockpit-card-arrow">→</span>
                </div>
            `;
        } else {
            // Net worth (or the selected account's balance), moved here from the former full dashboard
            const selAcc = this._selectedAccountId ? this._accountsMap[this._selectedAccountId] : null;
            const netWorthLabel = selAcc
                ? `${t('overview_balance', 'Solde')} (${escapeHtml(selAcc.name)})`
                : t('overview_net_worth', 'Patrimoine net');
            const netWorthValue = selAcc ? selAcc.balance : stats.net_worth;
            cardsContainer.innerHTML = `
                <div class="cockpit-compact-card clickable" onclick="window.app.loadView('accounts')">
                    <div class="cockpit-card-header">
                        <div class="cockpit-card-title">
                            <span class="cockpit-card-icon">🏦</span>
                            <span>${netWorthLabel}</span>
                        </div>
                    </div>
                    <div class="cockpit-card-value privacy-blur">${formatCurrency(netWorthValue || 0)}</div>
                    <div class="cockpit-card-sub">${selAcc ? t('cockpit_networth_sub_account', 'Solde actuel du compte') : t('cockpit_networth_sub', 'Tous comptes et livrets')}</div>
                    <span class="cockpit-card-arrow">→</span>
                </div>
                <div class="cockpit-compact-card clickable" title="${proj.tooltipText}" onclick="window.OverviewView.showCockpitTileInfo('projection')">
                    <div class="cockpit-card-header">
                        <div class="cockpit-card-title">
                            <span class="cockpit-card-icon">🔮</span>
                            <span>${projTitle}</span>
                        </div>
                        ${projBadgeHtml}
                    </div>
                    <div class="cockpit-card-value privacy-blur ${projColorClass}">${formatCurrency(projAmount)}</div>
                    <div class="cockpit-card-sub">${projSubText}</div>
                    ${projNetSubHtml}
                </div>
                <div class="cockpit-compact-card clickable" onclick="window.app.loadView('dashboard')" title="${window.i18n ? (window.i18n.t('nav_dashboard') || 'Dashboard') : 'Dashboard'}">
                    <div class="cockpit-card-header">
                        <div class="cockpit-card-title">
                            <span class="cockpit-card-icon">📋</span>
                            <span>${t('cockpit_reconcile_title', 'À rapprocher')}</span>
                        </div>
                    </div>
                    <div class="cockpit-card-value">${unreconciledCount}</div>
                    <div class="cockpit-card-sub">${t('cockpit_reconcile_sub', 'opérations en attente')}</div>
                    <span class="cockpit-card-arrow">→</span>
                </div>
            `;
        }

        this._renderCockpitForecast();

        // ── Animate gauge arcs after DOM insert ──
        requestAnimationFrame(() => {
            const size = 180;
            const strokeWidth = 12;
            const radius = (size - strokeWidth) / 2;
            const circumference = 2 * Math.PI * radius;

            const updateArc = (id:string, percent:number, opacity:string) => {
                const arc = document.getElementById(id);
                if (!arc) return;
                arc.style.strokeDashoffset = String(circumference - Math.max(0,percent) / 100 * circumference);
                arc.style.opacity = percent > 0 ? opacity : '0';
            };
            updateArc('cockpitArc_rav', ravPercent, '1');
            updateArc('cockpitArc_rav_planned', showPlannedArc ? plannedPercent : 0, '0.45');
            updateArc('cockpitArc_expenses', expensesPercent, '1');
            updateArc('cockpitArc_expenses_planned', showComingArc ? expensesComingPercent : 0, '0.45');

            const cadenceNeedle = document.getElementById('cockpitNeedle_cadence');
            if (cadenceNeedle) {
                const targetAngle = parseFloat(cadenceNeedle.getAttribute('data-target-angle') || '-90');
                cadenceNeedle.style.transform = `rotate(${targetAngle}deg)`;
            }
        });
    },

    _renderCockpitForecast() {
        const container = document.getElementById('ovCockpitForecast');
        if (!container) return;

        const data = this._forecastSummary;
        if (!data) {
            mountForecastLoading(container);
            return;
        }

        const isOrgMode = window.app?.config?.enable_org_mode === 'true';


        const nm = data.next_month || (data.trajectory_3m?.months?.[1]) || (data.cycle_forecast) || {};
        const monthLabel = nm.month_label || t('cockpit_forecast_next_month_title', 'Mois prochain');
        // Mode personnel : la prochaine période de paie (ses dates en badge) ; mode organisation : le mois prochain
        const byPeriod = !isOrgMode && !!nm.period_start;
        const shortDay = (iso?:string) => new Date(`${iso}T12:00:00`).toLocaleDateString(window.i18n?.lang === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' });
        const forecastTitleKey = byPeriod ? 'cockpit_forecast_next_period_title' : 'cockpit_forecast_next_month_title';
        const forecastTitle = byPeriod ? t('cockpit_forecast_next_period_title', 'Cap sur la prochaine période') : t('cockpit_forecast_next_month_title', 'Cap sur le mois prochain');
        const forecastBadge = byPeriod
            ? t('cockpit_forecast_period_dates', 'Du {start} au {end}').replace('{start}', shortDay(nm.period_start)).replace('{end}', shortDay(nm.period_end))
            : monthLabel;
        const incomeVal = Number(nm.projected_income ?? nm.income ?? 0);
        const fixedVal = Number(nm.fixed_charges ?? nm.fixed_expense ?? 0);
        const varVal = Number(nm.variable_expenses ?? nm.variable_expense ?? nm.variable_allocated ?? 0);
        const baseVarVal = Number(nm.base_variable ?? nm.base_variable_projected ?? varVal);
        const totalExpVal = Number(nm.total_expenses ?? nm.total_expense ?? (fixedVal + varVal));
        const netVal = Number(nm.projected_net ?? nm.net_savings ?? 0);
        const startBalVal = nm.start_balance !== undefined ? Number(nm.start_balance) : null;
        const endBalVal = nm.projected_end_balance !== undefined ? Number(nm.projected_end_balance) : null;
        const optimisticEnd = nm.optimistic_end_balance !== undefined ? Number(nm.optimistic_end_balance) : null;
        const pessimisticEnd = nm.pessimistic_end_balance !== undefined ? Number(nm.pessimistic_end_balance) : null;
        const seasonalPct = Number(nm.seasonal_pct || 0);

        let seasonBadge: {kind:string; text:string};
        const seasonTooltip = t('cockpit_forecast_seasonality_tooltip', 'Modèle de saisonnalité calculé à partir de vos historiques mensuels et des tendances réelles.');
        if (seasonalPct > 0) {
            const tagStr = t('cockpit_forecast_seasonality_tag_high', 'Saisonnalité : +{pct}%').replace('{pct}', String(seasonalPct));
            seasonBadge = {kind:'high', text:'🍂 ' + tagStr};
        } else if (seasonalPct < 0) {
            const tagStr = t('cockpit_forecast_seasonality_tag_low', 'Saisonnalité : {pct}%').replace('{pct}', String(seasonalPct));
            seasonBadge = {kind:'low', text:'🌱 ' + tagStr};
        } else {
            const tagStr = t('cockpit_forecast_seasonality_tag_neutral', 'Saisonnalité neutre');
            seasonBadge = {kind:'neutral', text:'⚖️ ' + tagStr};
        }

        const isSimEnabled = !window.app?.config || (window.app.config.enable_simulator !== 'false' && window.app.config.enable_simulator !== false);
        const simBtnText = isSimEnabled
            ? t('cockpit_forecast_open_simulator', 'Accéder au Simulateur')
            : t('cockpit_forecast_enable_and_open_simulator', 'Activer et accéder au Simulateur');


        const incomeLabel = isOrgMode ? t('cockpit_org_forecast_income', 'Recettes & Subventions') : t('cockpit_forecast_next_month_income', 'Recettes prévues');
        const incomeHint = isOrgMode ? t('cockpit_org_forecast_income_hint', 'Subventions & rentrées attendues') : t('cockpit_forecast_next_month_income_hint', 'Salaires & rentrées attendus');
        const incomeTooltip = isOrgMode ? t('cockpit_org_forecast_income_tooltip', 'Total des subventions, cotisations et rentrées attendues pour le mois prochain.') : t('cockpit_forecast_next_month_income_tooltip', 'Total des salaires et rentrées prévisibles pour le mois prochain selon vos récurrences et votre historique.');

        const fixedLabel = isOrgMode ? t('cockpit_org_forecast_fixed', 'Charges de structure') : t('cockpit_forecast_next_month_fixed', 'Charges fixes prévues');
        const fixedHint = isOrgMode ? t('cockpit_org_forecast_fixed_hint', 'Loyer, contrats, charges récurrentes') : t('cockpit_forecast_next_month_fixed_hint', 'Loyer, crédits, abonnements');
        const fixedTooltip = isOrgMode ? t('cockpit_org_forecast_fixed_tooltip', 'Charges fixes de structure récurrentes (loyer, contrats, assurances, prestations).') : t('cockpit_forecast_next_month_fixed_tooltip', 'Total des charges récurrentes engagées (loyer, abonnements, mensualités, factures).');

        const varLabel = isOrgMode ? t('cockpit_org_forecast_var', 'Dépenses courantes') : t('cockpit_forecast_next_month_variable', 'Dépenses variables estimées');
        const varHint = isOrgMode ? t('cockpit_org_forecast_var_hint', 'Activités & fonctionnement courant') : t('cockpit_forecast_next_month_variable_hint', 'Vie courante (saisonnalité incluse)');
        const varTooltip = isOrgMode ? t('cockpit_org_forecast_variable_tooltip', 'Estimation des dépenses courantes de fonctionnement et projets selon le rythme moyen et la saisonnalité.') : t('cockpit_forecast_next_month_variable_tooltip', 'Estimation des dépenses courantes variables basée sur votre rythme moyen et la saisonnalité du mois.');

        const netLabel = isOrgMode ? t('cockpit_org_forecast_net_result', 'Résultat net estimé') : t('cockpit_forecast_next_month_remaining', 'Marge nette estimée');
        const netHint = isOrgMode ? t('cockpit_org_forecast_net_hint', 'Excédent ou besoin prévisionnel') : t('cockpit_forecast_next_month_remaining_hint', 'Marge nette prévisionnelle');
        const netTooltip = isOrgMode ? t('cockpit_org_forecast_net_tooltip', 'Résultat net estimé (Recettes - Charges de structure - Dépenses courantes) pour le mois prochain.') : t('cockpit_forecast_next_month_remaining_tooltip', 'Capacité d\'épargne ou marge disponible nette en fin de mois (Recettes - Fixes - Variables).');

        // Mémorisation des données des fiches de détail (Modale Info Sheet)
        if (!this._cachedCockpitTileData) this._cachedCockpitTileData = {};

        const coveragePct = (totalExpVal > 0) ? Math.round((incomeVal / totalExpVal) * 100) : 100;
        const fixedPct = (incomeVal > 0) ? Math.round((fixedVal / incomeVal) * 100) : 0;
        const remainingAfterFixed = incomeVal - fixedVal;
        const seasonDiff = Math.round((varVal - baseVarVal) * 100) / 100;

        // 1. Recettes prévues
        this._cachedCockpitTileData['next_month_income'] = {
            icon: '📥',
            title: isOrgMode ? t('cockpit_org_forecast_income', 'Recettes & Subventions') : t('cockpit_forecast_sheet_income_title', 'Recettes prévues'),
            value: `+${formatCurrency(incomeVal)}`,
            valueClass: 'text-green',
            badge: `${monthLabel}`,
            badgeClass: 'badge-success',
            subtitle: `${incomeHint} • ${monthLabel}`,
            rows: [
                { label: t('cockpit_forecast_sheet_ref_month', 'Mois de projection'), value: monthLabel },
                { label: isOrgMode ? t('cockpit_org_forecast_income', 'Subventions & cotisations attendues') : t('cockpit_forecast_next_month_income', 'Recettes et salaires prévus'), value: `+${formatCurrency(incomeVal)}`, valueClass: 'text-green' },
                ...(startBalVal !== null ? [
                    { label: t('cockpit_forecast_sheet_start_balance', 'Solde estimé début de mois'), value: formatCurrency(startBalVal) }
                ] : []),
                { label: t('cockpit_forecast_sheet_coverage_pct', 'Couverture des dépenses du mois'), value: `${coveragePct}%`, valueClass: coveragePct >= 100 ? 'text-green' : 'text-orange' }
            ],
            text: isOrgMode
                ? t('cockpit_org_forecast_income_tooltip', 'Total des subventions, cotisations et rentrées attendues pour le mois prochain.')
                : t('cockpit_forecast_next_month_income_tooltip', 'Total des salaires et rentrées prévisibles pour le mois prochain selon vos récurrences et votre historique.'),
            actionBtnText: t('cockpit_forecast_open_simulator', 'Accéder au Simulateur'),
            onActionClick: openForecastSimulator
        };

        // 2. Charges fixes prévues
        this._cachedCockpitTileData['next_month_fixed'] = {
            icon: '📌',
            title: isOrgMode ? t('cockpit_org_forecast_fixed', 'Charges de structure') : t('cockpit_forecast_sheet_fixed_title', 'Charges fixes prévues'),
            value: `-${formatCurrency(fixedVal)}`,
            valueClass: 'text-main',
            badge: `${fixedPct}% des recettes`,
            badgeClass: fixedPct > 70 ? 'badge-warning' : 'badge-secondary',
            subtitle: `${fixedHint} • ${monthLabel}`,
            rows: [
                { label: t('cockpit_forecast_sheet_ref_month', 'Mois de projection'), value: monthLabel },
                { label: isOrgMode ? t('cockpit_org_forecast_fixed', 'Charges de structure prévues') : t('cockpit_forecast_next_month_fixed', 'Charges fixes engagées'), value: `-${formatCurrency(fixedVal)}`, valueClass: 'text-red' },
                { label: t('cockpit_forecast_sheet_fixed_share', 'Poids sur les recettes du mois'), value: `${fixedPct}%` },
                { label: t('cockpit_forecast_sheet_rem_after_fixed', 'Marge après charges fixes'), value: `${remainingAfterFixed >= 0 ? '+' : ''}${formatCurrency(remainingAfterFixed)}`, valueClass: remainingAfterFixed >= 0 ? 'text-green' : 'text-red' }
            ],
            text: isOrgMode
                ? t('cockpit_org_forecast_fixed_tooltip', 'Charges fixes de structure récurrentes (loyer, contrats, assurances, prestations).')
                : t('cockpit_forecast_next_month_fixed_tooltip', 'Total des charges récurrentes engagées (loyer, abonnements, mensualités, factures).'),
            actionBtnText: t('cockpit_forecast_open_simulator', 'Accéder au Simulateur'),
            onActionClick: openForecastSimulator
        };

        // 3. Dépenses variables estimées
        this._cachedCockpitTileData['next_month_variable'] = {
            icon: '🛒',
            title: isOrgMode ? t('cockpit_org_forecast_var', 'Dépenses courantes') : t('cockpit_forecast_sheet_variable_title', 'Dépenses variables estimées'),
            value: `-${formatCurrency(varVal)}`,
            valueClass: 'text-main',
            badge: seasonalPct !== 0 ? (seasonalPct > 0 ? `🍂 +${seasonalPct}%` : `🌱 ${seasonalPct}%`) : `⚖️ Neutre`,
            badgeClass: seasonalPct > 0 ? 'badge-warning' : (seasonalPct < 0 ? 'badge-success' : 'badge-secondary'),
            subtitle: `${varHint} • ${monthLabel}`,
            rows: [
                { label: t('cockpit_forecast_sheet_ref_month', 'Mois de projection'), value: monthLabel },
                { label: t('cockpit_forecast_next_month_variable', 'Budget variable estimé'), value: `-${formatCurrency(varVal)}`, valueClass: 'text-main' },
                ...(baseVarVal && Math.abs(baseVarVal - varVal) > 0.01 ? [
                    { label: t('cockpit_forecast_sheet_base_var', 'Base moyenne (hors saisonnalité)'), value: formatCurrency(baseVarVal) },
                    { label: t('cockpit_forecast_sheet_season_impact', 'Impact saisonnier estimé'), value: `${seasonDiff > 0 ? '+' : ''}${formatCurrency(seasonDiff)} (${seasonalPct > 0 ? '+' : ''}${seasonalPct}%)`, valueClass: seasonalPct > 0 ? 'text-orange' : 'text-green' }
                ] : []),
                { label: t('cockpit_forecast_sheet_daily_budget', 'Cadence journalière équivalente'), value: `~${formatCurrency(varVal / 30)}/j` }
            ],
            text: isOrgMode
                ? t('cockpit_org_forecast_variable_tooltip', 'Estimation des dépenses courantes de fonctionnement et projets selon le rythme moyen et la saisonnalité.')
                : t('cockpit_forecast_next_month_variable_tooltip', 'Estimation des dépenses courantes variables basée sur votre rythme moyen et la saisonnalité du mois.'),
            actionBtnText: t('cockpit_forecast_open_simulator', 'Accéder au Simulateur'),
            onActionClick: openForecastSimulator
        };

        // 4. Reste à vivre / Résultat net
        this._cachedCockpitTileData['next_month_remaining'] = {
            icon: '💰',
            title: isOrgMode ? t('cockpit_org_forecast_net_result', 'Résultat net estimé') : t('cockpit_forecast_sheet_remaining_title', 'Marge nette estimée'),
            value: `${netVal >= 0 ? '+' : ''}${formatCurrency(netVal)}`,
            valueClass: netVal >= 0 ? 'text-green' : 'text-red',
            badge: netVal >= 0 ? (isOrgMode ? '✨ Excédent' : '✨ Épargne') : (isOrgMode ? '⚠️ Besoin' : '⚠️ Déficit'),
            badgeClass: netVal >= 0 ? 'badge-success' : 'badge-danger',
            subtitle: `${netHint} • ${monthLabel}`,
            rows: [
                { label: t('cockpit_forecast_sheet_ref_month', 'Mois de projection'), value: monthLabel },
                { label: isOrgMode ? t('cockpit_org_forecast_income', 'Recettes prévues') : t('cockpit_forecast_next_month_income', 'Recettes prévues'), value: `+${formatCurrency(incomeVal)}`, valueClass: 'text-green' },
                { label: isOrgMode ? t('cockpit_org_forecast_fixed', 'Charges de structure') : t('cockpit_forecast_next_month_fixed', 'Charges fixes'), value: `-${formatCurrency(fixedVal)}`, valueClass: 'text-red' },
                { label: t('cockpit_forecast_sheet_rem_after_fixed', 'Marge après charges fixes (disponible)'), value: `${formatCurrency(remainingAfterFixed)}`, valueClass: remainingAfterFixed >= 0 ? 'text-main' : 'text-red' },
                { label: isOrgMode ? t('cockpit_org_forecast_var', 'Dépenses courantes') : t('cockpit_forecast_next_month_variable', 'Dépenses variables'), value: `-${formatCurrency(varVal)}`, valueClass: 'text-red' },
                { label: isOrgMode ? t('cockpit_org_forecast_net_result', 'Résultat net estimé') : t('cockpit_forecast_next_month_remaining', 'Marge nette estimée'), value: `${netVal >= 0 ? '+' : ''}${formatCurrency(netVal)}`, valueClass: netVal >= 0 ? 'text-green' : 'text-red' },
                ...(endBalVal !== null ? [
                    { label: t('cockpit_forecast_next_month_end_balance', 'Solde fin de mois estimé'), value: formatCurrency(endBalVal), valueClass: endBalVal >= 0 ? 'text-main' : 'text-red' }
                ] : []),
                ...(optimisticEnd !== null && pessimisticEnd !== null ? [
                    { label: t('cockpit_forecast_sheet_confidence_range', 'Fourchette réaliste (min / max)'), value: `${formatCurrency(pessimisticEnd)} → ${formatCurrency(optimisticEnd)}` }
                ] : [])
            ],
            text: isOrgMode
                ? t('cockpit_org_forecast_net_tooltip', 'Résultat net estimé (Recettes - Charges de structure - Dépenses courantes) pour le mois prochain.')
                : t('cockpit_forecast_next_month_remaining_tooltip', 'Capacité d\'épargne ou marge disponible nette en fin de mois (Recettes - Fixes - Variables).'),
            actionBtnText: t('cockpit_forecast_open_simulator', 'Accéder au Simulateur'),
            onActionClick: openForecastSimulator
        };

        mountForecastCards(container, {
            titleKey:forecastTitleKey, title:forecastTitle, byPeriod, badge:forecastBadge,
            monthHint:byPeriod ? t('cockpit_forecast_period_month_tip', 'Projeté sur {month}, le mois qui couvre le plus de jours de cette période').replace('{month}',monthLabel) : '',
            seasonBadge, seasonTooltip, simulatorLabel:simBtnText, simulatorEnabled:isSimEnabled,
            openSimulator:isSimEnabled ? openForecastSimulator : () => this.enableAndOpenSimulator(),
        }, [
            {key:'income', icon:'📥', label:incomeLabel, hint:incomeHint, tooltip:incomeTooltip, value:'+' + formatCurrency(incomeVal), color:'text-green'},
            {key:'fixed', icon:'📌', label:fixedLabel, hint:fixedHint, tooltip:fixedTooltip, value:'-' + formatCurrency(fixedVal), color:'text-main'},
            {key:'variable', icon:'🛒', label:varLabel, hint:varHint, tooltip:varTooltip, value:'-' + formatCurrency(varVal), color:'text-main'},
            {key:'remaining', icon:'💰', label:netLabel, hint:netHint, tooltip:netTooltip, value:(netVal >= 0 ? '+' : '') + formatCurrency(netVal),
                color:netVal >= 0 ? 'text-green' : 'text-red',
                balance:endBalVal !== null ? {label:t('cockpit_forecast_next_month_end_balance','Solde fin de mois estimé'), value:formatCurrency(endBalVal)} : undefined},
        ], key => this.showCockpitTileInfo('next_month_' + key));
    },
});
