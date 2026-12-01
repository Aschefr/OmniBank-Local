import {controllerMethods} from '../controllerMethods';
import type {Category} from '../categories/types';
import {envelopeBarFill, savingsAfterOverflow, type SavingsOverflow} from '../budgets/envelopeTotals';
import {paySettings, setDisplay} from './paySettings';
import type {SidebarAccountsProps} from './SidebarAccounts';
import {mountSidebarAccounts} from './mountSidebarAccounts';
interface EnvelopeRow {label:string; sub?:string; spent:number;planned:number;limit:number;tone?:string;onclick:string;title?:string}
interface Subtotal {target?:number; expenses?:number; reconciled_expenses?:number; accent_color?:string; account_names?:string[]}
type PayHistory = Window['app']['payHistory'];
interface Stats {
    liquid_net_worth?:number; loan_total?:number; rest_to_live:number; rest_to_live_with_income?:number;
    next_pay_date?:string; next_pay_amount:number; pay_history?:PayHistory; pay_periods?:Window['app']['payPeriods'];
    is_pay_validated?:boolean; validated_pay_date?:string; is_pay_override?:boolean; unreconciled_income?:number;
    unreconciled_expenses?:number; total_unreconciled_expenses?:number;
    savings_overflow?:SavingsOverflow & {fully_consumed?:boolean};
    budget_display?:{period_kind?:string;fixed_excluded?:Record<string,number>;show_totals?:boolean};
    budget_summary?:Record<string,Subtotal & {accounts?:Record<string,Subtotal>}>;
    budget_pinned?:{id:number;name:string;spent_to_date?:number;planned?:number;budget_amount?:number;status?:string;is_fixed_charges?:boolean;period?:string;end_date?:string}[];
    savings_details?:{id:number;name:string;is_closed?:boolean;balance?:number;goal?:number}[];
    overdraft_warning?:{transaction_id:number;date:string;transaction_description:string;projected_balance:number;
        covered_by_income?:boolean;planned_income_before_risk?:number;planned_income_total?:number;projected_balance_with_income?:number};
}
interface Host {
    config:Record<string,unknown>; loadView(view:string):void; accounts:SidebarAccountsProps['accounts'];
    dashboardStats:Stats; sidebarAccountsScreen?: ReturnType<typeof mountSidebarAccounts>;
    isPayValidated?:boolean; validatedPayDate?:string; sidebarBudgetItems:{key:string;label:string}[];
}
function setField(id:string, value:unknown) {
    const el = document.querySelector<HTMLInputElement|HTMLSelectElement>('#'+id);
    if (el) el.value = String(value ?? '');
}
export const sidebar = controllerMethods<Host>()({
    ...paySettings,
    updateNavToggles() {
        const isAiEnabled = Boolean(this.config && (this.config.enable_ai === 'true' || this.config.enable_ai === true));
        document.querySelectorAll<HTMLElement>('.nav-btn[data-view="chat"]').forEach(btn => {
            btn.style.display = isAiEnabled ? '' : 'none';
            btn.classList.toggle('is-hidden', !isAiEnabled);
        });

        const isSimEnabled = !this.config || (this.config.enable_simulator !== 'false' && this.config.enable_simulator !== false);
        document.querySelectorAll<HTMLElement>('.nav-btn[data-view="simulator"]').forEach(btn => {
            btn.style.display = isSimEnabled ? '' : 'none';
            btn.classList.toggle('is-hidden', !isSimEnabled);
        });
    },

    showUnreconciledBeforePay() {
        const payDate = window.app.nextPayDate || window.OverviewView?._stats?.next_pay_date;
        if (window.TimelineView) {
            window.TimelineView.pendingFilter = {
                unreconciledBeforeDate: payDate || true
            };
        }
        this.loadView('dashboard');
    },

    renderSidebarAccounts() {
        const container = document.getElementById('sidebarAccountsCard');
        if (!container) return;
        const props:SidebarAccountsProps = {
            accounts: this.accounts || [], stats: this.dashboardStats || {},
            initialMode: localStorage.getItem('omnibank_sidebar_acc_mode'),
            persist: mode => localStorage.setItem('omnibank_sidebar_acc_mode', mode),
            t: key => window.i18n.t(key), money: formatCurrency,
        };
        if (this.sidebarAccountsScreen) this.sidebarAccountsScreen.update(props);
        else this.sidebarAccountsScreen = mountSidebarAccounts(container, props);
    },

    async refreshSidebar() {
        try {
            // PERF: Fetch accounts and dashboard stats in parallel
            const [accounts, stats] = await Promise.all([
                API.get<SidebarAccountsProps['accounts']>('/api/stats/accounts'),
                API.get<Stats>('/api/stats/dashboard')
            ]);
            this.accounts = accounts;
            this.dashboardStats = stats;

            this.renderSidebarAccounts();

            this.isPayValidated = stats.is_pay_validated;
            this.validatedPayDate = stats.validated_pay_date;

            const valRestToLive = document.getElementById('valRestToLive');
            if (!valRestToLive) return;
            valRestToLive.textContent = formatCurrency(stats.rest_to_live);

            // Color-code Rest to Live based on savings consumption
            if (stats.savings_overflow) {
                if (stats.savings_overflow.fully_consumed) {
                    valRestToLive.style.color = '#ef4444'; // Red: overdraft warning
                } else {
                    valRestToLive.style.color = '#f59e0b'; // Orange: consuming savings
                }
            } else {
                valRestToLive.style.color = ''; // Default green
            }

            const valRestToLiveSub = document.getElementById('valRestToLiveSub');
            if (valRestToLiveSub) {
                const inc = stats.unreconciled_income || 0;
                if (inc > 0) {
                    valRestToLiveSub.style.display = 'block';
                    valRestToLiveSub.style.color = '#10b981';
                    const ravWithInc = (stats.rest_to_live_with_income !== undefined) ? stats.rest_to_live_with_income : (stats.rest_to_live + inc);
                    const subText = window.i18n.tp ? window.i18n.tp('overview_rav_planned_income', { income: formatCurrency(inc), total: formatCurrency(ravWithInc) }) : `+${formatCurrency(inc)} prévus (→ ${formatCurrency(ravWithInc)})`;
                    valRestToLiveSub.textContent = subText;
                    const tooltip = window.i18n.tp ? window.i18n.tp('overview_rav_planned_income_tooltip', { income: formatCurrency(inc), total: formatCurrency(ravWithInc) }) : `Reste à vivre avec encaissement des recettes prévues (+${formatCurrency(inc)}) : ${formatCurrency(ravWithInc)}`;
                    valRestToLiveSub.title = tooltip;
                } else {
                    valRestToLiveSub.style.display = 'none';
                    valRestToLiveSub.textContent = '';
                }
            }

            // Load base config early to check Org Mode
            const configs = window.app.config || await API.get<Record<string,unknown>>('/api/config/');
            const isOrgMode = configs.enable_org_mode === 'true' || configs.enable_org_mode === true;

            // Unreconciled expenses box
            const valUnreconciled = document.getElementById('valUnreconciled');
            const valPlannedExpenses = document.getElementById('valPlannedExpenses');
            if (valUnreconciled && !isOrgMode) {
                valUnreconciled.textContent = formatCurrency(stats.unreconciled_expenses || 0);
                setDisplay('unreconciledBox','flex');
                setDisplay('plannedExpensesBox','none');
            } else if (isOrgMode) {
                setDisplay('unreconciledBox','none');
                if (valPlannedExpenses) {
                    valPlannedExpenses.textContent = formatCurrency(stats.total_unreconciled_expenses || 0);
                    setDisplay('plannedExpensesBox','flex');
                }
            } else if (valUnreconciled) {
                setDisplay('unreconciledBox','none');
                setDisplay('plannedExpensesBox','none');
            }

            // Next Paycheck UI
            const payAmtSpan = document.getElementById('valNextPayAmount');
            const payDateDiv = document.getElementById('valNextPayDate');
            const nextPayBox = document.getElementById('nextPayBox');
            if (stats.next_pay_date && payAmtSpan && payDateDiv && !isOrgMode) {
                if (nextPayBox) nextPayBox.style.display = '';
                payAmtSpan.textContent = formatCurrency(stats.next_pay_amount);

                const isManualSkip = stats.is_pay_validated;
                payDateDiv.textContent = formatDate(stats.next_pay_date) + (stats.is_pay_override ? ' ' + window.i18n.t('msg_manual') : '');

                const btnSkip = document.getElementById('btnSkipPayPeriod');
                if (btnSkip) {
                    if (isManualSkip) {
                        btnSkip.textContent = '⏪';
                        btnSkip.setAttribute('data-i18n-title', 'tooltip_cancel_skip_pay_period');
                        btnSkip.setAttribute('title', window.i18n.t('tooltip_cancel_skip_pay_period') || 'Cancel skip to next period');
                    } else {
                        btnSkip.textContent = '⏭️';
                        btnSkip.setAttribute('data-i18n-title', 'tooltip_skip_pay_period');
                        btnSkip.setAttribute('title', window.i18n.t('tooltip_skip_pay_period') || 'Skip to next period');
                    }
                }

                // Store globally for timeline filtering and history modal
                window.app.nextPayDate = stats.next_pay_date;
                window.app.nextPayAmount = stats.next_pay_amount;
                window.app.payHistory = stats.pay_history || [];
                // Périodes de paie du serveur (mêmes bornes que le Cockpit) : bornes du Journal
                window.app.payPeriods = stats.pay_periods || [];

                // Pre-fill modal
                setField('overridePayDate', stats.next_pay_date);
                setField('overridePayAmount', stats.next_pay_amount);
            } else if (nextPayBox) {
                nextPayBox.style.display = 'none';
            }

            // Rest to Live label
            const restLabel = document.getElementById('restToLiveLabel');
            if (restLabel) {
                if (isOrgMode) {
                    restLabel.textContent = window.i18n.t('stat_can_spend');
                    restLabel.removeAttribute('data-i18n'); // prevent i18n from overriding
                } else {
                    restLabel.textContent = window.i18n.t('stat_rest_to_live');
                    restLabel.setAttribute('data-i18n', 'stat_rest_to_live');
                }
            }

            // Enveloppes : épinglées puis totaux par période (mêmes libellés et mêmes règles que la page Budgets)
            const barsContainer = document.getElementById('sidebarBudgetBars');
            if (barsContainer) {
                const t = (key:string, fallback:string) => window.i18n.t(key) || fallback;
                const display = stats.budget_display || {};
                const summary = stats.budget_summary || {};
                const pinned = stats.budget_pinned || [];
                let customLabels:Record<string,string> = {};
                try { customLabels = JSON.parse(String(this.config?.budget_sidebar_labels || '{}')) || {}; } catch (e) { customLabels = {}; }
                // Éléments affichés (clé + nom d'origine), repris par « Personnaliser l'affichage » pour les renommer
                const items:{key:string;label:string}[] = [];
                const todayIso = new Date().toISOString().slice(0, 10);
                const esc = window.escapeHtml;
                const toneOf = (pct:number) => pct > 100 ? 'over' : pct >= 90 ? 'near' : 'ok';

                // Une ligne compacte : nom, barre (dépensé + prévu en hachuré), montants et pourcentage
                const row = ({ label, sub, spent, planned, limit, tone, onclick, title }: EnvelopeRow) => {
                    const pct = limit > 0 ? (spent / limit) * 100 : 0;
                    const plannedPct = limit > 0 ? (planned / limit) * 100 : 0;
                    const tn = tone || toneOf(pct);
                    return `
                    <button type="button" class="sb-env bv-tone-${tn}" onclick="${onclick}"${title ? ` title="${esc(title)}"` : ''}>
                        <span class="sb-env-name">${label}${sub ? `<span class="sb-env-sub">${sub}</span>` : ''}</span>
                        <span class="bv-env-bar">
                            ${envelopeBarFill(pct, plannedPct)}
                        </span>
                        <span class="sb-env-foot">
                            <span class="privacy-blur"><strong>${formatCurrency(spent)}</strong> / ${formatCurrency(limit)}</span>
                            <span class="sb-env-pct">${Math.round(pct)} %</span>
                        </span>
                    </button>`;
                };

                let envRows = pinned.map(b => (items.push({ key: `env:${b.id}`, label: b.name }), row({
                    label: esc(customLabels[`env:${b.id}`] || b.name),
                    spent: b.spent_to_date || 0,
                    planned: b.planned || 0,
                    limit: b.budget_amount || 0,
                    // Charges prévues et enveloppes terminées ne signalent que le dépassement, comme sur la page
                    tone: b.status === 'over' ? 'over'
                        : (b.is_fixed_charges || (b.period === 'custom' && b.end_date && b.end_date < todayIso)) ? 'fixed'
                        : b.status === 'near' ? 'near' : 'ok',
                    onclick: `window.app.scrollToBudget(${b.id}, 'budgets')`,
                }))).join('');

                if (display.show_totals !== false) {
                    const totalLabel = (p:string) => p === 'monthly'
                        ? (display.period_kind === 'cycle' ? t('bv_total_cycle', 'Total du cycle') : t('bv_total_month', 'Total du mois'))
                        : p === 'yearly' ? t('bv_total_yearly', 'Total annuel')
                        : p === 'custom' ? t('bv_total_dated', 'Enveloppes datées')
                        : t('bv_total_long', 'Long terme');
                    let totalRows = '';
                    for (const period of ['monthly', 'yearly', 'indefinite', 'custom']) {
                        const data = summary[period];
                        if (!data) continue;
                        for (const [key, sub] of Object.entries(data.accounts || { __global__: data })) {
                            let label = totalLabel(period), subLabel = '';
                            if (key !== '__global__') {
                                const accent = sub.accent_color || 'var(--accent)';
                                label = (sub.account_names || []).map(n => `<span class="bv-env-account" style="--acc:${accent}">${esc(n)}</span>`).join(' ');
                                subLabel = totalLabel(period);
                            }
                            const itemKey = `total:${period}:${key}`;
                            items.push({ key: itemKey, label: key === '__global__' ? totalLabel(period) : `${(sub.account_names || []).join(' + ')} · ${totalLabel(period)}` });
                            if (customLabels[itemKey]) { label = esc(customLabels[itemKey]); subLabel = ''; }
                            const withoutFixed = (display.fixed_excluded || {})[period] > 0;
                            totalRows += row({
                                label, sub: subLabel,
                                spent: sub.reconciled_expenses || 0,
                                planned: Math.max((sub.expenses || 0) - (sub.reconciled_expenses || 0), 0),
                                limit: sub.target || 0,
                                onclick: `window.app.scrollToBudgetSection('${period}', '${key}')`,
                                title: withoutFixed ? t('bv_total_without_fixed', 'hors charges prévues') : '',
                            });
                        }
                    }
                    if (envRows && totalRows) totalRows = `<hr class="sb-env-sep">${totalRows}`;
                    envRows += totalRows;
                }

                let barsHtml = envRows ? `
                <div class="stat-box sb-envs">
                    <span class="stat-label">${t('sb_envelopes', 'Enveloppes')}</span>
                    ${envRows}
                </div>` : '';

                // Tirelires : solde face à l'objectif (part provisoirement retirée en clair)
                const savingsDetails = (stats.savings_details || []).filter(s => !s.is_closed);
                const overflow = stats.savings_overflow;
                if (savingsDetails.length > 0) {
                    const savRows = savingsDetails.map(sav => {
                        const balance = sav.balance || 0;
                        const goal = sav.goal || 0;
                        const {withdrawn:tempWithdrawn, effective} = savingsAfterOverflow(balance, overflow);
                        const pct = goal > 0 ? Math.min(Math.max(effective / goal, 0) * 100, 100) : 0;
                        const ghostPct = goal > 0 ? Math.min((balance / goal) * 100, 100) : 0;
                        return `
                        <button type="button" class="sb-env bv-tone-ok" data-sidebar-budget-id="${sav.id}" onclick="window.app.scrollToBudget(${sav.id}, 'budgets')">
                            <span class="sb-env-name">${esc(sav.name)}</span>
                            <span class="bv-env-bar">
                                ${tempWithdrawn > 0 ? `<span class="bv-env-fill sb-env-ghost" style="width:${ghostPct}%"></span>` : ''}
                                <span class="bv-env-fill" style="width:${pct}%"></span>
                            </span>
                            <span class="sb-env-foot">
                                <span class="privacy-blur"><strong>${formatCurrency(effective)}</strong> / ${formatCurrency(goal)}</span>
                                ${tempWithdrawn > 0
                                    ? `<span class="sb-env-pct sb-env-withdrawn privacy-blur" title="${esc(t('savings_temp_withdrawn', 'Provisoirement retiré'))}">−${formatCurrency(tempWithdrawn)}</span>`
                                    : `<span class="sb-env-pct">${Math.round(pct)} %</span>`}
                            </span>
                        </button>`;
                    }).join('');
                    barsHtml += `
                    <div class="stat-box sb-envs">
                        <span class="stat-label">${t('budget_savings_section', 'Tirelires')}</span>
                        ${savRows}
                    </div>`;
                }

                barsContainer.innerHTML = barsHtml;
                this.sidebarBudgetItems = items;
            }


            const quickSettingsBox = document.getElementById('quickSettingsBox');
            if (quickSettingsBox) quickSettingsBox.style.display = isOrgMode ? 'none' : 'block';

            const isBimonthlyEnabled = configs.enable_bimonthly === 'true' || configs.enable_bimonthly === true;
            const bimonthlyOpt = document.querySelector<HTMLOptionElement>('#quickPayOptBimonthly');
            const typeContainer = document.getElementById('quickPayTypeContainer');
            if (bimonthlyOpt && typeContainer && isBimonthlyEnabled) {
                bimonthlyOpt.hidden = false;
                bimonthlyOpt.disabled = false;
                typeContainer.style.display = 'flex';
                setField('quickPayType', configs.base_pay_type || 'monthly');
            } else if (bimonthlyOpt && typeContainer) {
                bimonthlyOpt.hidden = true;
                bimonthlyOpt.disabled = true;
                typeContainer.style.display = 'none';
                setField('quickPayType', 'monthly');
            }

            if (configs.base_pay_day) setField('quickPayDay', configs.base_pay_day);
            if (configs.base_pay_day_2) setField('quickPayDay2', configs.base_pay_day_2);

            // Populate income categories in settings select
            try {
                const categories = await API.get<Category[]>('/api/categories/');
                const incomeCats = categories.filter(c => c.type === 'income');
                const catSelect = document.querySelector<HTMLSelectElement>('#quickPayCategory');
                if (catSelect) {
                    const currentSelVal = String(configs.pay_category || '');
                    let html = `<option value="" data-i18n="opt_any_category">${window.i18n.t('opt_any_category') || '-- Toutes --'}</option>`;
                    incomeCats.forEach(c => {
                        html += `<option value="${window.escapeHtml(c.name)}">${window.escapeHtml(c.name)}</option>`;
                    });
                    catSelect.innerHTML = html;
                    catSelect.value = currentSelVal;
                }
            } catch (e) {
                console.error("Échec du chargement des catégories de paie", e);
            }

            if (configs.pay_threshold_percent) {
                setField('quickPayThreshold', configs.pay_threshold_percent);
            } else {
                setField('quickPayThreshold', '30');
            }

            this.onQuickPayTypeChange(false);

            const overdraftBox = document.getElementById('overdraftBox');
            if (!overdraftBox) return;
            if (stats.overdraft_warning) {
                overdraftBox.style.display = 'block';
                const od = stats.overdraft_warning;
                const isCovered = !!od.covered_by_income;
                const valOd = document.getElementById('valOverdraft');
                const lblOd = document.getElementById('lblOverdraft');
                if (valOd) {
                    valOd.textContent = formatCurrency(od.projected_balance);
                    valOd.style.color = isCovered ? '#f59e0b' : '#ef4444';
                    if (isCovered) valOd.classList.remove('text-red');
                    else valOd.classList.add('text-red');
                }
                if (lblOd) {
                    lblOd.textContent = isCovered
                        ? (window.i18n.t('stat_contingent_cashflow') || '⏳ Vigilance trésorerie')
                        : (window.i18n.t('stat_overdraft') || '⚠️ Risque Découvert');
                }

                let dateSub = `${formatDate(od.date)} (${od.transaction_description})`;
                if (od.covered_by_income) {
                    const incAmt = od.planned_income_before_risk || od.planned_income_total || 0;
                    const covLabel = window.i18n.tp ? window.i18n.tp('overview_overdraft_covered_sub', { income: formatCurrency(incAmt) }) : `Couvert (+${formatCurrency(incAmt)})`;
                    dateSub += ` • <span style="color: #10b981; font-weight: 700;">✅ ${covLabel}</span>`;
                }
                const dateEl = document.getElementById('valOverdraftDate');
                if (dateEl) dateEl.innerHTML = dateSub;

                let expText = '';
                if (od.covered_by_income) {
                    const incAmt = od.planned_income_before_risk || od.planned_income_total || 0;
                    expText = window.i18n.tp ? window.i18n.tp('msg_overdraft_covered_by_income', { date: formatDate(od.date), amount: formatCurrency(od.projected_balance), income: formatCurrency(incAmt) }) : `Si aucune recette avant le ${formatDate(od.date)}, risque de découvert (${formatCurrency(od.projected_balance)}). Les recettes prévues (+${formatCurrency(incAmt)}) permettent toutefois d'absorber ce risque.`;
                } else if (od.projected_balance_with_income !== undefined && od.projected_balance_with_income > od.projected_balance) {
                    const incAmt = od.planned_income_total || 0;
                    expText = window.i18n.tp ? window.i18n.tp('msg_overdraft_reduced_by_income', { date: formatDate(od.date), amount: formatCurrency(od.projected_balance), income: formatCurrency(incAmt), reduced_amount: formatCurrency(od.projected_balance_with_income) }) : `Si aucune recette avant le ${formatDate(od.date)}, risque de découvert (${formatCurrency(od.projected_balance)}). Avec les recettes prévues (+${formatCurrency(incAmt)}), le découvert est réduit à ${formatCurrency(od.projected_balance_with_income)}.`;
                } else {
                    expText = window.i18n.t('msg_overdraft_explanation') ? window.i18n.tp('msg_overdraft_explanation', {date: formatDate(od.date)}) : `If no income by ${formatDate(od.date)}, risk of overdraft caused by this transaction.`;
                }
                const explanation = document.getElementById('valOverdraftExplanation');
                if (explanation) explanation.textContent = expText;

                const btnLocate = document.getElementById('btnLocateOverdraft');
                if (btnLocate) {
                    btnLocate.onclick = () => {
                        const txId = od.transaction_id;
                        // Set pending highlight for AllOperationsView to pick up after data load
                        if (window.AllOperationsView) {
                            window.AllOperationsView._pendingHighlightTxId = txId;
                            window.AllOperationsView._pendingHighlightCssClass = 'overdraft-flash';
                        }
                        window.app.loadView('all_operations');
                    };
                }
            } else {
                overdraftBox.style.display = 'none';
            }
        } catch (e) {
            console.error("Error refreshing sidebar", e);
        }
    },

});
