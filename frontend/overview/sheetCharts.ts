import {renderChartPeriods} from './ChartPeriods';
import type {Chart as ChartInstance, ChartDataset} from 'chart.js';
import {controllerMethods} from '../controllerMethods';
import type {LedgerTransaction} from '../transactions/TransactionRow';
import type {CockpitStats, cockpitFinances} from './cockpitFinances';
import type {ForecastMonth} from './cockpitTiles';

declare const Chart: typeof ChartInstance;
interface CurvePoint {date: string; with_income: number; without_income: number}
interface ChartStats extends CockpitStats {
    pay_history?: {date:string}[]; next_pay_amount?:number; daily_ref?:number; budget_target?:number;
    next_month?:ForecastMonth; total_cycle_expenses?:number; total_balance?:number;
    overdraft_warning?: NonNullable<CockpitStats['overdraft_warning']> & {curve?: CurvePoint[]};
}
interface Host {
    _selectedAccountId: string;
    _stats: ChartStats | null;
    _transactions: LedgerTransaction[];
    _forecastSummary?: {next_month?:ForecastMonth; cycle_forecast?:ForecastMonth; trajectory_3m?:{months:ForecastMonth[]}};
    _cockpitGaugeContext?: Record<string,number>;
}

const monthNames = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export const sheetCharts = controllerMethods<Host & typeof cockpitFinances>()({
    _infoSheetChart: null as {destroy():void} | null,
    _renderSheetChart(tileKey: string, period = 'current') {
        const chartSection = document.getElementById('ovSheetChartSection');
        const canvas = document.querySelector<HTMLCanvasElement>('#ovSheetChartCanvas');
        const title = document.getElementById('ovSheetChartTitle');
        if (!title || !chartSection || !canvas || typeof Chart === 'undefined') return;

        if (this._infoSheetChart) {
            this._infoSheetChart.destroy();
            this._infoSheetChart = null;
        }

        const t = (k: string, fb: string) => (window.i18n ? window.i18n.t(k) : null) || fb;
        const isOrgMode = window.app?.config?.enable_org_mode === 'true' || window.app?.config?.enable_org_mode === true;
        const isPrivate = document.body.classList.contains('privacy-mode');
        const isForecastNextMonth = tileKey && tileKey.startsWith('next_month_');
        const periodGroup = document.getElementById('ovSheetPeriodGroup');

        // ── CAS PARTICULIER : CAP SUR LE MOIS PROCHAIN (next_month_*) ──────────
        if (isForecastNextMonth) {
            if (periodGroup) {
                renderChartPeriods(periodGroup, [], period, () => {});
            }

            const today = new Date();
            const curY = today.getFullYear();
            const curM = today.getMonth(); // 0-11

            // 6 barres : 4 mois passés + mois en cours + le mois projeté (le mois prochain, ou en mode personnel celui
            // qui couvre le plus de jours de la prochaine période de paie)
            const fcNext = (this._forecastSummary && this._forecastSummary.next_month) || {};
            const projKey = /^\d{4}-\d{2}$/.test(fcNext.month || '') ? fcNext.month : null;
            const projOffset = projKey ? (parseInt(projKey.slice(0, 4), 10) - curY) * 12 + parseInt(projKey.slice(5, 7), 10) - 1 - curM : 1;
            const monthList = [];
            for (let offset = -4; offset <= 1; offset++) {
                const targetD = new Date(curY, curM + (offset === 1 ? Math.max(1, projOffset) : offset), 1);
                const yyyy = targetD.getFullYear();
                const mm = String(targetD.getMonth() + 1).padStart(2, '0');
                const mKey = `${yyyy}-${mm}`;
                const isNext = offset === 1;
                const isCurrent = offset === 0;
                let label = `${monthNames[targetD.getMonth()]} ${yyyy !== curY ? yyyy : ''}`.trim();
                if (isNext) label += ` (${t('cockpit_chart_legend_projected', 'Prévu')})`;
                else if (isCurrent) label += ` (${t('cockpit_chart_period_current', 'En cours')})`;

                monthList.push({ key: mKey, label, isNext, isCurrent });
            }

            // Agrégation des transactions par mois
            const monthIncome: Record<string, number> = {};
            const monthFixed: Record<string, number> = {};
            const monthVar: Record<string, number> = {};

            const accIdStr = this._selectedAccountId ? String(this._selectedAccountId) : null;
            for (const tx of (this._transactions || [])) {
                if (tx.is_skipped) continue;
                if (tx.cross_profile_status === 'pending') continue;
                if (!tx.date_operation) continue;

                let isIncome = false;
                let isExpense = false;

                if (accIdStr) {
                    const isFrom = String(tx.from_account_id) === accIdStr;
                    const isTo = String(tx.to_account_id) === accIdStr;
                    if (!isFrom && !isTo) continue;
                    isIncome = isTo && !isFrom;
                    isExpense = isFrom && !isTo;
                } else {
                    if (tx.from_account_id && tx.to_account_id) continue;
                    const typeStr = String(tx.type || '');
                    if (typeStr === 'income' || (tx.to_account_id && !tx.from_account_id)) {
                        isIncome = true;
                    } else if (typeStr.startsWith('expense') || (tx.from_account_id && !tx.to_account_id)) {
                        isExpense = true;
                    }
                }

                if (!isIncome && !isExpense) {
                    const typeStr = String(tx.type || '');
                    if (typeStr === 'income') isIncome = true;
                    else if (typeStr.startsWith('expense')) isExpense = true;
                }

                const mKey = String(tx.date_operation).substring(0, 7);
                const amt = Math.abs(parseFloat(String(tx.amount)) || 0);
                const typeStr = String(tx.type || '');
                const isFixed = typeStr === 'expense_fixed' || tx.is_monthly || tx.is_yearly || !!tx.recurrence_id;
                const isVar = isExpense && (typeStr === 'expense_var' || !isFixed);

                if (isIncome) {
                    monthIncome[mKey] = (monthIncome[mKey] || 0) + amt;
                } else if (isExpense) {
                    if (isFixed) monthFixed[mKey] = (monthFixed[mKey] || 0) + amt;
                    if (isVar) monthVar[mKey] = (monthVar[mKey] || 0) + amt;
                }
            }

            // Si un salaire ou revenu récurrent est attendu d'ici la fin du mois en cours et n'est pas encore versé,
            // l'intégrer au revenu du mois en cours pour éviter un déficit artificiel (le salaire n'étant pas une transaction passée).
            const curMonthKey = `${curY}-${String(curM + 1).padStart(2, '0')}`;
            const todayISO = `${curY}-${String(curM + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
            const forecast = this._forecastSummary || {};
            const nextPayDate = this._stats?.next_pay_date || forecast.cycle_forecast?.next_pay_date;
            const nextPayAmount = Number(this._stats?.next_pay_amount || forecast.cycle_forecast?.projected_income || 0);
            const mainAccIdStr = String(this._stats?.main_account_id || '1');

            if (!accIdStr || accIdStr === mainAccIdStr) {
                if (nextPayDate && nextPayAmount > 0 && nextPayDate.startsWith(curMonthKey) && nextPayDate >= todayISO) {
                    monthIncome[curMonthKey] = (monthIncome[curMonthKey] || 0) + nextPayAmount;
                }
            }

            // Données prévisionnelles du mois prochain (extraites de _forecastSummary ou fallback _stats)
            const nm = forecast.next_month || forecast.trajectory_3m?.months?.[1] || forecast.cycle_forecast || this._stats?.next_month || {};
            const nmIncome = Number(nm.projected_income ?? nm.income ?? 0);
            const nmFixed = Number(nm.fixed_charges ?? nm.fixed_expense ?? 0);
            const nmVar = Number(nm.variable_expenses ?? nm.variable_expense ?? nm.variable_allocated ?? 0);
            const nmNet = Number(nm.projected_net ?? nm.net_savings ?? (nmIncome - nmFixed - nmVar));

            let chartTitle = '';
            let metricData = [];
            let bgColors = [];
            let borderColors = [];
            let datasetLabel = '';

            if (tileKey === 'next_month_income') {
                chartTitle = `📥 ${t('cockpit_forecast_sheet_income_title', 'Recettes prévues')} — ${t('cockpit_chart_history_and_forecast', 'Historique & Prévision')}`;
                datasetLabel = t('cockpit_forecast_sheet_income_title', 'Recettes');
                metricData = monthList.map(m => m.isNext ? nmIncome : (Math.round((monthIncome[m.key] || 0) * 100) / 100));
                bgColors = monthList.map(m => m.isNext ? 'rgba(16, 185, 129, 0.85)' : (m.isCurrent ? 'rgba(16, 185, 129, 0.55)' : 'rgba(16, 185, 129, 0.35)'));
                borderColors = monthList.map(m => m.isNext ? '#059669' : '#10b981');
            } else if (tileKey === 'next_month_fixed') {
                chartTitle = `📌 ${t('cockpit_forecast_sheet_fixed_title', 'Charges fixes prévues')} — ${t('cockpit_chart_history_and_forecast', 'Historique & Prévision')}`;
                datasetLabel = t('cockpit_forecast_sheet_fixed_title', 'Charges fixes');
                metricData = monthList.map(m => m.isNext ? nmFixed : (Math.round((monthFixed[m.key] || 0) * 100) / 100));
                bgColors = monthList.map(m => m.isNext ? 'rgba(99, 102, 241, 0.85)' : (m.isCurrent ? 'rgba(99, 102, 241, 0.55)' : 'rgba(99, 102, 241, 0.35)'));
                borderColors = monthList.map(m => m.isNext ? '#4f46e5' : '#6366f1');
            } else if (tileKey === 'next_month_variable') {
                chartTitle = `🛒 ${t('cockpit_forecast_sheet_variable_title', 'Dépenses variables estimées')} — ${t('cockpit_chart_history_and_forecast', 'Historique & Prévision')}`;
                datasetLabel = t('cockpit_forecast_sheet_variable_title', 'Dépenses variables');
                metricData = monthList.map(m => m.isNext ? nmVar : (Math.round((monthVar[m.key] || 0) * 100) / 100));
                bgColors = monthList.map(m => m.isNext ? 'rgba(245, 158, 11, 0.85)' : (m.isCurrent ? 'rgba(245, 158, 11, 0.55)' : 'rgba(245, 158, 11, 0.35)'));
                borderColors = monthList.map(m => m.isNext ? '#d97706' : '#f59e0b');
            } else {
                // next_month_remaining
                chartTitle = `💰 ${t('cockpit_forecast_sheet_remaining_title', 'Reste à vivre estimé')} — ${t('cockpit_chart_history_and_forecast', 'Historique & Prévision')}`;
                datasetLabel = t('cockpit_forecast_sheet_remaining_title', 'Marge nette');
                metricData = monthList.map(m => {
                    if (m.isNext) return nmNet;
                    const inc = monthIncome[m.key] || 0;
                    const exp = (monthFixed[m.key] || 0) + (monthVar[m.key] || 0);
                    return Math.round((inc - exp) * 100) / 100;
                });
                bgColors = metricData.map(v => v >= 0 ? 'rgba(16, 185, 129, 0.7)' : 'rgba(239, 68, 68, 0.7)');
                borderColors = metricData.map(v => v >= 0 ? '#10b981' : '#ef4444');
            }

            title.textContent = chartTitle;
            chartSection.style.display = 'flex';

            this._infoSheetChart = new Chart(canvas, {
                type: 'bar',
                data: {
                    labels: monthList.map(m => m.label),
                    datasets: [{
                        label: datasetLabel,
                        data: metricData,
                        backgroundColor: bgColors,
                        borderColor: borderColors,
                        borderWidth: 1.5,
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 300 },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: 'rgba(15, 23, 42, 0.95)',
                            borderColor: 'rgba(255, 255, 255, 0.1)',
                            borderWidth: 1,
                            padding: 8,
                            titleFont: { size: 11, weight: 700 },
                            bodyFont: { size: 11 },
                            callbacks: {
                                label: (ctx) => {
                                    const val = ctx.raw;
                                    if (val === null || val === undefined) return '';
                                    return `${datasetLabel}: ${isPrivate ? '•••• €' : formatCurrency(Number(val))}`;
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            grid: { color: 'rgba(128, 128, 128, 0.08)' },
                            ticks: {
                                color: 'rgba(148, 163, 184, 0.7)',
                                font: { size: 9 },
                                callback: (v) => isPrivate ? '••••' : formatCurrency(Number(v))
                            }
                        },
                        x: {
                            grid: { display: false },
                            ticks: {
                                color: 'rgba(148, 163, 184, 0.8)',
                                font: { size: 9.5, weight: 500 }
                            }
                        }
                    }
                }
            });
            return;
        }

        // Périodes configurables selon le mode
        const periods = isOrgMode ? [
            { key: 'current', label: t('cockpit_chart_period_month', 'Mois en cours') },
            { key: 'quarter', label: t('cockpit_chart_period_quarter', 'Trimestre') },
            { key: 'year', label: t('cockpit_chart_period_year', 'Exercice') },
            { key: '3m', label: t('cockpit_chart_period_3m', '3 mois') }
        ] : [
            { key: 'current', label: (this._stats?.next_pay_date ? t('cockpit_chart_period_current', 'Période en cours') : t('cockpit_chart_period_month', 'Ce mois')) },
            { key: '30d', label: t('cockpit_chart_period_30d', '30 jours') },
            { key: '3m', label: t('cockpit_chart_period_3m', '3 mois') }
        ];

        // Les fiches « Fin de cycle » et « Risque de découvert » ne regardent que devant, sans fenêtre passée à choisir
        const isCycleProjection = tileKey === 'projection';
        const projection = isCycleProjection && this._stats ? this._calculateProjection(this._stats) : null;
        const overdraftCurve = tileKey === 'hero_overdraft' ? (this._stats?.overdraft_warning?.curve || []) : null;

        if (periodGroup && (isCycleProjection || overdraftCurve)) {
            renderChartPeriods(periodGroup, [], period, () => {});
        } else if (periodGroup) {
            renderChartPeriods(periodGroup, periods, period, value => this._renderSheetChart(tileKey, value));
        }

        // Calcul des dates début et fin
        const today = new Date();
        const todayISO = this._getTodayISO(today);
        let startDate, endDate;

        if (projection) {
            startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            const [cy, cm, cd] = projection.cutoffDate.split('-').map(Number);
            endDate = new Date(cy, cm - 1, cd);
            if (endDate < startDate) endDate = new Date(startDate);
        } else if (overdraftCurve) {
            const toDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
            startDate = overdraftCurve.length ? toDate(overdraftCurve[0].date) : new Date(today);
            endDate = overdraftCurve.length ? toDate(overdraftCurve[overdraftCurve.length - 1].date) : new Date(today);
        } else if (period === 'current') {
            if (this._stats?.next_pay_date && !isOrgMode) {
                endDate = new Date(this._stats.next_pay_date);
                let prevPayDateStr = null;
                if (Array.isArray(this._stats.pay_history)) {
                    for (const p of this._stats.pay_history) {
                        if (p.date && p.date < this._stats.next_pay_date && p.date <= todayISO) {
                            prevPayDateStr = p.date;
                            break;
                        }
                    }
                }
                if (prevPayDateStr) {
                    startDate = new Date(prevPayDateStr);
                } else {
                    startDate = new Date(endDate.getTime() - 30 * 86400000);
                }
            } else {
                startDate = new Date(today.getFullYear(), today.getMonth(), 1);
                endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            }
        } else if (period === '30d') {
            startDate = new Date(today.getTime() - 30 * 86400000);
            endDate = new Date(today);
        } else if (period === 'quarter') {
            const qMonth = Math.floor(today.getMonth() / 3) * 3;
            startDate = new Date(today.getFullYear(), qMonth, 1);
            endDate = new Date(today.getFullYear(), qMonth + 3, 0);
        } else if (period === 'year') {
            startDate = new Date(today.getFullYear(), 0, 1);
            endDate = new Date(today.getFullYear(), 11, 31);
        } else if (period === '3m') {
            startDate = new Date(today.getTime() - 90 * 86400000);
            endDate = new Date(today);
        } else {
            startDate = new Date(today.getTime() - 30 * 86400000);
            endDate = new Date(today);
        }

        // Génération du calendrier journalier
        const dateList: {iso: string; label: string}[] = [];
        const cur = new Date(startDate);
        let guard = 0;
        while (cur <= endDate && guard < 370) {
            guard++;
            const yyyy = cur.getFullYear();
            const mm = String(cur.getMonth() + 1).padStart(2, '0');
            const dd = String(cur.getDate()).padStart(2, '0');
            const iso = `${yyyy}-${mm}-${dd}`;
            const dLabel = `${cur.getDate()} ${monthNames[cur.getMonth()]}`;
            dateList.push({ iso, label: dLabel });
            cur.setDate(cur.getDate() + 1);
        }

        if (dateList.length === 0) {
            chartSection.style.display = 'none';
            return;
        }

        // Agrégation des opérations
        const dailyExpenses: Record<string, number> = {};
        const dailyVarExpenses: Record<string, number> = {};
        const dailyReconciled: Record<string, number> = {};
        const dailyIncome: Record<string, number> = {};

        for (const item of dateList) {
            dailyExpenses[item.iso] = 0;
            dailyVarExpenses[item.iso] = 0;
            dailyReconciled[item.iso] = 0;
            dailyIncome[item.iso] = 0;
        }

        const accIdStr = this._selectedAccountId ? String(this._selectedAccountId) : null;
        const mainAccIdStr = this._stats?.main_account_id ? String(this._stats.main_account_id) : accIdStr;
        const targetAccId = tileKey === 'rav' ? (accIdStr || mainAccIdStr) : accIdStr;

        for (const tx of (this._transactions || [])) {
            if (tx.is_skipped) continue;
            if (tx.cross_profile_status === 'pending') continue;
            if (!tx.date_operation) continue;
            const txDate = String(tx.date_operation).substring(0, 10);
            if (dailyExpenses[txDate] === undefined) continue;

            let isIncoming = false;
            let isOutgoing = false;

            if (targetAccId) {
                const isFrom = String(tx.from_account_id) === targetAccId;
                const isTo = String(tx.to_account_id) === targetAccId;
                if (!isFrom && !isTo) continue;
                isIncoming = isTo && !isFrom;
                isOutgoing = isFrom && !isTo;
            } else {
                if (tx.from_account_id && tx.to_account_id) continue;
                const typeStr = String(tx.type || '');
                if (typeStr === 'income' || (tx.to_account_id && !tx.from_account_id)) {
                    isIncoming = true;
                } else if (typeStr.startsWith('expense') || (tx.from_account_id && !tx.to_account_id)) {
                    isOutgoing = true;
                }
            }

            if (!isIncoming && !isOutgoing) {
                const typeStr = String(tx.type || '');
                if (typeStr === 'income') isIncoming = true;
                else isOutgoing = true;
            }

            const amt = Math.abs(parseFloat(String(tx.amount)) || 0);
            const typeStr = String(tx.type || '');
            const isFixed = typeStr === 'expense_fixed' || tx.is_monthly || tx.is_yearly || !!tx.recurrence_id;
            const isVar = isOutgoing && (typeStr === 'expense_var' || !isFixed);

            if (isIncoming) {
                dailyIncome[txDate] += amt;
            } else if (isOutgoing) {
                dailyExpenses[txDate] += amt;
                if (isVar) dailyVarExpenses[txDate] += amt;
                if (tx.reconciliation_date) dailyReconciled[txDate] += amt;
            }
        }

        // Configuration selon la carte (tileKey)
        let chartTitle = '📈 Tendance';
        let datasets: ChartDataset<'line' | 'bar'>[] = [];
        let chartType: 'line' | 'bar' = 'line';

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const primaryGradient = ctx.createLinearGradient(0, 0, 0, 150);
        primaryGradient.addColorStop(0, 'rgba(99, 102, 241, 0.35)');
        primaryGradient.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

        const greenGradient = ctx.createLinearGradient(0, 0, 0, 150);
        greenGradient.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
        greenGradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

        if (tileKey === 'cadence') {
            chartType = 'bar';
            chartTitle = `⏱️ ${t('cockpit_chart_title_cadence', 'Rythme des dépenses')} (€/j)`;
            const dailyRef = this._cockpitGaugeContext?.dailyRef || this._stats?.daily_ref || 50;

            datasets = [
                {
                    type: 'bar',
                    label: t('cockpit_chart_legend_daily_spent', 'Dépenses du jour'),
                    data: dateList.map(item => item.iso <= todayISO ? (isOrgMode ? dailyExpenses[item.iso] : dailyVarExpenses[item.iso]) : null),
                    backgroundColor: 'rgba(99, 102, 241, 0.5)',
                    borderColor: '#6366f1',
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    type: 'line',
                    label: `${t('cockpit_chart_legend_daily_ref', 'Rythme cible')} (${formatCurrency(dailyRef)}/j)`,
                    data: dateList.map(() => dailyRef),
                    borderColor: '#f59e0b',
                    borderDash: [5, 4],
                    pointRadius: 0,
                    borderWidth: 2,
                    fill: false
                }
            ];
        } else if (tileKey === 'rav') {
            chartTitle = isOrgMode
                ? `🏦 ${t('cockpit_chart_title_treasury', 'Trajectoire de trésorerie')}`
                : `💰 ${t('cockpit_chart_title_rav', 'Trajectoire du reste à vivre')}`;

            if (!isOrgMode) {
                // ── Reconstitution dynamique au fil de l'eau du Reste à vivre ──
                const currentRav = (this._stats?.rest_to_live !== undefined)
                    ? Number(this._stats.rest_to_live)
                    : (this._cockpitGaugeContext?.ravAmount || 0);

                const ravSeries = new Array(dateList.length).fill(null);
                const todayIdx = dateList.findIndex(item => item.iso === todayISO);
                const effectiveTodayIdx = todayIdx >= 0 ? todayIdx : (dateList[dateList.length - 1].iso < todayISO ? dateList.length - 1 : 0);

                let runningRav = currentRav;
                ravSeries[effectiveTodayIdx] = Math.round(runningRav * 100) / 100;

                // Remontée chronologique vers le passé
                for (let i = effectiveTodayIdx; i > 0; i--) {
                    const curItem = dateList[i];
                    runningRav = runningRav + (dailyVarExpenses[curItem.iso] || 0) - (dailyIncome[curItem.iso] || 0);
                    ravSeries[i - 1] = Math.round(runningRav * 100) / 100;
                }

                datasets = [
                    {
                        type: 'line',
                        label: t('cockpit_chart_title_rav', 'Reste à vivre disponible'),
                        data: ravSeries,
                        borderColor: '#10b981',
                        backgroundColor: greenGradient,
                        fill: true,
                        tension: 0.2,
                        pointRadius: dateList.length <= 31 ? 2.5 : 0,
                        pointHoverRadius: 5
                    },
                    {
                        type: 'line',
                        label: 'Seuil 0 €',
                        data: dateList.map(() => 0),
                        borderColor: 'rgba(239, 68, 68, 0.45)',
                        borderDash: [4, 4],
                        borderWidth: 1.5,
                        pointRadius: 0,
                        fill: false
                    }
                ];
            } else {
                // Mode Organisation : cumul trésorerie
                let runningBalance = (this._stats?.total_balance || 0);
                let deltaAfter = 0;
                for (const item of dateList) {
                    if (item.iso <= todayISO) {
                        deltaAfter += ((dailyIncome[item.iso] || 0) - (dailyExpenses[item.iso] || 0));
                    }
                }
                let balance = runningBalance - deltaAfter;
                const series = [];
                for (const item of dateList) {
                    if (item.iso <= todayISO) {
                        balance += ((dailyIncome[item.iso] || 0) - (dailyExpenses[item.iso] || 0));
                        series.push(Math.round(balance * 100) / 100);
                    } else {
                        series.push(null);
                    }
                }

                datasets = [
                    {
                        type: 'line',
                        label: t('cockpit_org_sheet_treasury_title', 'Trésorerie nette'),
                        data: series,
                        borderColor: '#6366f1',
                        backgroundColor: primaryGradient,
                        fill: true,
                        tension: 0.25,
                        pointRadius: dateList.length <= 31 ? 2 : 0
                    }
                ];
            }
        } else if (tileKey === 'expenses') {
            chartTitle = isOrgMode
                ? `📊 ${t('cockpit_chart_title_budget', 'Exécution budgétaire')}`
                : `💳 ${t('cockpit_chart_title_expenses', 'Cumul des dépenses')}`;

            let runningSum = 0;
            const cumSeries = [];
            for (const item of dateList) {
                if (item.iso <= todayISO) {
                    runningSum += (dailyReconciled[item.iso] || 0);
                    cumSeries.push(Math.round(runningSum * 100) / 100);
                } else {
                    cumSeries.push(null);
                }
            }

            const totalLimit = isOrgMode
                ? (this._cockpitGaugeContext?.orgBudgetTarget || this._stats?.budget_target || 0)
                : (this._cockpitGaugeContext?.totalCycleExpenses || this._stats?.total_cycle_expenses || (runningSum * 1.2));

            datasets = [
                {
                    type: 'line',
                    label: t('cockpit_chart_legend_cumulative', 'Dépenses cumulées'),
                    data: cumSeries,
                    borderColor: '#a855f7',
                    backgroundColor: 'rgba(168, 85, 247, 0.2)',
                    fill: true,
                    tension: 0.3,
                    pointRadius: dateList.length <= 31 ? 2 : 0
                }
            ];

            if (totalLimit > 0) {
                datasets.push({
                    type: 'line',
                    label: t('cockpit_chart_legend_budget_ceiling', 'Plafond prévu'),
                    data: dateList.map(() => totalLimit),
                    borderColor: 'rgba(148, 163, 184, 0.7)',
                    borderDash: [5, 4],
                    pointRadius: 0,
                    borderWidth: 1.5,
                    fill: false
                });
            }
        } else if (projection) {
            // Même calcul que le chiffre de la fiche : le dernier point est le solde annoncé
            chartTitle = `🔮 ${t('cockpit_chart_title_projection', 'Solde bancaire prévisionnel')}`;
            let running = projection.baseBalance;
            const projectedSeries = dateList.map(item => {
                running += projection.dailyFlows[item.iso] || 0;
                return Math.round(running * 100) / 100;
            });

            datasets = [
                {
                    type: 'line',
                    label: t('cockpit_chart_legend_projected_balance', 'Solde projeté'),
                    data: projectedSeries,
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.12)',
                    fill: true,
                    stepped: 'after',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 5
                },
                {
                    type: 'line',
                    label: 'Seuil 0 €',
                    data: dateList.map(() => 0),
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                    borderDash: [4, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    fill: false
                }
            ];
        } else if (overdraftCurve) {
            // Les deux simulations du serveur : le dernier point « sans recettes » est le creux annoncé
            chartTitle = `🔮 ${t('cockpit_chart_title_projection', 'Solde bancaire prévisionnel')}`;
            const byDate: Record<string, CurvePoint> = {};
            for (const point of overdraftCurve) byDate[point.date] = point;
            const series = (field: 'without_income' | 'with_income') => dateList.map(item => byDate[item.iso] ? byDate[item.iso][field] : null);

            datasets = [
                {
                    type: 'line',
                    label: t('cockpit_chart_legend_without_income', 'Sans recettes'),
                    data: series('without_income'),
                    borderColor: '#f97316',
                    borderWidth: 2,
                    stepped: 'after',
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    fill: false
                },
                {
                    type: 'line',
                    label: t('cockpit_chart_legend_with_income', 'Avec les recettes prévues'),
                    data: series('with_income'),
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.12)',
                    borderWidth: 2,
                    stepped: 'after',
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    fill: true
                },
                {
                    type: 'line',
                    label: 'Seuil 0 €',
                    data: dateList.map(() => 0),
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                    borderDash: [4, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    fill: false
                }
            ];
        } else {
            // Autres cartes secondaires : solde réel simple
            chartTitle = `🔮 ${t('cockpit_chart_title_projection', 'Solde bancaire')}`;
            let currentBal = this._stats?.total_balance || 0;
            let sumTx = 0;
            for (const item of dateList) {
                if (item.iso <= todayISO) sumTx += ((dailyIncome[item.iso] || 0) - (dailyExpenses[item.iso] || 0));
            }
            let bal = currentBal - sumTx;
            const balSeries = [];
            for (const item of dateList) {
                if (item.iso <= todayISO) {
                    bal += ((dailyIncome[item.iso] || 0) - (dailyExpenses[item.iso] || 0));
                    balSeries.push(Math.round(bal * 100) / 100);
                } else {
                    balSeries.push(null);
                }
            }

            datasets = [
                {
                    type: 'line',
                    label: t('cockpit_chart_title_projection', 'Solde bancaire'),
                    data: balSeries,
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.2)',
                    fill: true,
                    tension: 0.3,
                    pointRadius: dateList.length <= 31 ? 2 : 0
                }
            ];
        }

        // Affichage du titre et de la section
        title.textContent = chartTitle;
        chartSection.style.display = 'flex';

        // Création de l'instance Chart.js
        this._infoSheetChart = new Chart(canvas, {
            type: chartType,
            data: {
                labels: dateList.map(item => item.label),
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 300 },
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: datasets.length > 1,
                        position: 'top',
                        labels: {
                            boxWidth: 8,
                            boxHeight: 8,
                            color: 'rgba(148, 163, 184, 0.85)',
                            font: { size: 10, weight: 600 }
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.95)',
                        borderColor: 'rgba(255, 255, 255, 0.1)',
                        borderWidth: 1,
                        padding: 8,
                        titleFont: { size: 11, weight: 700 },
                        bodyFont: { size: 11 },
                        callbacks: {
                            label: (context) => {
                                const val = context.raw;
                                if (val === null || val === undefined) return '';
                                const formatted = isPrivate ? '•••• €' : formatCurrency(Number(val));
                                return `${context.dataset.label || ''}: ${formatted}`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: tileKey === 'cadence',
                        grid: { color: 'rgba(128, 128, 128, 0.08)' },
                        ticks: {
                            color: 'rgba(148, 163, 184, 0.7)',
                            font: { size: 9 },
                            callback: (v) => isPrivate ? '••••' : formatCurrency(Number(v))
                        }
                    },
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: 'rgba(148, 163, 184, 0.8)',
                            font: { size: 9.5, weight: 500 },
                            maxRotation: 0,
                            autoSkip: true,
                            maxTicksLimit: 6
                        }
                    }
                }
            }
        });
    },

});
