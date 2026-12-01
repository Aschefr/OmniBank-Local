import {controllerMethods} from '../controllerMethods';
import {errorMessage} from '../banking/vault';
import {aiEnabled} from './autopilot';

interface Detail {top_descs?:string[]}
interface Raw {
    name?:string; type?:string; category?:string; categories?:string[]; cat_amounts?:Record<string,number>; cat_details?:Record<string,Detail>;
    target_budget_id?: number; target_budget_name?:string; current_amount?:number; suggested_amount?:number; suggested_period?:string;
    period?:string; is_exceptional?:boolean; justification?:string; decision_id?:number; budget_id?:number; entity_id?:number;
    avg_spending?:number; budget_name?:string; observed_months?:number; additional_amount?:number;
}
interface Category extends Detail {name:string; avg?:number;total_year?:number;suggested_period?:string}
interface ResponseData {
    fixed_categories?:{name:string}[];
    effective_window_months?:number;engine?:string;proposals?:Raw[];unclassified_categories?:(Category|string)[];
    is_fallback?:boolean; regular_salary?:number;already_engaged_monthly?:number;
}
interface Proposal {
    raw:Raw;name:string;targetId?:number|null;targetName?:string|null;currentAmount:number;categories:string[];
    catAmounts:Record<string,number>;catDetails:Record<string,Detail>;amount:number;original:number;period:string;
    exceptional:boolean;reason:string;decisionId?:number|null;kind:string;selected:boolean;edited:boolean;applied?:boolean;
}
interface Panel {
    source:'autopilot'|'analysis';windowMonths:number;sensitivity:number;proposals:Proposal[];unclassified:Category[];
    meta:ResponseData|null;engine:string;loading?:string|null;error?:string|null;notice?:string|null;aiStart?:number;empty?:string;
}
interface Change {id:number;kind:string;added?:string[];from?:number;to?:number}
interface Host {
    budgets:{id:number;monthly_amount?:number;categories?:string[]}[];autopilotSuggestions:Raw[];
    _sgOpener:Element|null;_sgKey:((event:KeyboardEvent)=>void)|null;_sgChanges:{until:number;byId:Record<number,Change>}|null;
    _sgTimer:number|null;_sgAbort:AbortController|null;_sgMarginOpen:boolean;
    _bvIcon(name:string,size:number):string;loadBudgets():Promise<void>;loadStatus():Promise<void>;renderStatus():void;loadAutopilotSuggestions():Promise<unknown>;
}
type Params = Record<string,string|number>;
const cents = (value:number) => Math.round(value * 100) / 100;
export const budgetSuggestions = controllerMethods<Host>()({
    sg: null as Panel | null,

    _sgT(key:string, fallback:string, params?:Params) {
        let s = (window.i18n && window.i18n.t(key)) || fallback;
        for (const [k, v] of Object.entries(params || {})) s = s.split(`{${k}}`).join(String(v));
        return s;
    },

    _sgEsc(value:unknown) {return window.escapeHtml(String(value ?? ''));},
    _sgAiEnabled:aiEnabled,

    _sgMonthly(p:Proposal) {
        let amount = p.amount || 0;
        if (p.kind === 'recalibration') amount -= p.currentAmount || 0;
        return p.period === 'yearly' ? amount / 12 : amount;
    },

    _sgKeep(p:Proposal) {
        return p.selected && (p.categories.length || p.kind === 'recalibration');
    },

    // Proposition du serveur → état local (le brut est gardé pour le recalcul des montants)
    _sgNormalize(raw:Raw):Proposal {
        return {
            raw,
            name: raw.name || (raw.categories || [])[0] || '',
            targetId: raw.target_budget_id || null,
            targetName: raw.target_budget_name || null,
            currentAmount: raw.current_amount || 0,
            categories: [...(raw.categories || [])],
            catAmounts: { ...(raw.cat_amounts || {}) },
            catDetails: raw.cat_details || {},
            amount: cents(raw.suggested_amount || 0),
            original: cents(raw.suggested_amount || 0),
            period: raw.suggested_period || raw.period || 'monthly',
            exceptional: !!raw.is_exceptional,
            reason: raw.justification || '',
            decisionId: raw.decision_id || null,
            kind: raw.target_budget_id ? 'addition' : 'creation',
            selected: true,
            edited: false,
        };
    },

    // Suggestions de l'Auto-Pilote (créations, rattachements, recalibrages) : examinées dans le même panneau
    async openAutopilotSuggestions() {
        if (this.loadAutopilotSuggestions) await this.loadAutopilotSuggestions();
        const items = this.autopilotSuggestions || [];
        const t = (k:string, fb:string, params?:Params) => this._sgT(k, fb, params);
        const proposals = items.map(s => {
            if (s.type === 'recalibration') {
                const up = (s.suggested_amount || 0) > (s.current_amount || 0);
                const avg = formatCurrency(s.avg_spending || 0);
                return {
                    raw: s, kind: 'recalibration', name: s.budget_name || s.name || '',
                    targetId: s.budget_id || s.entity_id, targetName: s.budget_name || s.name || '',
                    currentAmount: s.current_amount || 0, categories: [], catAmounts: {}, catDetails: {},
                    amount: cents(s.suggested_amount || 0), original: cents(s.suggested_amount || 0),
                    period: s.period || 'monthly', exceptional: false,
                    reason: up
                        ? t('sg_recalib_up', 'Dépassée {n} périodes de suite : vous dépensez en moyenne {avg}.', { n: s.observed_months || 3, avg })
                        : t('sg_recalib_down', 'Sous-utilisée {n} périodes de suite : vous dépensez en moyenne {avg}.', { n: s.observed_months || 3, avg }),
                    decisionId: s.decision_id, selected: true, edited: false,
                };
            }
            const cats = (s.categories && s.categories.length) ? [...s.categories] : (s.category ? [s.category] : []);
            if (s.type === 'enrichment') {
                const add = s.additional_amount || 0;
                return this._sgNormalize({
                    name: s.target_budget_name || s.name, target_budget_id: s.target_budget_id,
                    target_budget_name: s.target_budget_name || s.name, current_amount: s.current_amount || 0,
                    categories: cats, cat_amounts: Object.fromEntries(cats.map(c => [c, add])),
                    suggested_amount: add, suggested_period: s.period || 'monthly',
                    justification: '', decision_id: s.decision_id,
                });
            }
            const catAmounts = s.cat_amounts ? { ...s.cat_amounts } : Object.fromEntries(cats.map(c => [c, Math.round(((s.suggested_amount || 0) / cats.length) * 100) / 100]));
            return this._sgNormalize({
                name: (s.name || s.category || cats[0] || '').trim(), categories: cats, cat_amounts: catAmounts,
                cat_details: s.cat_details || {}, suggested_amount: s.suggested_amount,
                suggested_period: s.suggested_period || 'monthly', justification: '', decision_id: s.decision_id,
            });
        });
        await this.openSuggestions(proposals);
    },

    // « Écarter » : l'Auto-Pilote ne la propose plus (mêmes règles que le bandeau)
    async dismissSuggestion(i:number) {
        const p = this.sg?.proposals[i];
        if (!p || !p.decisionId) return;
        try {
            await API.post(`/api/budgets/autopilot/suggestions/${p.decisionId}/dismiss`);
            this.sg?.proposals.splice(i, 1);
            this._sgRender();
            if (this.loadAutopilotSuggestions) await this.loadAutopilotSuggestions();
            this.renderStatus();
        } catch (e) {
            showToast(errorMessage(e) || 'Erreur', 'error');
        }
    },

    // ── Ouverture et fermeture ──

    async openSuggestions(preset:Proposal[] | null = null) {
        const menu = document.getElementById('bvToolsMenu');
        if (menu) menu.setAttribute('hidden', '');
        this._sgOpener = document.activeElement;
        this._sgMount();
        if (preset) {
            this.sg = { source: 'autopilot', windowMonths: 3, sensitivity: 2, proposals: preset, unclassified: [], meta: null, engine: 'deterministic' };
            this._sgRender();
            return;
        }
        // Un résultat de l'IA déjà obtenu est conservé : il a coûté plusieurs secondes
        if (this.sg && this.sg.source === 'analysis' && this.sg.engine === 'ai' && this.sg.proposals.length) {
            this._sgRender();
            return;
        }
        this.sg = { source: 'analysis', windowMonths: 3, sensitivity: 2, proposals: [], unclassified: [], meta: null, engine: 'deterministic' };
        await this._sgRun('deterministic');
    },

    _sgMount() {
        if (document.getElementById('sgPanel')) return;
        const t = (k:string, fb:string) => this._sgT(k, fb);
        const overlay = document.createElement('div');
        overlay.id = 'sgOverlay';
        overlay.className = 'sg-overlay';
        overlay.addEventListener('click', () => this.closeSuggestions());
        const panel = document.createElement('aside');
        panel.id = 'sgPanel';
        panel.className = 'sg-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-labelledby', 'sgTitle');
        panel.innerHTML = `
            <header class="sg-head">
                <div class="sg-head-text">
                    <h3 id="sgTitle">${t('sg_title', "Suggestions d'enveloppes")}</h3>
                    <div class="sg-sub" id="sgSub"></div>
                </div>
                <button type="button" class="bv-icon-btn" data-sg-close aria-label="${t('btn_close', 'Fermer')}">${this._bvIcon('close', 18)}</button>
            </header>
            <div class="sg-body" id="sgBody"></div>
            <footer class="sg-foot" id="sgFoot"></footer>`;
        panel.addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('[data-sg-close]')) this.closeSuggestions(); });
        this._sgKey = (e) => { if (e.key === 'Escape') this.closeSuggestions(); };
        document.addEventListener('keydown', this._sgKey);
        document.body.append(overlay, panel);
        requestAnimationFrame(() => {
            overlay.classList.add('is-open');
            panel.classList.add('is-open');
            panel.querySelector<HTMLElement>('[data-sg-close]')?.focus();
        });
    },

    closeSuggestions() {
        this._sgCancelAi(true);
        document.getElementById('sgOverlay')?.remove();
        document.getElementById('sgPanel')?.remove();
        if (this._sgKey) document.removeEventListener('keydown', this._sgKey);
        this._sgKey = null;
        if (this._sgOpener instanceof HTMLElement && document.contains(this._sgOpener)) this._sgOpener.focus();
        else document.getElementById('bvToolsBtn')?.focus();
    },

    // Changement de profil : rien ne doit survivre d'un profil à l'autre
    resetAiState() {
        this.closeSuggestions();
        this.sg = null;
        this._sgChanges = null;
    },

    // ── Calcul des propositions ──

    async _sgRun(engine:string) {
        const sg = this.sg;
        if (!sg) return;
        sg.loading = engine;
        sg.error = null;
        sg.notice = null;
        sg.aiStart = Date.now();
        this._sgRender();
        if (engine === 'ai') {
            this._sgTimer = window.setInterval(() => {
                const el = document.getElementById('sgElapsed');
                if (el) el.textContent = this._sgT('sg_ai_elapsed', '{s} s', { s: Math.round((Date.now() - (sg.aiStart ?? Date.now())) / 1000) });
            }, 1000);
        }
        const request = new AbortController();
        this._sgAbort = request;
        const lang = (window.i18n?.currentLang || window.i18n?.lang || 'fr') === 'en' ? 'en' : 'fr';
        try {
            const res = await API.post<ResponseData>('/api/budgets/ai_suggest', {
                window_months: sg.windowMonths, lang, outlier_sensitivity: sg.sensitivity, engine,
            }, { signal: request.signal });
            if (this.sg !== sg || request.signal.aborted) return;
            sg.meta = res;
            sg.engine = res.engine || engine;
            sg.windowMonths = res.effective_window_months || sg.windowMonths;
            sg.proposals = (res.proposals || []).map(p => this._sgNormalize(p));
            sg.unclassified = (res.unclassified_categories || []).map(value => typeof value === 'string' ? {name:value} : value);
            if (engine === 'ai' && res.is_fallback) {
                sg.engine = 'deterministic';
                sg.notice = this._sgT('sg_ai_fallback', "L'IA n'a pas répondu de façon exploitable : les propositions viennent du moteur intégré.");
            }
        } catch (e) {
            if (this.sg !== sg || request.signal.aborted || (e instanceof Error && e.name === 'AbortError')) return;
            const msg = errorMessage(e) || '';
            if (/déjà suivies|already tracked|déjà couvertes/i.test(msg)) {
                sg.proposals = [];
                sg.unclassified = [];
                sg.empty = msg;
            } else {
                sg.error = msg || this._sgT('sg_error', 'Le calcul des propositions a échoué.');
            }
        } finally {
            if (this._sgAbort !== request) return;
            if (this._sgTimer) clearInterval(this._sgTimer);
            this._sgTimer = null;
            this._sgAbort = null;
            if (this.sg === sg) {
                sg.loading = null;
                this._sgRender();
            }
        }
    },

    refineSuggestionsWithAi() {
        if (this.sg && !this.sg.loading) this._sgRun('ai');
    },

    _sgCancelAi(silent = false) {
        if (!this.sg || this.sg.loading !== 'ai') return;
        try { this._sgAbort?.abort(); } catch (e) {}
        API.post('/api/budgets/ai_suggest/cancel').catch(() => {});
        if (this._sgTimer) clearInterval(this._sgTimer);
        this._sgTimer = null;
        this.sg.loading = null;
        if (!silent) this._sgRender();
    },

    cancelSuggestionsAi() {
        this._sgCancelAi(false);
    },

    setSuggestionWindow(months:string | number) {
        if (!this.sg || this.sg.loading) return;
        this.sg.windowMonths = parseInt(String(months), 10) || 3;
        this._sgRun(this.sg.engine === 'ai' ? 'ai' : 'deterministic');
    },

    // Marge des montants : même calcul côté serveur, sur les propositions telles qu'elles sont
    async setSuggestionMargin(level:number) {
        const sg = this.sg;
        if (!sg || sg.loading || !sg.proposals.length) return;
        sg.sensitivity = level;
        sg.loading = 'amounts';
        this._sgRender();
        try {
            const res = await API.post<ResponseData>('/api/budgets/ai_suggest/recalculate', {
                window_months: sg.windowMonths,
                outlier_sensitivity: level,
                existing_proposals: sg.proposals.map(p => ({ ...p.raw, categories: p.categories, cat_amounts: p.catAmounts, suggested_period: p.period })),
                unclassified_categories: sg.unclassified,
            });
            (res.proposals || []).forEach((raw, i) => {
                const p = sg.proposals[i];
                if (!p) return;
                p.raw = { ...p.raw, ...raw };
                p.catAmounts = { ...(raw.cat_amounts || p.catAmounts) };
                p.original = cents(raw.suggested_amount || 0);
                if (!p.edited) p.amount = p.original;
            });
        } catch (e) {
            sg.error = errorMessage(e) || this._sgT('sg_error', 'Le calcul des propositions a échoué.');
        } finally {
            sg.loading = null;
            this._sgRender();
        }
    },

    resetSuggestionAmounts() {
        if (!this.sg) return;
        this.sg.proposals.forEach(p => { p.amount = p.original; p.edited = false; });
        this._sgRender();
    },

    // ── Modifications d'une proposition ──

    toggleSuggestion(i:number, on:boolean) {
        const p = this.sg?.proposals[i];
        if (!p) return;
        p.selected = !!on;
        this._sgRender();
    },

    renameSuggestion(i:number, value:string) {
        const p = this.sg?.proposals[i];
        if (p && value.trim()) p.name = value.trim();
    },

    setSuggestionAmount(i:number, value:string) {
        const p = this.sg?.proposals[i];
        if (!p) return;
        const v = Math.max(0, parseFloat(String(value).replace(',', '.')) || 0);
        p.amount = cents(v);
        p.edited = p.amount !== p.original;
        this._sgRender();
    },

    removeSuggestionCategory(i:number, cat:string) {
        const sg = this.sg;
        if (!sg) return;
        const p = sg.proposals[i];
        if (!p) return;
        const share = p.catAmounts[cat] || 0;
        p.categories = p.categories.filter(c => c !== cat);
        p.amount = Math.max(0, Math.round((p.amount - share) * 100) / 100);
        p.original = Math.max(0, Math.round((p.original - share) * 100) / 100);
        delete p.catAmounts[cat];
        const d = p.catDetails[cat] || {};
        sg.unclassified.push({
            name: cat,
            avg: p.period === 'yearly' ? share / 12 : share,
            total_year: p.period === 'yearly' ? share : share * 12,
            suggested_period: p.period,
            top_descs: d.top_descs || [],
        });
        if (!p.categories.length) sg.proposals.splice(i, 1);
        this._sgRender();
    },

    assignSuggestionCategory(cat:string, i:string) {
        const sg = this.sg;
        if (!sg) return;
        const p = sg.proposals[parseInt(i, 10)];
        const idx = sg.unclassified.findIndex(u => u.name === cat);
        if (!p || idx < 0) return;
        const u = sg.unclassified[idx];
        const yearly = (u.total_year || 0) || (u.avg || 0) * 12;
        const monthly = u.suggested_period === 'yearly' ? yearly / 12 : (u.avg || 0);
        const share = Math.round((p.period === 'yearly' ? yearly : monthly) * 100) / 100;
        p.categories.push(cat);
        p.catAmounts[cat] = share;
        p.catDetails[cat] = { top_descs: u.top_descs || [] };
        p.amount = Math.round((p.amount + share) * 100) / 100;
        p.original = Math.round((p.original + share) * 100) / 100;
        sg.unclassified.splice(idx, 1);
        this._sgRender();
    },

    // ── Rendu ──

    _sgRender() {
        const sg = this.sg;
        const body = document.getElementById('sgBody');
        const foot = document.getElementById('sgFoot');
        const sub = document.getElementById('sgSub');
        if (!sg || !body || !foot) return;
        const t = (k:string, fb:string, params?:Params) => this._sgT(k, fb, params);
        const isOrg = window.app?.config?.enable_org_mode === 'true';
        const busy = !!sg.loading;

        // Sous-titre : période d'analyse (le moteur répond selon l'historique choisi)
        if (sub) {
            sub.innerHTML = sg.source === 'autopilot'
                ? t('sg_sub_autopilot', "Proposées par l'Auto-Pilote d'après vos dernières dépenses. Une proposition décochée reste en attente ; « Écarter » la retire.")
                : `<label class="sg-window">${t('sg_sub_window', "D'après vos dépenses des")}
                    <select onchange="window.BudgetsView.setSuggestionWindow(this.value)" ${busy ? 'disabled' : ''}>
                        ${[3, 6, 12].map(m => `<option value="${m}" ${sg.windowMonths === m ? 'selected' : ''}>${t('sg_months', '{n} derniers mois', { n: m })}</option>`).join('')}
                    </select></label>`;
        }

        let html = '';

        // État : calcul, IA en cours, repli, erreur
        if (sg.loading === 'deterministic' || sg.loading === 'amounts') {
            html += `<p class="sg-status" role="status"><span class="sg-spinner" aria-hidden="true"></span>${t('sg_loading', 'Calcul des propositions…')}</p>`;
        } else if (sg.loading === 'ai') {
            html += `<div class="sg-status sg-status--ai" role="status">
                <span class="sg-spinner" aria-hidden="true"></span>
                <span>${t('sg_ai_running', "L'IA regroupe vos catégories…")} <span id="sgElapsed" class="sg-elapsed">${t('sg_ai_elapsed', '{s} s', { s: Math.round((Date.now() - (sg.aiStart ?? Date.now())) / 1000) })}</span></span>
                <button type="button" class="btn btn-secondary bv-btn-compact" onclick="window.BudgetsView.cancelSuggestionsAi()">${t('btn_cancel', 'Annuler')}</button>
            </div>`;
        }
        if (sg.notice) html += `<p class="sg-note sg-note--warn" role="status">${this._sgEsc(sg.notice)}</p>`;
        if (sg.error) html += `<p class="sg-note sg-note--error" role="alert">${this._sgEsc(sg.error)}</p>`;

        const props = sg.proposals;
        const selected = props.filter(p => this._sgKeep(p));

        if (!busy && !props.length && !sg.unclassified.length) {
            html += `<div class="sg-empty">
                <p>${this._sgEsc(sg.empty || (sg.error ? '' : t('sg_empty', 'Toutes vos dépenses libres sont déjà suivies par vos enveloppes.')))}</p>
                ${sg.error ? `<button type="button" class="btn btn-secondary bv-btn-compact" onclick="window.BudgetsView.setSuggestionWindow(${sg.windowMonths})">${t('sg_retry', 'Réessayer')}</button>` : ''}
            </div>`;
        }

        if (props.length) {
            // Synthèse en une ligne : ce que coûtent les propositions retenues, ce qu'il reste
            const monthly = selected.reduce((s, p) => s + this._sgMonthly(p), 0);
            const ref = sg.meta?.regular_salary || 0;
            const engaged = sg.meta?.already_engaged_monthly || 0;
            let rest = '';
            if (ref > 0) {
                const left = ref - engaged - monthly;
                rest = left >= 0
                    ? t(isOrg ? 'sg_left_org' : 'sg_left', isOrg ? 'il reste {amount} sur vos recettes' : 'il reste {amount} sur votre paie', { amount: formatCurrency(left) })
                    : t(isOrg ? 'sg_over_org' : 'sg_over', isOrg ? 'dépasse vos recettes de {amount}' : 'dépasse votre paie de {amount}', { amount: formatCurrency(-left) });
                rest = `<span class="privacy-blur${left >= 0 ? '' : ' sg-over'}">${rest}</span>`;
            }
            const count = selected.length > 1 ? t('sg_count_many', '{n} propositions retenues', { n: selected.length }) : t('sg_count_one', '{n} proposition retenue', { n: selected.length });
            html += `<p class="sg-summary"><strong>${count}</strong> · <span class="privacy-blur">${t('sg_per_month', '{amount} par mois', { amount: formatCurrency(monthly) })}</span>${rest ? ` · ${rest}` : ''}</p>`;

            // Actions secondaires : l'IA en option, la marge des montants repliée
            const marginLevels = [[1, t('sg_margin_tight', 'Au plus juste')], [2, t('sg_margin_usual', 'Habituel')], [4, t('sg_margin_wide', 'Avec marge')]];
            const edited = props.some(p => p.edited);
            html += `<div class="sg-tools">
                ${this._sgAiEnabled() && sg.source === 'analysis' && sg.engine !== 'ai' ? `<button type="button" class="btn btn-secondary bv-btn-compact" onclick="window.BudgetsView.refineSuggestionsWithAi()" ${busy ? 'disabled' : ''}>${this._bvIcon('bulb', 14)}<span>${t('sg_refine_ai', 'Affiner avec l\'IA')}</span></button>` : ''}
                ${sg.source === 'analysis' ? `<details class="sg-margin" ${this._sgMarginOpen ? 'open' : ''} ontoggle="window.BudgetsView._sgMarginOpen = this.open">
                    <summary>${t('sg_adjust', 'Ajuster les montants')}${this._bvIcon('chevronDown', 14)}</summary>
                    <div class="sg-margin-body">
                        <div class="sg-seg" role="radiogroup" aria-label="${t('sg_adjust', 'Ajuster les montants')}">
                            ${marginLevels.map(([lvl, label]) => `<button type="button" role="radio" aria-checked="${sg.sensitivity === lvl}" class="${sg.sensitivity === lvl ? 'is-on' : ''}" onclick="window.BudgetsView.setSuggestionMargin(${lvl})" ${busy ? 'disabled' : ''}>${label}</button>`).join('')}
                        </div>
                        <p class="sg-hint">${t('sg_margin_hint', 'Au plus juste : la moyenne de vos dépenses. Avec marge : de quoi absorber les mois plus chargés.')}</p>
                        ${edited ? `<button type="button" class="sg-link" onclick="window.BudgetsView.resetSuggestionAmounts()">${t('sg_reset_amounts', 'Revenir aux montants proposés')}</button>` : ''}
                    </div>
                </details>` : ''}
            </div>`;

            const row = (p:Proposal, i:number) => {
                const unit = p.period === 'yearly' ? t('sg_unit_year', '€/an') : t('sg_unit_month', '€/mois');
                const cats = p.categories.map(c => {
                    const share = p.catAmounts[c] || 0;
                    return `<li class="sg-cat"><span>${this._sgEsc(c)}</span><span class="sg-cat-amt privacy-blur">${formatCurrency(share)}</span>
                        ${p.decisionId ? '' : `<button type="button" class="sg-cat-x" aria-label="${this._sgEsc(t('sg_remove_cat', 'Retirer {cat}', { cat: c }))}" onclick="window.BudgetsView.removeSuggestionCategory(${i}, ${this._sgEsc(JSON.stringify(c))})">${this._bvIcon('close', 12)}</button>`}</li>`;
                }).join('');
                const examples = [...new Set(p.categories.flatMap(c => (p.catDetails[c]?.top_descs || [])))].slice(0, 3);
                const aiReason = p.reason && !/^(Basé sur|Based on|Même type|Same kind|Dépense ponctuelle|One-off)/.test(p.reason) ? p.reason : '';
                const hint = aiReason || (examples.length ? t('sg_examples', 'Ex. : {list}', { list: examples.join(', ') }) : '');
                let meta;
                if (p.kind === 'recalibration') {
                    meta = t('sg_meta_recalib', 'Plafond actuel {from} → {to}', {
                        from: formatCurrency(p.currentAmount), to: formatCurrency(p.amount || 0) });
                } else if (p.targetId) {
                    meta = t('sg_meta_addition', 'Enveloppe existante · plafond {from} → {to}', {
                        from: formatCurrency(p.currentAmount), to: formatCurrency(p.currentAmount + (p.amount || 0)) });
                } else {
                    meta = p.period === 'yearly'
                        ? t('sg_meta_yearly', 'Enveloppe annuelle · environ {amount} par mois', { amount: formatCurrency(this._sgMonthly(p)) })
                        : t('sg_meta_monthly', 'Enveloppe mensuelle');
                }
                if (p.exceptional) meta += ` · ${t('sg_meta_oneoff', 'dépenses ponctuelles')}`;
                const label = p.targetId ? this._sgEsc(p.targetName || p.name) : this._sgEsc(p.name);
                return `
                <li class="sg-item ${p.selected ? '' : 'is-off'}"${p.targetId ? ` data-sg-target="${p.targetId}"` : ''}>
                    <input type="checkbox" class="sg-check" ${p.selected ? 'checked' : ''} aria-label="${this._sgEsc(t('sg_keep', 'Retenir {name}', { name: p.targetName || p.name }))}"
                           onchange="window.BudgetsView.toggleSuggestion(${i}, this.checked)">
                    <div class="sg-main">
                        <div class="sg-line">
                            ${p.targetId || p.decisionId && p.kind !== 'creation'
                                ? `<span class="sg-name">${label}</span>`
                                : `<input type="text" class="sg-name-input" value="${label}" maxlength="60" aria-label="${t('sg_name', "Nom de l'enveloppe")}" onchange="window.BudgetsView.renameSuggestion(${i}, this.value)">`}
                            <label class="sg-amount privacy-blur">
                                <span class="sr-only">${p.kind === 'recalibration' ? t('sg_amount_new', 'Nouveau plafond') : p.targetId ? t('sg_amount_added', 'Montant ajouté') : t('sg_amount', 'Plafond')}</span>
                                ${p.kind === 'addition' ? '<span aria-hidden="true">+</span>' : ''}
                                <input type="number" inputmode="decimal" min="0" step="1" value="${p.amount}" onchange="window.BudgetsView.setSuggestionAmount(${i}, this.value)">
                                <span class="sg-unit">${unit}</span>
                            </label>
                        </div>
                        <div class="sg-meta privacy-blur">${meta}</div>
                        ${cats ? `<ul class="sg-cats">${cats}</ul>` : ''}
                        ${(p.kind === 'recalibration' ? p.reason : hint) ? `<p class="sg-hint">${this._sgEsc(p.kind === 'recalibration' ? p.reason : hint)}</p>` : ''}
                        ${p.decisionId ? `<button type="button" class="sg-link sg-dismiss" onclick="window.BudgetsView.dismissSuggestion(${i})">${t('sg_dismiss', 'Écarter')}</button>` : ''}
                    </div>
                </li>`;
            };
            const indexed = props.map((p, index) => ({p,index}));
            const groups = [
                ['addition','sg_group_additions','À ajouter à vos enveloppes'],
                ['recalibration','sg_group_recalibs','Plafonds à revoir'],
                ['creation','sg_group_creations','Nouvelles enveloppes'],
            ];
            for (const [kind,key,label] of groups) {
                const items = indexed.filter(({p}) => p.kind === kind);
                if (!items.length) continue;
                html += `<section class="sg-group"><h4>${t(key,label)}</h4>
                    <ul class="sg-list">${items.map(({p,index}) => row(p,index)).join('')}</ul></section>`;
            }
        }

        // Catégories sans proposition : on peut les rattacher à une proposition
        if (sg.unclassified.length) {
            const options = props.map((p, i) => `<option value="${i}">${this._sgEsc(p.targetName || p.name)}</option>`).join('');
            html += `<section class="sg-group"><h4>${t('sg_group_unclassified', 'Sans proposition')}</h4>
                <p class="sg-hint">${t('sg_unclassified_hint', 'Catégories sans enveloppe proposée, souvent des dépenses ponctuelles. Vous pouvez les rattacher à une proposition.')}</p>
                <ul class="sg-loose">${sg.unclassified.map(u => {
                    const name = u.name;
                    return `<li><span>${this._sgEsc(name)}</span>${props.length ? `<select aria-label="${this._sgEsc(t('sg_assign', 'Rattacher {cat} à', { cat: name }))}" onchange="if(this.value!==''){window.BudgetsView.assignSuggestionCategory(${this._sgEsc(JSON.stringify(name))}, this.value)}">
                        <option value="">${t('sg_assign_to', 'Rattacher à…')}</option>${options}</select>` : ''}</li>`;
                }).join('')}</ul></section>`;
        }

        const fixed = sg.meta?.fixed_categories || [];
        if (fixed.length) {
            const names = fixed.slice(0, 4).map(c => c.name).join(', ') + (fixed.length > 4 ? t('sg_and_more', ' et {n} autres', { n: fixed.length - 4 }) : '');
            html += `<p class="sg-footnote">${this._sgEsc(t('sg_fixed_note', 'Charges prévues sans enveloppe, déjà suivies par vos récurrences : {names}.', { names }))}</p>`;
        }

        body.innerHTML = html;

        // Pied : une seule action principale, nommée par ce qu'elle fait
        const nCreate = selected.filter(p => p.kind === 'creation').length;
        const nAdd = selected.filter(p => p.kind === 'addition').length;
        const nRecalib = selected.filter(p => p.kind === 'recalibration').length;
        let primary;
        if (nRecalib && (nCreate || nAdd)) primary = t('sg_apply_many', 'Appliquer {n} propositions', { n: selected.length });
        else if (nRecalib) primary = nRecalib > 1 ? t('sg_apply_recalib_many', 'Ajuster {n} plafonds', { n: nRecalib }) : t('sg_apply_recalib_one', 'Ajuster le plafond');
        else if (nCreate && nAdd) primary = t('sg_apply_both', 'Créer {c} et compléter {a}', { c: nCreate, a: nAdd });
        else if (nAdd) primary = nAdd > 1 ? t('sg_apply_add_many', 'Compléter {n} enveloppes', { n: nAdd }) : t('sg_apply_add_one', "Compléter l'enveloppe");
        else primary = nCreate > 1 ? t('sg_apply_create_many', 'Créer {n} enveloppes', { n: nCreate }) : t('sg_apply_create_one', "Créer l'enveloppe");
        foot.innerHTML = `
            <button type="button" class="btn btn-secondary" data-sg-close>${t('btn_cancel', 'Annuler')}</button>
            <button type="button" class="btn btn-primary" id="sgApply" onclick="window.BudgetsView.applySuggestions()" ${busy || !selected.length ? 'disabled' : ''}>${primary}</button>`;
    },

    // ── Application ──

    async applySuggestions() {
        const sg = this.sg;
        if (!sg || sg.loading) return;
        const chosen = sg.proposals.filter(p => this._sgKeep(p));
        if (!chosen.length) return;
        const btn = document.querySelector<HTMLButtonElement>('#sgApply');
        if (btn) btn.disabled = true;
        let created = 0, completed = 0, adjusted = 0;
        const failed = [];
        const beforeIds = new Set((this.budgets || []).map(b => b.id));
        const changes:Change[] = [];
        for (const p of chosen) {
            try {
                if (p.decisionId && p.kind !== 'creation') {
                    const b = (this.budgets || []).find(x => x.id === p.targetId);
                    const from = b ? (b.monthly_amount || 0) : p.currentAmount;
                    const to = p.kind === 'recalibration'
                        ? Math.round((p.amount || 0) * 100) / 100
                        : Math.round((from + (p.amount || 0)) * 100) / 100;
                    await API.post(`/api/budgets/autopilot/suggestions/${p.decisionId}/approve`, { custom_amount: to });
                    if (p.targetId != null) changes.push({ id: p.targetId, kind: p.kind === 'recalibration' ? 'adjusted' : 'completed', added: p.kind === 'addition' ? p.categories : [], from, to });
                    if (p.kind === 'recalibration') adjusted++; else completed++;
                } else if (p.decisionId) {
                    const res = await API.post<{budget_id:number;name:string}>(`/api/budgets/autopilot/suggestions/${p.decisionId}/approve`, { custom_amount: p.amount || null });
                    if (res && res.budget_id && p.name && p.name !== res.name) await API.put(`/api/budgets/${res.budget_id}`, { name: p.name });
                    created++;
                } else if (p.targetId) {
                    const b = (this.budgets || []).find(x => x.id === p.targetId);
                    if (!b) throw new Error(this._sgT('bv_ai_target_missing', "L'enveloppe visée n'existe plus."));
                    const categories = [...new Set([...(b.categories || []), ...p.categories])];
                    const amount = Math.round(((b.monthly_amount || 0) + (p.amount || 0)) * 100) / 100;
                    await API.put(`/api/budgets/${b.id}`, { categories, monthly_amount: amount });
                    changes.push({ id: b.id, kind: 'completed', added: p.categories.filter(c => !(b.categories || []).includes(c)), from: b.monthly_amount || 0, to: amount });
                    completed++;
                } else {
                    await API.post('/api/budgets/', {
                        name: p.name, monthly_amount: p.amount || 0, period: p.period,
                        is_project: false, categories: p.categories,
                    });
                    created++;
                }
                p.applied = true;
            } catch (e) {
                failed.push(`${p.targetName || p.name} : ${errorMessage(e) || ''}`);
            }
        }
        sg.proposals = sg.proposals.filter(p => !p.applied);
        await this.loadBudgets();
        (this.budgets || []).filter(b => !beforeIds.has(b.id)).forEach(b => changes.push({ id: b.id, kind: 'created' }));
        // Une enveloppe complétée deux fois garde un seul repère : du plafond de départ au dernier
        const merged:Record<number,Change> = {};
        changes.forEach(c => {
            const m = merged[c.id];
            merged[c.id] = m ? { ...m, to: c.to, added: [...(m.added || []), ...(c.added || [])] } : c;
        });
        this._rememberChanges(Object.values(merged));
        if (this.loadAutopilotSuggestions) await this.loadAutopilotSuggestions();
        await this.loadStatus();
        window.app?.refreshSidebar();

        const parts = [];
        if (created) parts.push(created > 1 ? this._sgT('sg_done_created_many', '{n} enveloppes créées', { n: created }) : this._sgT('sg_done_created_one', '1 enveloppe créée'));
        if (completed) parts.push(completed > 1 ? this._sgT('sg_done_completed_many', '{n} enveloppes complétées', { n: completed }) : this._sgT('sg_done_completed_one', '1 enveloppe complétée'));
        if (adjusted) parts.push(adjusted > 1 ? this._sgT('sg_done_adjusted_many', '{n} plafonds ajustés', { n: adjusted }) : this._sgT('sg_done_adjusted_one', '1 plafond ajusté'));
        if (failed.length) {
            sg.error = this._sgT('sg_apply_failed', 'Certaines propositions n\'ont pas pu être appliquées : {list}', { list: failed.join(' ; ') });
            this._sgRender();
            if (parts.length) showToast(parts.join(', '), 'success');
            return;
        }
        if (parts.length) showToast(parts.join(', '), 'success');
        this.sg = null;
        this.closeSuggestions();
        this._flashChanges(Object.keys(merged).map(Number));
    },

    // Changements appliqués : repérés sur la page pendant deux minutes, le temps de les vérifier
    _rememberChanges(changes:Change[]) {
        this._sgChanges = changes.length
            ? { until: Date.now() + 120000, byId: Object.fromEntries(changes.map(c => [c.id, c])) }
            : null;
    },

    recentChange(id:number) {
        const c = this._sgChanges;
        return c && Date.now() < c.until ? c.byId[id] || null : null;
    },

    _flashChanges(ids:number[]) {
        const rows = ids.map(id => document.querySelector(`.bv-env[data-budget-id="${id}"]`)).filter((el): el is Element => el !== null);
        rows.forEach(row => {
            const fold = row.closest('details');
            if (fold && !fold.open) fold.open = true;
            row.classList.add('bv-env--flash');
            row.addEventListener('animationend', () => row.classList.remove('bv-env--flash'), { once: true });
        });
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (rows[0]) rows[0].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    },
});
