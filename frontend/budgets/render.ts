import {controllerMethods} from '../controllerMethods';
import {envelopeBarFill, envelopeTotals} from './envelopeTotals';

interface Envelope {
    id:number; name:string; budget_amount?:number; spent_to_date?:number; spent?:number; planned?:number;
    expected_percent?:number; status?:string; is_fixed_charges?:boolean; period?:string; start_date?:string; end_date?:string;
    is_locked?:boolean; is_closed?:boolean; is_project?:boolean; envelope_type?:string; categories?:string[]; account_ids?:number[];
    percent_to_date?:number; percent?:number; account_names?:string[]; balance?:number; funded?:number; withdrawn?:number;
}
interface Gauge {pct:number; plannedPct:number; showPace?:boolean; expected?:number}
interface TotalGroup {period:string; key:string; list:Envelope[]; withoutFixed:boolean}
interface Host {
    accounts: (NonNullable<Window['app']['accounts']>[number] & {is_main?:boolean})[];
    statusData?: {budgets:Envelope[]}; yearlyYear:number; cycleOffset:number;
    periodInfo?:{kind:string;start:string;end:string;days_elapsed:number;days_total:number;days_left:number};
    customPeriod:{enabled:boolean;start:string|null;end:string|null};
    _conflictsFor(query:{id:number; period:string; start?:string;end?:string; accounts:number[]}): Record<string,string[]>;
    recentChange?(id:number): {added?:string[];kind:'created'} | {added?:string[];kind:'adjusted'|'completed';from:number;to:number}|null;
    autopilotSuggestions?:{type:string; budget_id:number; suggested_amount:number}[];
    _autoNoticeHtml():string; _heldBackNoticeHtml():string; renderAutopilotSuggestionsBanner?():string;
    savingsOverflow?:{total_savings:number; overflow_amount:number}; currentGridFilter:string;
    _envGroups:Record<string,Envelope[]>; _pendingHighlightId:number|null; _pendingHighlightName:string|null;
    _pendingHighlightPeriod:string|null; _pendingHighlightPeriodSub:string|null;
}
function groupByAccounts(list:Envelope[]) {
    const groups:Record<string,Envelope[]> = {};
    for (const b of list) {
        const key = b.account_ids?.length ? [...b.account_ids].sort((a,c) => a-c).join(',') : '__global__';
        (groups[key] ??= []).push(b);
    }
    return groups;
}
function t(key:string, fallback:string) {return window.i18n?.t(key) || fallback;}
function tp(key:string, params:Record<string,string|number>, fallback:string) {
    let value = t(key, fallback);
    for (const [k,v] of Object.entries(params)) value = value.split(`{${k}}`).join(String(v));
    return value;
}
function esc(value:unknown) {return window.escapeHtml(String(value ?? ''));}

export const budgetRender = controllerMethods<Host>()({
    _buildAccountSelect(selectId: string, hostedPerAccount: Record<string,number>) {
        const activeAccounts = this.accounts ? this.accounts.filter(a => !a.is_closed) : [];
        const mainAccount = activeAccounts.find(a => a.type === 'Compte courant' || a.is_main) || (activeAccounts.length > 0 ? activeAccounts[0] : null);
        const secondaryAccounts = mainAccount ? activeAccounts.filter(a => a.id !== mainAccount.id) : activeAccounts;

        let mainHosted = (hostedPerAccount['main'] || 0.0);
        if (mainAccount && hostedPerAccount[mainAccount.id]) {
            mainHosted += hostedPerAccount[mainAccount.id];
        }

        const mainAccTitle = mainAccount ? `${mainAccount.name} (${window.i18n.t('budget_main_account_tag') || 'Compte principal'})` : (window.i18n.t('budget_alloc_default_account') || 'Compte courant principal');
        const suffix = window.i18n.t('budget_hosted_suffix') || 'dans la tirelire';
        const tooltip = window.i18n.t('budget_alloc_select_tooltip') || 'Compte bancaire source (Dépôt) ou destination (Retrait)';

        const mainOptionLabel = `🏦 ${mainAccTitle} · ${formatCurrency(mainHosted)} ${suffix}`;

        const optionsHtml = secondaryAccounts.map(a => {
            const h = hostedPerAccount[a.id] || 0.0;
            return `<option value="${a.id}">🏦 ${window.escapeHtml(a.name)} · ${formatCurrency(h)} ${suffix}</option>`;
        }).join('');

        return `
            <select id="${selectId}" class="inline-input" title="${tooltip}" style="font-size:12px;padding:6px 10px;border-radius:6px;min-width:200px;max-width:260px;">
                <option value="">${mainOptionLabel}</option>
                ${optionsHtml}
            </select>
        `;
    },

    // Icônes au trait (même famille que le reste de l'interface), héritent de currentColor
    _bvIcon(name: string, size = 16) {
        return `<svg class="bv-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="/static/img/budget-icons.svg#${name}"/></svg>`;
    },

    // État d'une enveloppe de dépenses : mêmes chiffres et mêmes mots sur la carte et dans sa fenêtre
    _envGauge(b: Envelope) {
        const isOrg = window.app?.config?.enable_org_mode === 'true';
        const isCurrentPeriod = b.period === 'yearly'
            ? this.yearlyYear === new Date().getFullYear()
            : !this.customPeriod?.enabled && (this.cycleOffset || 0) === 0;
        const todayIso = new Date().toISOString().slice(0, 10);
        const { limit, spent, planned, pct, plannedPct } = envelopeTotals([b]);
        const status = b.status || 'ok';
        const fixed = !isOrg && b.is_fixed_charges;
        const ended = b.period === 'custom' && b.end_date && b.end_date < todayIso;
        const tone = (fixed && status === 'ok') || (ended && status !== 'over') ? 'fixed' : status;
        const remaining = limit - spent;
        // Même règle que le serveur : pas de repère de rythme avant 15 % de la période
        const showPace = b.expected_percent !== null && b.expected_percent !== undefined && b.expected_percent >= 15 && !fixed && isCurrentPeriod;

        let statusText;
        if (status === 'over') {
            statusText = tp('bv_status_over', { amount: formatCurrency(spent - limit) }, 'Dépassée de {amount}');
        } else if (status === 'near' && remaining <= 0.5) {
            statusText = t('bv_status_empty', 'Épuisée');
        } else {
            statusText = tp('bv_status_left', { amount: formatCurrency(Math.max(remaining, 0)) }, 'Reste {amount}');
            if (status === 'ahead') statusText = `${t('bv_status_ahead', 'En avance sur le rythme')} · ${statusText}`;
        }
        if (planned > 0.005) {
            statusText += ` · ${tp('bv_planned', { amount: formatCurrency(planned) }, '{amount} prévus')}`;
        }
        if (ended && status !== 'over') statusText = t('bv_status_ended', 'Terminée');
        return { limit, spent, planned, pct, plannedPct, tone, showPace, statusText, expected: b.expected_percent };
    },

    // Enveloppe héritée d'une version précédente : sans catégorie, ou catégorie suivie aussi ailleurs
    _envIssue(b: Envelope) {
        if (b.is_closed || b.is_project || (b.envelope_type || 'spending') !== 'spending') return null;
        const cats = b.categories || [];
        if (!cats.length) return t('bv_env_no_cats', 'Aucune catégorie : cette enveloppe ne suit aucune dépense.');
        const owners = this._conflictsFor({ id: b.id, period: b.period || 'monthly', start: b.start_date, end: b.end_date, accounts: b.account_ids || [] });
        const shared = cats.filter(c => owners[c]);
        if (!shared.length) return null;
        if (shared.length > 1) return t('bv_env_shared_many', '{count} catégories sont aussi suivies ailleurs : leurs dépenses comptent deux fois.').split('{count}').join(String(shared.length));
        return t('bv_env_shared_one', '« {category} » est aussi suivie par {names} : ses dépenses comptent deux fois.')
            .split('{category}').join(esc(shared[0])).split('{names}').join(esc(owners[shared[0]].join(', ')));
    },

    // Une seule fois, pour les profils qui avaient déjà des enveloppes avant la nouvelle page
    _updateNoticeHtml(isOrg: boolean) {
        if (window.app?.config?.budget_update_notice !== 'true') return '';
        const items = [
            isOrg ? '' : t('bv_notice_cycle', "Vos enveloppes mensuelles suivent votre cycle de paie, et non plus le mois calendaire : leurs montants peuvent différer de ce que vous aviez l'habitude de voir."),
            t('bv_notice_bars', "Les barres montrent le dépensé à ce jour et, en hachuré, ce qui est prévu d'ici la fin de la période (elles montraient les dépenses rapprochées)."),
            isOrg ? '' : t('bv_notice_fixed', "Les enveloppes de charges fixes sont regroupées dans « Charges prévues » et ne comptent plus dans les totaux. Vous pouvez les réintégrer dans Outils > Personnaliser l'affichage."),
            t('bv_notice_issues', 'Une enveloppe sans catégorie, ou dont une catégorie est aussi suivie ailleurs, est signalée sur sa carte.'),
        ].filter(value => !!value);
        return `
            <section class="bv-notice" role="status">
                <div class="bv-notice-body">
                    <h3>${t('bv_notice_title', 'La page Budgets a évolué')}</h3>
                    <ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>
                </div>
                <button type="button" class="btn btn-secondary bv-btn-compact" onclick="window.BudgetsView.saveBudgetPrefs({ budget_update_notice: 'false' })">${t('bv_notice_ok', 'Compris')}</button>
            </section>`;
    },

    _envBarHtml(g: Gauge) {
        return `
                <div class="bv-env-bar" role="img" aria-label="${tp('bv_bar_label', {pct:Math.round(g.pct)}, '{pct} % utilisés')}">
                    ${envelopeBarFill(g.pct, g.plannedPct)}
                    ${g.showPace ? `<span class="bv-env-pace" style="left:${Math.min(g.expected ?? 0, 100)}%" title="${t('bv_pace_marker', "Rythme attendu aujourd'hui : {pct} %").split('{pct}').join(String(Math.round(g.expected ?? 0)))}"></span>` : ''}
                </div>`;
    },

    _stripEmoji(label: string) {
        return (label || '').replace(/^[\s\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]+/u, '').trim();
    },

    // Préférences d'affichage (propres au profil, enregistrées côté serveur)
    _budgetPrefs() {
        const cfg = window.app?.config || {};
        let pinned:number[] = [];
        try { pinned = JSON.parse(String(cfg.budget_pinned_ids || '[]')).map(Number).filter(Boolean); } catch (e) { pinned = []; }
        let labels:Record<string,string> = {};
        try { labels = JSON.parse(String(cfg.budget_sidebar_labels || '{}')) || {}; } catch (e) { labels = {}; }
        return {
            pinned,
            labels,
            sidebarTotals: cfg.budget_sidebar_totals !== 'false',
            excludeFixed: cfg.budget_totals_exclude_fixed !== 'false',
        };
    },

    async saveBudgetPrefs(patch:Record<string,string>, { keepNames = false } = {}) {
        try {
            await API.post('/api/config/', patch);
            if (window.app) window.app.config = { ...(window.app.config || {}), ...patch };
            this.renderStatus();
            await window.app?.refreshSidebar();
            // La liste des noms suit ce que montre la barre latérale (épinglage, totaux affichés ou non)
            const names = document.getElementById('bvPrefsNames');
            if (names && !keepNames) names.innerHTML = this._prefsNamesHtml();
        } catch (e) {
            showInlineMessage(window.i18n.t('title_error'), e instanceof Error ? e.message : String(e));
        }
    },

    async setSidebarLabel(key:string, value:string) {
        const labels = { ...this._budgetPrefs().labels };
        const v = (value || '').trim();
        if (v) labels[key] = v; else delete labels[key];
        await this.saveBudgetPrefs({ budget_sidebar_labels: JSON.stringify(labels) }, { keepNames: true });
    },

    // Noms affichés dans la barre latérale : une ligne par élément visible, dans le même ordre
    _prefsNamesHtml() {
        const items = window.app?.sidebarBudgetItems || [];
        const labels = this._budgetPrefs().labels;
        const rows = items.map(it => `
            <label class="bv-pref-name">
                <span class="bv-pref-name-default">${esc(it.label)}</span>
                <input type="text" class="inline-input" maxlength="40" value="${esc(labels[it.key] || '')}" placeholder="${esc(it.label)}"
                       aria-label="${esc(t('bv_prefs_name_for', 'Nom affiché pour {name}').split('{name}').join(it.label))}"
                       data-label-key="${esc(it.key)}" onchange="window.BudgetsView.setSidebarLabel(this.dataset.labelKey, this.value)">
            </label>`).join('');
        return `
            <h4>${t('bv_prefs_names', 'Noms dans la barre latérale')}</h4>
            ${items.length
                ? `<p class="bv-pref-hint">${t('bv_prefs_names_hint', "Un nom plus court ou plus parlant, visible uniquement dans la barre latérale. Laissez vide pour garder le nom d'origine.")}</p>
                   <div class="bv-pref-names">${rows}</div>`
                : `<p class="bv-pref-hint">${t('bv_prefs_names_empty', "Rien n'est affiché dans la barre latérale pour l'instant.")}</p>`}`;
    },

    isPinned(id:number) {
        return this._budgetPrefs().pinned.includes(id);
    },

    async togglePin(id:number) {
        const pinned = this._budgetPrefs().pinned;
        const next = pinned.includes(id) ? pinned.filter(x => x !== id) : [...pinned, id];
        await this.saveBudgetPrefs({ budget_pinned_ids: JSON.stringify(next) });
    },

    openDisplayPrefs() {
        const isOrg = window.app?.config?.enable_org_mode === 'true';
        const prefs = this._budgetPrefs();
        const periodName:Record<string,string> = { monthly: t('period_monthly', 'Mensuel'), yearly: t('period_yearly', 'Annuel'),
            custom: t('budget_period_custom', 'Datée'), indefinite: t('period_undefined', 'Indéfini') };
        const envs = (this.statusData?.budgets || [])
            .filter(b => (b.envelope_type || 'spending') !== 'savings' && !b.is_closed)
            .sort((a, b) => {
                const pa = prefs.pinned.indexOf(a.id), pb = prefs.pinned.indexOf(b.id);
                if (pa !== -1 || pb !== -1) return (pa === -1 ? 1e9 : pa) - (pb === -1 ? 1e9 : pb);
                return a.name.localeCompare(b.name);
            });
        const envList = envs.length ? envs.map(b => `
            <label class="bv-pref-env">
                <input type="checkbox" ${prefs.pinned.includes(b.id) ? 'checked' : ''} onchange="window.BudgetsView.togglePin(${b.id})">
                <span class="bv-pref-env-name">${window.escapeHtml(b.name)}</span>
                <span class="bv-pref-env-period">${periodName[b.period || 'monthly'] || ''}</span>
            </label>`).join('') : `<p class="bv-pref-hint">${t('bv_prefs_no_env', 'Aucune enveloppe de dépenses.')}</p>`;

        document.getElementById('bvPrefsModal')?.remove();
        const overlay = document.createElement('div');
        overlay.id = 'bvPrefsModal';
        overlay.className = 'bv-modal-overlay';
        overlay.style.display = 'flex';
        overlay.innerHTML = `
            <div class="bv-modal-panel bv-prefs" role="dialog" aria-modal="true" aria-labelledby="bvPrefsTitle">
                <div class="bv-modal-header">
                    <h3 id="bvPrefsTitle">${t('bv_prefs_title', "Personnaliser l'affichage")}</h3>
                    <button type="button" class="bv-icon-btn" data-close aria-label="${t('btn_close', 'Fermer')}">${this._bvIcon('close', 18)}</button>
                </div>
                <section class="bv-pref-group">
                    <h4>${t('bv_prefs_sidebar', 'Barre latérale')}</h4>
                    <p class="bv-pref-hint">${t('bv_prefs_pin_hint', "Épinglez les enveloppes à garder sous les yeux : elles s'affichent en tête de la barre latérale.")}</p>
                    <div class="bv-pref-envs">${envList}</div>
                    <label class="bv-switch bv-pref-switch">
                        <input type="checkbox" ${prefs.sidebarTotals ? 'checked' : ''} onchange="window.BudgetsView.saveBudgetPrefs({ budget_sidebar_totals: this.checked ? 'true' : 'false' })">
                        <span>${t('bv_prefs_show_totals', 'Afficher aussi les totaux par période')}</span>
                    </label>
                </section>
                <section class="bv-pref-group" id="bvPrefsNames">${this._prefsNamesHtml()}</section>
                ${isOrg ? '' : `
                <section class="bv-pref-group">
                    <h4>${t('bv_prefs_totals', 'Totaux')}</h4>
                    <label class="bv-switch bv-pref-switch">
                        <input type="checkbox" ${prefs.excludeFixed ? 'checked' : ''} onchange="window.BudgetsView.saveBudgetPrefs({ budget_totals_exclude_fixed: this.checked ? 'true' : 'false' })">
                        <span>${t('bv_prefs_exclude_fixed', 'Exclure les charges prévues des totaux')}</span>
                    </label>
                    <p class="bv-pref-hint">${t('bv_prefs_exclude_fixed_hint', 'Les totaux ne comptent alors que les dépenses libres ; les charges prévues restent suivies dans leur propre groupe.')}</p>
                </section>`}
                <div class="bv-modal-footer">
                    <button type="button" class="btn btn-secondary" data-close>${t('btn_close', 'Fermer')}</button>
                </div>
            </div>`;
        const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
        const onKey = (e:KeyboardEvent) => { if (e.key === 'Escape') close(); };
        overlay.addEventListener('click', (e) => { if (e.target === overlay || (e.target instanceof Element && e.target.closest('[data-close]'))) close(); });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(overlay);
        overlay.querySelector<HTMLElement>('[data-close]')?.focus();
    },

    renderStatus() {
        const container = document.getElementById('budgetStatusContainer');
        const lang = (window.i18n?.lang || 'fr') === 'en' ? 'en-US' : 'fr-FR';
        const fmtDay = (iso?:string|null) => iso ? new Date(iso + 'T00:00:00').toLocaleDateString(lang, { day: 'numeric', month: 'short' }) : '';
        const fmtDate = (iso?:string|null) => iso ? new Date(iso + 'T00:00:00').toLocaleDateString(lang, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '?';
        const isOrg = window.app?.config?.enable_org_mode === 'true';
        const all = this.statusData?.budgets || [];
        const period = this.periodInfo || null;
        const isCurrentPeriod = !this.customPeriod.enabled && (this.cycleOffset || 0) === 0;
        const isMonthly = (b:Envelope) => !b.period || b.period === 'monthly';

        // ── Tri par urgence : dépassées, proches de la limite, en avance sur le rythme, puis le reste ──
        const rank:Record<string,number> = { over: 0, near: 1, ahead: 2, ok: 3 };
        const todayIso = new Date().toISOString().slice(0, 10);
        const isEnded = (b:Envelope) => b.period === 'custom' && b.end_date && b.end_date < todayIso;
        const byUrgency = (a:Envelope,b:Envelope) => (Number(!!isEnded(a)) - Number(!!isEnded(b)))
            || (rank[a.status ?? 'ok'] ?? 3) - (rank[b.status ?? 'ok'] ?? 3)
            || (b.percent_to_date ?? b.percent ?? 0) - (a.percent_to_date ?? a.percent ?? 0);
        const spending = all.filter(b => (b.envelope_type || 'spending') !== 'savings');
        const savingsBudgets = all.filter(b => (b.envelope_type || 'spending') === 'savings');
        const isFixed = (b:Envelope) => !isOrg && b.is_fixed_charges;
        const groups = {
            cycle: spending.filter(b => !b.is_project && isMonthly(b) && !isFixed(b)).sort(byUrgency),
            yearly: spending.filter(b => !b.is_project && b.period === 'yearly' && !isFixed(b)).sort(byUrgency),
            dated: spending.filter(b => !b.is_project && b.period === 'custom').sort(byUrgency),
            fixed: spending.filter(b => !b.is_project && isFixed(b) && (isMonthly(b) || b.period === 'yearly')).sort(byUrgency),
            long: spending.filter(b => !b.is_project && b.period === 'indefinite').sort(byUrgency),
            projects: spending.filter(b => b.is_project).sort(byUrgency),
        };
        this._envGroups = { ...groups, savings: savingsBudgets };

        // ── Barre de période (enveloppes mensuelles : cycle de paie ou mois) ──
        const hasMonthly = groups.cycle.length > 0 || groups.fixed.some(isMonthly);
        let periodHtml = '';
        if (hasMonthly && period) {
            const isCycle = period.kind === 'cycle';
            const title = this.customPeriod.enabled
                ? tp('bv_dated_range', { start: fmtDate(this.customPeriod.start), end: fmtDate(this.customPeriod.end) }, 'Du {start} au {end}')
                : isCycle
                    ? tp('bv_period_cycle', { start: fmtDay(period.start), end: fmtDay(period.end) }, 'Cycle du {start} au {end}')
                    : new Date(period.start + 'T00:00:00').toLocaleDateString(lang, { month: 'long', year: 'numeric' });
            let sub = '';
            if (!this.customPeriod.enabled && isCurrentPeriod) {
                sub = tp('bv_period_day', { day: period.days_elapsed, total: period.days_total }, 'Jour {day} sur {total}') + ' · '
                    + tp(isCycle ? 'bv_period_days_to_pay' : 'bv_period_days_to_end', { days: period.days_left },
                         isCycle ? '{days} j avant la paie' : '{days} j avant la fin du mois');
            } else if (!this.customPeriod.enabled) {
                sub = t('bv_period_past', 'Période terminée');
            }
            const customEnabled = this.customPeriod.enabled;
            periodHtml = `
            <section class="bv-period" aria-label="${t('bv_period_label', 'Période des enveloppes')}">
                <div class="bv-period-nav">
                    <button type="button" class="bv-icon-btn" onclick="window.BudgetsView.stepMonthly(-1)" ${customEnabled ? 'disabled' : ''} aria-label="${t('bv_period_prev', 'Période précédente')}">${this._bvIcon('chevronLeft', 18)}</button>
                    <div class="bv-period-label">
                        <strong>${title}</strong>
                        ${sub ? `<span>${sub}</span>` : ''}
                    </div>
                    <button type="button" class="bv-icon-btn" onclick="window.BudgetsView.stepMonthly(1)" ${(customEnabled || isCurrentPeriod) ? 'disabled' : ''} aria-label="${t('bv_period_next', 'Période suivante')}">${this._bvIcon('chevronRight', 18)}</button>
                </div>
                <div class="bv-period-extra">
                    ${(!isCurrentPeriod || customEnabled) ? `<button type="button" class="btn btn-secondary bv-btn-compact" onclick="window.BudgetsView.goTodayMonthly()">${t('btn_today', "Aujourd'hui")}</button>` : ''}
                    <label class="bv-switch">
                        <input type="checkbox" id="budgetCustomPeriodToggle" ${customEnabled ? 'checked' : ''} onchange="window.BudgetsView.onCustomPeriodToggle(this.checked)">
                        <span>${t('budget_custom_period', 'Période personnalisée')}</span>
                    </label>
                    <div id="budgetCustomPeriodInputs" class="bv-custom-dates" ${customEnabled ? '' : 'hidden'}>
                        <input type="date" id="budgetCustomStart" class="inline-input" value="${this.customPeriod.start || ''}" onchange="window.BudgetsView.onCustomPeriodChange()" aria-label="${t('bv_custom_start', 'Début')}">
                        <span aria-hidden="true">→</span>
                        <input type="date" id="budgetCustomEnd" class="inline-input" value="${this.customPeriod.end || ''}" onchange="window.BudgetsView.onCustomPeriodChange()" aria-label="${t('bv_custom_end', 'Fin')}">
                    </div>
                </div>
            </section>`;
        }

        // ── Synthèse des points d'attention ──
        const isThisYear = this.yearlyYear === new Date().getFullYear();
        const watched = [...groups.cycle, ...groups.yearly, ...groups.dated.filter(b => !isEnded(b)),
                         ...groups.fixed, ...groups.projects].filter(b => b.period !== 'yearly' || isThisYear);
        const count = (s:string) => watched.filter(b => b.status === s).length;
        const nOver = count('over'), nNear = count('near'), nAhead = count('ahead');
        const plural = (n:number,one:string,many:string) => (n > 1 ? many : one).split('{count}').join(String(n));
        const attnParts = [];
        if (nOver) attnParts.push(`<span class="bv-attn-item bv-tone-over">${plural(nOver, t('bv_attn_over_one', '{count} enveloppe dépassée'), t('bv_attn_over_many', '{count} enveloppes dépassées'))}</span>`);
        if (nNear) attnParts.push(`<span class="bv-attn-item bv-tone-near">${plural(nNear, t('bv_attn_near_one', '{count} proche de la limite'), t('bv_attn_near_many', '{count} proches de la limite'))}</span>`);
        if (nAhead) attnParts.push(`<span class="bv-attn-item bv-tone-ahead">${plural(nAhead, t('bv_attn_ahead_one', '{count} en avance sur le rythme'), t('bv_attn_ahead_many', '{count} en avance sur le rythme'))}</span>`);
        const nIssues = spending.filter(b => this._envIssue(b)).length;
        if (nIssues) attnParts.push(`<span class="bv-attn-item bv-tone-near">${plural(nIssues, t('bv_attn_check_one', '{count} enveloppe à vérifier'), t('bv_attn_check_many', '{count} enveloppes à vérifier'))}</span>`);
        const attnHtml = all.length === 0 ? '' : `<p class="bv-attn" role="status">${attnParts.length
            ? attnParts.join('<span class="bv-attn-sep" aria-hidden="true">·</span>')
            : `<span class="bv-attn-item bv-tone-ok">${t('bv_attn_ok', 'Toutes les enveloppes sont dans les clous')}</span>`}</p>`;

        // ── Totaux par période : mêmes regroupements et mêmes chiffres que la barre latérale ──
        const prefs = this._budgetPrefs();
        const excludeFixed = prefs.excludeFixed && !isOrg;
        const totalGroups: TotalGroup[] = [];
        for (const p of ['monthly', 'yearly', 'indefinite', 'custom']) {
            const inPeriod = spending.filter(b => (b.period || 'monthly') === p);
            const list = excludeFixed ? inPeriod.filter(b => !(groups.fixed.includes(b))) : inPeriod;
            if (!list.length) continue;
            const withoutFixed = list.length < inPeriod.length;
            const byAcc = groupByAccounts(list);
            for (const [key, sub] of Object.entries(byAcc)) totalGroups.push({ period: p, key, list: sub, withoutFixed });
        }
        const totalLabel = (p:string) => p === 'monthly'
            ? (period?.kind === 'cycle' ? t('bv_total_cycle', 'Total du cycle') : t('bv_total_month', 'Total du mois'))
            : p === 'yearly' ? t('bv_total_yearly', 'Total annuel')
            : p === 'custom' ? t('bv_total_dated', 'Enveloppes datées')
            : t('bv_total_long', 'Long terme');
        // title : le total sert d'en-tête à sa section ; withAccounts : false quand la section porte déjà le nom du compte
        const renderTotal = ({ period: p, key, list, withoutFixed }: TotalGroup, { title = null, withAccounts = true }: {title?:string|null;withAccounts?:boolean} = {}) => {
            const { limit, spent, planned, pct, plannedPct } = envelopeTotals(list);
            const tone = pct > 100 ? 'over' : pct >= 90 ? 'near' : 'ok';
            let label = title ? `<h3>${title}</h3>` : totalLabel(p);
            if (key !== '__global__' && withAccounts) {
                const names = key.split(',').map(id => this.accounts?.find(a => a.id === parseInt(id))).filter(value => !!value)
                    .map(a => `<span class="bv-env-account" style="--acc:${a.color || 'var(--accent)'}">${window.escapeHtml(a.name)}</span>`);
                const accHtml = names.length ? names.join(' ') : (list[0]?.account_names || []).join(' + ');
                label = title ? `${label}${accHtml}` : `${accHtml}<span class="bv-total-period">${label}</span>`;
            } else if (title && isOrg) {
                label += `<span class="bv-total-period">${totalLabel(p)}</span>`;
            }
            if (withoutFixed) label += `<span class="bv-total-period">${t('bv_total_without_fixed', 'hors charges prévues')}</span>`;
            else if (title && list.some(b => groups.fixed.includes(b))) label += `<span class="bv-total-period">${t('bv_total_with_fixed', 'charges prévues comprises')}</span>`;
            let status = spent > limit
                ? tp('bv_status_over', { amount: formatCurrency(spent - limit) }, 'Dépassée de {amount}')
                : tp('bv_status_left', { amount: formatCurrency(limit - spent) }, 'Reste {amount}');
            if (planned > 0.005) status += ` · ${tp('bv_planned', { amount: formatCurrency(planned) }, '{amount} prévus')}`;
            const countText = (list.length > 1 ? t('bv_total_count_many', '{count} enveloppes') : t('bv_total_count_one', '{count} enveloppe')).split('{count}').join(String(list.length));
            return `
            <${title ? 'header' : 'div'} class="bv-total${title ? ' bv-total--head' : ''} bv-tone-${tone}" data-budget-period-sub="${p}-${key}">
                <div class="bv-total-head">
                    <span class="bv-total-label">${label}</span>
                    <span class="bv-total-figures privacy-blur"><strong>${formatCurrency(spent)}</strong><span> / ${formatCurrency(limit)}</span></span>
                </div>
                ${this._envBarHtml({pct, plannedPct})}
                <div class="bv-env-foot">
                    <span class="bv-env-status privacy-blur">${status}</span>
                    ${title ? '' : `<span class="bv-env-meta">${countText}</span>`}
                </div>
            </${title ? 'header' : 'div'}>`;
        };
        // Chaque total s'affiche en tête de la section qu'il résume (par compte en mode organisation)
        const totalSection = (g:TotalGroup) => (isOrg && g.period !== 'indefinite') ? `org-${g.key}` : g.period;
        const placedTotals = new Set();

        // ── Ligne d'enveloppe ──
        const renderRow = (b:Envelope) => {
            const gauge = this._envGauge(b);
            const { limit, spent, tone, statusText } = gauge;

            const cats = b.categories || [];
            // Changement tout juste appliqué depuis les suggestions : catégories ajoutées en tête et marquées
            const change = this.recentChange ? this.recentChange(b.id) : null;
            const added = change?.added || [];
            const ordered = [...cats.filter(c => added.includes(c)), ...cats.filter(c => !added.includes(c))];
            const shown = ordered.slice(0, 3).map(c => added.includes(c) ? `<mark class="bv-changed-cat">${c}</mark>` : c);
            const catText = ordered.length > 3 ? `${shown.join(', ')} +${ordered.length - 3}` : shown.join(', ');
            const meta = b.period === 'custom'
                ? tp('bv_dated_range', { start: fmtDate(b.start_date), end: fmtDate(b.end_date) }, 'Du {start} au {end}')
                : catText;

            const autoSugg = (this.autopilotSuggestions || []).find(s => s.type !== 'creation' && s.budget_id === b.id);
            const suggHtml = autoSugg ? `
                <button type="button" class="bv-env-sugg" onclick="event.stopPropagation(); window.BudgetsView.openReviewModalForBudget(${b.id})">
                    ${this._bvIcon('bulb', 14)}
                    <span>${tp('bv_sugg', { amount: formatCurrency(autoSugg.suggested_amount) }, 'Plafond proposé : {amount}')}</span>
                </button>` : '';

            const y = b.period === 'yearly' ? this.yearlyYear : (period ? parseInt(period.start.slice(0, 4)) : new Date().getFullYear());
            const issue = this._envIssue(b);
            const m = period ? parseInt(period.start.slice(5, 7)) : new Date().getMonth() + 1;
            return `
            <article class="bv-env bv-tone-${tone}${b.is_closed ? ' bv-env--closed' : ''}${change ? ' bv-env--changed' : ''}" data-budget-id="${b.id}" tabindex="0"
                     onclick="window.BudgetsView.showDetail(${b.id}, ${window.jsArg(b.name)}, ${y}, ${m})"
                     onkeydown="if(event.key==='Enter'&&event.target===this){window.BudgetsView.showDetail(${b.id}, ${window.jsArg(b.name)}, ${y}, ${m})}">
                <div class="bv-env-head">
                    <div class="bv-env-name">
                        <strong>${window.escapeHtml(b.name)}</strong>
                        ${b.is_locked ? `<span class="bv-env-lock" title="${t('bv_locked', "Verrouillée : pas d'ajustement automatique")}">${this._bvIcon('lock', 13)}</span>` : ''}
                        ${prefs.pinned.includes(b.id) ? `<span class="bv-env-lock" title="${t('bv_pinned', 'Épinglée dans la barre latérale')}">${this._bvIcon('pin', 13)}</span>` : ''}
                    </div>
                    <div class="bv-env-figures privacy-blur"><strong>${formatCurrency(spent)}</strong><span${change ? ' class="bv-changed-value"' : ''}> / ${formatCurrency(limit)}</span></div>
                    <div class="bv-env-actions" onclick="event.stopPropagation()">
                        <button type="button" class="bv-icon-btn" onclick="window.BudgetsView.editBudget(${b.id})" aria-label="${t('tooltip_edit', 'Modifier')} ${window.escapeHtml(b.name)}" title="${t('tooltip_edit', 'Modifier')}">${this._bvIcon('pencil')}</button>
                        <button type="button" class="bv-icon-btn bv-icon-btn--danger" onclick="window.BudgetsView.deleteBudget(${b.id})" aria-label="${t('tooltip_delete', 'Supprimer')} ${window.escapeHtml(b.name)}" title="${t('tooltip_delete', 'Supprimer')}">${this._bvIcon('trash')}</button>
                    </div>
                </div>
                ${this._envBarHtml(gauge)}
                <div class="bv-env-foot">
                    <span class="bv-env-meta">${meta}</span>
                    <span class="bv-env-status privacy-blur">${statusText}</span>
                </div>
                ${change ? `<p class="bv-env-change privacy-blur">${change.kind === 'created'
                    ? t('bv_change_created', 'Nouvelle enveloppe')
                    : change.kind === 'adjusted'
                        ? tp('bv_change_adjusted', { from: formatCurrency(change.from), to: formatCurrency(change.to) }, 'Plafond ajusté : {from} → {to}')
                        : tp('bv_change_completed', { from: formatCurrency(change.from), to: formatCurrency(change.to) }, 'Complétée : plafond {from} → {to}')}</p>` : ''}
                ${issue ? `<button type="button" class="bv-env-sugg bv-env-issue" onclick="event.stopPropagation(); window.BudgetsView.editBudget(${b.id})">${this._bvIcon('alert', 14)}<span>${issue}</span></button>` : ''}
                ${suggHtml}
            </article>`;
        };

        const sectionTotals = (list:Envelope[]) => {
            // Un total n'a de sens que pour des enveloppes de même période (pas mensuel + annuel)
            if (new Set(list.map(b => b.period || 'monthly')).size > 1) return '';
            const { spent, limit } = envelopeTotals(list);
            return `<span class="bv-section-total privacy-blur">${tp('bv_total_spent', { spent: formatCurrency(spent), limit: formatCurrency(limit) }, '{spent} sur {limit}')}</span>`;
        };
        const renderSection = (key:string,title:string,list:Envelope[],sectionId=key) => {
            if (!list.length) return '';
            const mine = totalGroups.filter(g => totalSection(g) === sectionId);
            mine.forEach(g => placedTotals.add(g));
            let head;
            if (mine.length === 1) {
                head = renderTotal(mine[0], { title, withAccounts: !isOrg });
            } else if (mine.length) {
                head = `<header class="bv-section-head"><h3>${title}</h3></header>
                <div class="bv-totals">${mine.map(g => renderTotal(g, { withAccounts: !isOrg })).join('')}</div>`;
            } else {
                head = `<header class="bv-section-head"><h3>${title}</h3>${key === 'org' ? '' : sectionTotals(list)}</header>`;
            }
            return `
            <section class="bv-section" data-budget-period="${key}">
                ${head}
                <div class="bv-env-list">${list.map(renderRow).join('')}</div>
            </section>`;
        };

        let html = '';
        const yearNav = `
            <span class="bv-year-nav" onclick="event.preventDefault(); event.stopPropagation();">
                <button type="button" class="bv-icon-btn" onclick="window.BudgetsView.stepYearly(-1)" aria-label="${t('bv_year_prev', 'Année précédente')}">${this._bvIcon('chevronLeft', 14)}</button>
                <span class="bv-year-label">${this.yearlyYear}</span>
                <button type="button" class="bv-icon-btn" onclick="window.BudgetsView.stepYearly(1)" ${isThisYear ? 'disabled' : ''} aria-label="${t('bv_year_next', 'Année suivante')}">${this._bvIcon('chevronRight', 14)}</button>
            </span>`;

        if (isOrg) {
            // Mode organisation : pas de cycle de paie ; enveloppes regroupées par compte
            const orgList = [...groups.cycle, ...groups.yearly, ...groups.dated].sort(byUrgency);
            const byAccount = groupByAccounts(orgList);
            for (const [key, list] of Object.entries(byAccount)) {
                let title = t('budget_summary_global', 'Toutes les enveloppes');
                if (key !== '__global__') {
                    const names = key.split(',').map(id => this.accounts?.find(a => a.id === parseInt(id))).filter(value => !!value)
                        .map(a => `<span class="bv-env-account" style="--acc:${a.color || 'var(--accent)'}">${window.escapeHtml(a.name)}</span>`);
                    title = names.length ? names.join(' ') : (list[0]?.account_names || []).join(' + ');
                }
                html += renderSection('org', title, list, `org-${key}`);
            }
        } else {
            const cycleTitle = period?.kind === 'cycle' ? t('bv_section_cycle', 'Dépenses du cycle') : t('bv_section_month', 'Dépenses du mois');
            html += renderSection('monthly', cycleTitle, groups.cycle);
            html += renderSection('yearly', `${t('bv_section_yearly', 'Enveloppes annuelles')}${yearNav}`, groups.yearly);
            html += renderSection('custom', t('bv_section_dated', 'Enveloppes datées'), groups.dated);
        }

        if (groups.fixed.length) {
            const fixedOver = groups.fixed.filter(b => b.status === 'over').length;
            const open = fixedOver > 0 || ProfileStorage.get('budget_fixed_open') === 'true';
            // Barre de progression par période (un plafond annuel ne s'additionne pas à un mensuel),
            // visible même groupe replié ; ton neutre tant qu'aucune charge ne dépasse
            const fixedBars = ['monthly', 'yearly'].map(p => {
                const list = groups.fixed.filter(b => (b.period || 'monthly') === p);
                if (!list.length) return null;
                const { limit, spent, planned, pct, plannedPct } = envelopeTotals(list);
                let status = spent > limit
                    ? tp('bv_status_over', { amount: formatCurrency(spent - limit) }, 'Dépassée de {amount}')
                    : tp('bv_status_left', { amount: formatCurrency(limit - spent) }, 'Reste {amount}');
                if (planned > 0.005) status += ` · ${tp('bv_planned', { amount: formatCurrency(planned) }, '{amount} prévus')}`;
                return {
                    label: p === 'yearly' ? t('bv_fixed_yearly', 'Annuelles') : t('bv_fixed_monthly', 'Mensuelles'),
                    nav: p === 'yearly' && !groups.yearly.length ? yearNav : '',
                    gauge: { pct, plannedPct, showPace: false },
                    tone: spent > limit + 0.005 ? 'over' : 'fixed', limit, spent, status,
                };
            }).filter(value => !!value);
            const figures = (f:(typeof fixedBars)[number]) => `<span class="bv-total-figures privacy-blur"><strong>${formatCurrency(f.spent)}</strong><span> / ${formatCurrency(f.limit)}</span></span>`;
            const barBlock = (f:(typeof fixedBars)[number]) => `${this._envBarHtml(f.gauge)}
                    <div class="bv-env-foot"><span class="bv-env-status privacy-blur">${f.status}</span></div>`;
            const single = fixedBars.length === 1 ? fixedBars[0] : null;
            const foldTone = fixedBars.some(f => f.tone === 'over') ? 'over' : 'fixed';
            html += `
            <details class="bv-section bv-fold" data-budget-period="fixed" ${open ? 'open' : ''}
                     ontoggle="ProfileStorage.set('budget_fixed_open', this.open ? 'true' : 'false')">
                <summary class="bv-total bv-total--head bv-fold-sum bv-tone-${foldTone}">
                    <div class="bv-total-head">
                        <span class="bv-total-label"><h3>${t('bv_section_fixed', 'Charges prévues')} <span class="bv-fold-count">${groups.fixed.length}</span></h3><span class="bv-total-period">${t('bv_section_fixed_sub', 'liées à vos récurrences')}</span>${single ? single.nav : ''}</span>
                        <span class="bv-fold-right">${single ? figures(single) : ''}<span class="bv-fold-chevron">${this._bvIcon('chevronDown', 18)}</span></span>
                    </div>
                    ${single ? barBlock(single) : fixedBars.map(f => `
                    <div class="bv-fold-period bv-tone-${f.tone}">
                        <div class="bv-total-head"><span class="bv-total-label"><span class="bv-total-period">${window.escapeHtml(f.label)}</span>${f.nav}</span>${figures(f)}</div>
                        ${barBlock(f)}
                    </div>`).join('')}
                </summary>
                <p class="bv-section-hint bv-fold-hint">${t('bv_section_fixed_hint', "Rangées ici automatiquement : l'essentiel de leurs dépenses vient de vos récurrences (prêt, assurance, abonnements…). Quand une récurrence apparaît, change de montant ou s'arrête, leur plafond suit, si l'Auto-Pilote applique seul les recalibrages et que l'enveloppe n'est pas verrouillée. Seul un dépassement est signalé.")}</p>
                <div class="bv-env-list">${groups.fixed.map(renderRow).join('')}</div>
            </details>`;
        }
        html += renderSection('indefinite', t('bv_section_long', 'Suivis long terme'), groups.long);
        html += renderSection('projects', t('bv_section_projects', 'Projets'), groups.projects);

        if (savingsBudgets.length > 0) {
            html += `
            <section class="bv-section" data-budget-period="savings">
                <header class="bv-section-head"><h3>${t('budget_savings_section', 'Tirelires')}</h3></header>
                <div class="bv-card-grid">${savingsBudgets.map(b => this._renderSavingsCard(b)).join('')}</div>
            </section>`;
        }

        if (all.length === 0) {
            const hasProposals = (this.autopilotSuggestions || []).some(s => s.type === 'creation');
            html += `<p class="bv-empty">${hasProposals
                ? t('bv_empty_review', "Aucune enveloppe active pour l'instant. Examinez les propositions ci-dessus ou créez-en une.")
                : t('budget_no_active', 'Aucune enveloppe budgétaire active.')}</p>`;
        }


        // En tête : suggestions en attente, période, totaux sans section à résumer, points d'attention
        const orphans = totalGroups.filter(g => !placedTotals.has(g));
        const orphansHtml = orphans.length
            ? `<section class="bv-totals" aria-label="${t('bv_totals_label', 'Totaux des enveloppes')}">${orphans.map(g => renderTotal(g)).join('')}</section>`
            : '';
        const bannerHtml = this.renderAutopilotSuggestionsBanner ? this.renderAutopilotSuggestionsBanner() : '';
        html = (all.length ? this._updateNoticeHtml(isOrg) : '') + this._autoNoticeHtml() + this._heldBackNoticeHtml() + (bannerHtml ? `<div class="bv-sugg-zone">${bannerHtml}</div>` : '') + periodHtml + orphansHtml + attnHtml + html;

        if (container) container.innerHTML = html;

        if (this._pendingHighlightId || this._pendingHighlightName) {
            const hid = this._pendingHighlightId;
            const name = this._pendingHighlightName;
            this._pendingHighlightId = null;
            this._pendingHighlightName = null;
            requestAnimationFrame(() => this._highlightBudget(hid, name));
        } else if (this._pendingHighlightPeriod || this._pendingHighlightPeriodSub) {
            const p = this._pendingHighlightPeriod;
            const sub = this._pendingHighlightPeriodSub;
            this._pendingHighlightPeriod = null;
            this._pendingHighlightPeriodSub = null;
            requestAnimationFrame(() => this._highlightSection(p, sub));
        }

    },

    _renderSavingsCard(b:Envelope) {
        const balance = b.balance || 0;
        const goal = b.budget_amount || 0;
        const funded = b.funded || 0;
        const withdrawn = b.withdrawn || 0;
        const overflow = this.savingsOverflow;
        let tempWithdrawn = 0;
        if (overflow && overflow.total_savings > 0 && !b.is_closed) {
            tempWithdrawn = Math.min(balance, overflow.overflow_amount * (balance / overflow.total_savings));
        }
        const effectiveBalance = balance - tempWithdrawn;
        const pct = goal > 0 ? Math.min((effectiveBalance / goal) * 100, 100) : 0;
        const goalReached = balance >= goal && goal > 0;
        const now = new Date();
        return `
            <article class="bv-env bv-env--savings${goalReached ? ' bv-tone-near' : ' bv-tone-ok'}${b.is_closed ? ' bv-env--closed' : ''}" data-budget-id="${b.id}" tabindex="0"
                     onclick="window.BudgetsView.showDetail(${b.id}, ${window.jsArg(b.name)}, ${now.getFullYear()}, ${now.getMonth() + 1})"
                     onkeydown="if(event.key==='Enter'&&event.target===this){window.BudgetsView.showDetail(${b.id}, ${window.jsArg(b.name)}, ${now.getFullYear()}, ${now.getMonth() + 1})}">
                <div class="bv-env-head">
                    <div class="bv-env-name"><strong>${window.escapeHtml(b.name)}</strong></div>
                    <div class="bv-env-figures privacy-blur"><strong>${formatCurrency(effectiveBalance)}</strong><span> / ${formatCurrency(goal)}</span></div>
                    <div class="bv-env-actions" onclick="event.stopPropagation()">
                        ${!b.is_closed ? `<button type="button" class="bv-icon-btn" onclick="window.BudgetsView.showAllocationForm(${b.id})" aria-label="${t('budget_savings_add_funds', 'Alimenter')}" title="${t('budget_savings_add_funds', 'Alimenter')}">${this._bvIcon('plus')}</button>` : ''}
                        <button type="button" class="bv-icon-btn" onclick="window.BudgetsView.editBudget(${b.id})" aria-label="${t('tooltip_edit', 'Modifier')}" title="${t('tooltip_edit', 'Modifier')}">${this._bvIcon('pencil')}</button>
                        <button type="button" class="bv-icon-btn bv-icon-btn--danger" onclick="window.BudgetsView.deleteBudget(${b.id})" aria-label="${t('tooltip_delete', 'Supprimer')}" title="${t('tooltip_delete', 'Supprimer')}">${this._bvIcon('trash')}</button>
                    </div>
                </div>
                <div class="bv-env-bar"><span class="bv-env-fill" style="width:${pct}%"></span></div>
                <div class="bv-env-foot">
                    <span class="bv-env-meta privacy-blur">${formatCurrency(funded)} ${t('budget_savings_funded', 'versés')}${withdrawn > 0 ? ` · ${formatCurrency(withdrawn)} ${t('budget_savings_withdrawn', 'retirés')}` : ''}</span>
                    <span class="bv-env-status privacy-blur">${goalReached ? t('budget_savings_goal_reached', 'Objectif atteint') : `${formatCurrency(Math.max(goal - balance, 0))} ${t('budget_savings_remaining', 'restants')}`}</span>
                </div>
            </article>`;
    },

    _highlightByName(budgetName:string) {
        this._highlightBudget(null, budgetName);
    },

    _highlightBudget(budgetId:number | null, budgetName:string | null) {
        const cards = document.querySelectorAll<HTMLElement>('[data-budget-id]');
        for (const card of cards) {
            const bId = card.getAttribute('data-budget-id');
            const nameEl = card.querySelector('strong');
            const matchesId = budgetId && String(bId) === String(budgetId);
            const matchesName = budgetName && nameEl && nameEl.textContent.trim().toLowerCase().startsWith(budgetName.toLowerCase());
            if (matchesId || matchesName) {
                card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                card.style.transition = 'box-shadow 0.4s ease, border-color 0.4s ease, transform 0.4s ease';
                card.style.setProperty('box-shadow', '0 0 0 2px var(--accent), 0 0 24px rgba(99,102,241,0.5)', 'important');
                card.style.setProperty('border-color', 'var(--accent)', 'important');
                card.style.setProperty('transform', 'scale(1.02)', 'important');
                setTimeout(() => {
                    card.style.removeProperty('box-shadow');
                    card.style.removeProperty('border-color');
                    card.style.removeProperty('transform');
                    setTimeout(() => { card.style.removeProperty('transition'); }, 500);
                }, 3500);
                break;
            }
        }
    },

    _highlightSection(period:string | null, subKey:string | null) {
        let target = subKey ? document.querySelector<HTMLElement>(`[data-budget-period-sub="${subKey}"]`) : null;
        if (!target && period) {
            target = document.querySelector<HTMLElement>(`[data-budget-period="${period}"]`);
        }
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.style.transition = 'box-shadow 0.4s ease, border-color 0.4s ease';
            target.style.setProperty('box-shadow', '0 0 0 3px var(--accent), 0 0 25px rgba(99,102,241,0.45)', 'important');
            target.style.setProperty('border-color', 'var(--accent)', 'important');
            setTimeout(() => {
                target.style.removeProperty('box-shadow');
                target.style.removeProperty('border-color');
                setTimeout(() => { target.style.removeProperty('transition'); }, 500);
            }, 3500);
        }
    },

    setGridFilter(filter:string) {
        this.currentGridFilter = filter;
        this.renderStatus();
    }
});
