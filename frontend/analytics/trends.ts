// analytics_trends.js — Synthèse en graphiques, ce qui venait de la page Tendances : évolution du solde (avec les
// années précédentes en comparaison) et moyennes et rythme. Suit la période et les comptes choisis en haut de la page.
import {sampledBalance, type Point, type Range, type AnalyticsAccount, type Rhythm, type BalanceSeries} from './balancePlot.ts';
export const analyticsTrends = {
    MAX_POINTS: 400,         // au-delà, un point par semaine ou plus pour garder la courbe légère
    _history: null as Point[] | null,          // solde jour par jour, tout l'historique, pour les comptes affichés
    _historyKey: null as string | null,
    _rhythm: null as Rhythm | null,
    _seq: 0,
    _canCompare: false,
    _noLoans: false,
    _lastWidth: 0,

    _t(key:string, fallback:string) {
        const v = window.i18n && window.i18n.t(key);
        return v && v !== key ? v : fallback;
    },
    _get(key:string) { try { return window.ProfileStorage?.get(key); } catch (e) { return null; } },
    _set(key:string, v:string) { try { window.ProfileStorage?.set(key, v); } catch (e) { /* préférence non retenue */ } },

    cardsHTML() {
        const t = (k: string, f: string) => this._t(k, f);
        const gran = this._granularity();
        const g = (v: string, k: string, f: string) => `<button type="button" data-gran="${v}" aria-pressed="${gran === v}">${t(k, f)}</button>`;
        const tile = (id: string, k: string, f: string) => `
            <div class="an-rhythm-tile">
                <span class="an-rhythm-label">${t(k, f)}</span>
                <span class="an-rhythm-value privacy-blur" id="anRhythm${id}">—</span>
            </div>`;
        return `
            <section class="an-chart-card an-card-rhythm" aria-labelledby="anRhythmTitle">
                <header class="an-chart-head an-chart-head-stack">
                    <div class="an-chart-head-row">
                        <h3 id="anRhythmTitle" class="an-chart-title">${t('analytics_chart_rhythm', 'Moyennes et rythme')}</h3>
                        <div class="analytics-mode-toggle is-compact" role="group" aria-label="${window.escapeHtml(t('overview_granularity_label', 'Affichage :'))}">
                            ${g('month', 'overview_granularity_month', 'Mois')}
                            ${g('week', 'overview_granularity_week', 'Semaine')}
                            ${g('day', 'overview_granularity_day', 'Jour')}
                            ${g('hour', 'overview_granularity_hour', 'Heure')}
                        </div>
                    </div>
                    <div class="an-chart-sub" id="anRhythmBasis"></div>
                </header>
                <div class="an-rhythm-grid">
                    ${tile('Income', 'overview_rhythm_income', 'Revenus')}
                    ${tile('Fixed', 'overview_rhythm_fixed', 'Dépenses fixes')}
                    ${tile('Var', 'overview_rhythm_var', 'Dépenses variables')}
                    ${tile('Net', 'overview_rhythm_net', 'Solde net')}
                </div>
            </section>
            <section class="an-chart-card an-card-balance" aria-labelledby="anBalanceTitle">
                <header class="an-chart-head an-chart-head-stack">
                    <div class="an-chart-head-row">
                        <h3 id="anBalanceTitle" class="an-chart-title">${t('analytics_chart_balance', 'Évolution du solde')}</h3>
                        <label class="an-compare-toggle" id="anCompareWrap">
                            <span>${t('analytics_chart_compare_years', 'Comparer aux années précédentes')}</span>
                            <span class="toggle-switch"><input type="checkbox" id="anCompareCheck" ${this._compare() ? 'checked' : ''}><span class="slider"></span></span>
                        </label>
                    </div>
                    <div class="an-chart-sub" id="anBalanceScope"></div>
                    <div class="an-legend-inline" id="anBalanceLegend"></div>
                </header>
                <div class="an-bars-wrap" id="anBalanceWrap"><p class="an-chart-empty">⏳</p></div>
                <div id="anBalanceTable"></div>
            </section>`;
    },

    // Appelé après chaque rendu de la Synthèse en graphiques
    async mount(container:HTMLElement) {
        const seq = ++this._seq;
        const check = container.querySelector<HTMLInputElement>('#anCompareCheck');
        if (check) check.addEventListener('change', () => { this._set('analytics_balance_compare', check.checked ? '1' : '0'); this.drawBalance(); });
        container.querySelectorAll<HTMLElement>('[data-gran]').forEach(btn => btn.addEventListener('click', () => {
            this._set('analytics_rhythm_granularity', btn.dataset.gran!);
            container.querySelectorAll<HTMLElement>('[data-gran]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
            this._drawRhythm();
        }));
        const range = this.range();
        const acc = this._accountsKey();
        // « Rapprochés seulement » : le solde de la barre latérale ; sinon toutes les opérations jusqu'à aujourd'hui
        const rec = window.AnalyticsView && window.AnalyticsView.reconciled === 'reconciled' ? 'reconciled' : 'all';
        const bal = this.balanceKey(window.AnalyticsView && window.AnalyticsView.selectedAccountIds, window.app && window.app.accounts);
        this._noLoans = bal.noLoans;
        const histKey = `${bal.key}|${rec}`;
        const rhythmUrl = `/api/stats/rhythm?lookback=all&sensitivity=5${acc !== 'total' ? `&account_ids=${acc}` : ''}`
            + (range.start ? `&date_start=${range.start}` : '') + `&date_end=${range.end}`;
        const needHistory = this._historyKey !== histKey || !this._history;
        const [hist, rhythm] = await Promise.all([
            needHistory ? API.get<{history: Point[]}>(`/api/stats/trends/${bal.key}?reconciled=${rec}`).catch(() => null) : Promise.resolve(null),
            API.get<Rhythm>(rhythmUrl).catch(() => null),
        ]);
        if (seq !== this._seq) return;  // un rendu plus récent a pris la main
        if (needHistory) {
            this._history = hist && Array.isArray(hist.history) ? hist.history : [];
            this._historyKey = histKey;
        }
        this._rhythm = rhythm;
        this.drawBalance();
        this._drawRhythm();
    },

    // Solde : « Tous » = comptes et livrets, sans les prêts (leur solde négatif écraserait les variations de la
    // trésorerie) ; un prêt coché explicitement reste compté. Aussi utilisé par l'export PDF.
    balanceKey(ids: number[] | null | undefined, accounts?:AnalyticsAccount[]) {
        if (ids && ids.length) return { key: ids.slice().sort((a, b) => a - b).join(','), noLoans: false };
        const all = accounts || [];
        const keep = all.filter(a => !a.is_loan).map(a => a.id).sort((a, b) => a - b);
        if (keep.length === all.length || !keep.length) return { key: 'total', noLoans: false };
        return { key: keep.join(','), noLoans: true };
    },

    _accountsKey() {
        const ids = window.AnalyticsView && window.AnalyticsView.selectedAccountIds;
        return ids && ids.length ? ids.slice().sort((a, b) => a - b).join(',') : 'total';
    },

    _compare() { return this._get('analytics_balance_compare') === '1'; },
    _granularity(): 'month' | 'week' | 'day' | 'hour' {
        const v = this._get('analytics_rhythm_granularity');
        return v === 'week' || v === 'day' || v === 'hour' ? v : 'month';
    },

    _iso(d:Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },

    // Période de la Synthèse en dates : année, mois glissants (0 = tout l'historique) ou période personnalisée
    range(): Range {
        const v = window.AnalyticsView;
        const today = new Date();
        const iso = (d: Date) => this._iso(d);
        if (v.customRange && v.customRange.enabled && v.customRange.start && v.customRange.end) {
            return { start: v.customRange.start, end: v.customRange.end, kind: 'custom' };
        }
        if (v.selectedYear) return { start: `${v.selectedYear}-01-01`, end: `${v.selectedYear}-12-31`, kind: 'year', year: v.selectedYear };
        const m = v.months || 0;
        if (m <= 0) return { start: null, end: iso(today), kind: 'all' };
        return { start: iso(new Date(today.getFullYear(), today.getMonth() - (m - 1), 1)), end: iso(today), kind: 'rolling' };
    },

    // ── Évolution du solde ────────────────────────────────────────────────

    _shiftYear(isoDate:string, k:number) {
        const [y, m, d] = isoDate.split('-').map(Number);
        const last = new Date(y - k, m, 0).getDate();
        return `${y - k}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
    },

    // Courbe de la période, puis la même fenêtre un et deux ans plus tôt (comparaison).
    // Aussi utilisé par l'export PDF, avec son historique, sa période et ses couleurs.
    _seriesList(history?: Point[], range?: Range, comparison?: boolean, colors = ['var(--an-s1)', 'var(--an-other)', 'var(--an-s4)']): BalanceSeries[] {
        const hist = history ?? this._history ?? [];
        const r = range ?? this.range();
        const compare = comparison ?? this._compare();
        if (!hist.length) return [];
        const today = this._iso(new Date());
        const end = r.end < today ? r.end : today;
        // Historique plus court que la période : la courbe commence au premier jour connu, sans vide à gauche
        const start = r.start && r.start > hist[0].date ? r.start : hist[0].date;
        const byDate = new Map(hist.map(h => [h.date, h.balance]));
        const first = hist[0].date;
        const take = (s: string, e: string) => {
            const out = [];
            const d = new Date(s + 'T00:00:00');
            const stop = new Date(e + 'T00:00:00');
            let last: number | null = null;
            for (; d <= stop; d.setDate(d.getDate() + 1)) {
                const k = this._iso(d);
                if (k < first) { out.push({ date: k, balance: null }); continue; }
                if (byDate.has(k)) last = byDate.get(k) ?? null;
                out.push({ date: k, balance: last });
            }
            return out;
        };
        if (start > end) return [];
        const label = (k: number) => r.kind === 'year' ? String(r.year - k)
            : k === 0 ? this._t('analytics_balance_this_period', 'Période choisie')
            : k === 1 ? this._t('analytics_balance_year_before', 'Un an avant') : this._t('analytics_balance_two_years_before', 'Deux ans avant');
        const list = [{ k: 0, label: label(0), points: take(start, end), cls: 'an-line-0', color: colors[0] }];
        const days = (Date.parse(end) - Date.parse(start)) / 86400000;
        this._canCompare = r.kind !== 'all' && days <= 366;
        if (this._canCompare && compare) {
            [1, 2].forEach(k => {
                const s = this._shiftYear(start, k), e = this._shiftYear(end, k);
                if (e < first) return;
                list.push({ k, label: label(k), points: take(s, e), cls: `an-line-${k}`, color: colors[k] });
            });
        }
        return list;
    },

    drawBalance() {
        const wrap = document.getElementById('anBalanceWrap');
        if (!wrap) return;
        const list = this._seriesList();
        const legend = document.getElementById('anBalanceLegend');
        const compareWrap = document.getElementById('anCompareWrap');
        if (compareWrap) compareWrap.hidden = !this._canCompare;
        const scope = document.getElementById('anBalanceScope');
        if (scope) scope.textContent = this._noLoans ? this._t('analytics_balance_no_loans', 'Comptes et livrets, sans les prêts') : '';
        const table = document.getElementById('anBalanceTable');
        if (!list.length || !list[0].points.some(p => p.balance !== null)) {
            wrap.innerHTML = `<p class="an-chart-empty">${this._t('analytics_no_data', 'Aucune donnée trouvée sur cette période.')}</p>`;
            if (legend) legend.innerHTML = '';
            if (table) table.innerHTML = '';
            return;
        }
        if (legend) legend.innerHTML = list.length > 1 ? list.map(s =>
            `<span><i class="an-swatch ${s.k ? 'is-dashed' : ''}" style="background:${s.color}"></i>${window.escapeHtml(s.label)}</span>`).join('') : '';

        const W = Math.max(280, Math.floor(wrap.clientWidth));
        this._lastWidth = W;
        const H = 240;
        const {idx, lo, hi} = sampledBalance(list, this.MAX_POINTS);
        const ticks = this._rangeTicks(lo, hi, 4);
        const C = window.AnalyticsCharts;
        const tickLabels = ticks.map(v => (v < 0 ? '−' : '') + C._compact(Math.abs(v)));
        const padL = Math.ceil(Math.max(...tickLabels.map(l => window.AnalyticsView._measureText(l, 11)))) + 10;
        const padR = 6, padT = 8, padB = 24;
        const plotW = W - padL - padR, plotH = H - padT - padB;
        const y0 = ticks[0], y1 = ticks[ticks.length - 1];
        const x = (j: number) => padL + (idx.length === 1 ? plotW / 2 : (j / (idx.length - 1)) * plotW);
        const y = (v: number) => padT + plotH - ((v - y0) / (y1 - y0)) * plotH;

        const grid = ticks.map((v, i) => `
            <line class="an-grid" x1="${padL}" x2="${W - padR}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"></line>
            <text class="an-axis" x="${padL - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${tickLabels[i]}</text>`).join('');
        const zero = y0 < 0 && y1 > 0 ? `<line class="an-baseline" x1="${padL}" x2="${W - padR}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"></line>` : '';

        // Libellés de mois sous l'axe, sans chevauchement
        const pts = list[0].points;
        const monthStarts: {j:number; mk:string}[] = [];
        idx.forEach((i, j) => { const d = pts[i].date; if (j === 0 || d.slice(0, 7) !== pts[idx[j - 1]].date.slice(0, 7)) monthStarts.push({ j, mk: d.slice(0, 7) }); });
        const labelW = window.AnalyticsView._measureText(window.AnalyticsView.formatShortMonth(monthStarts[0].mk), 11) + 10;
        const every = Math.max(1, Math.ceil(labelW / (plotW / Math.max(1, monthStarts.length))));
        // Le premier mois s'aligne sur le bord gauche plutôt que de disparaître (courbe qui commence en cours de mois)
        const xLabels = monthStarts.filter((m, k) => k % every === 0 && (k === 0 || x(m.j) - labelW / 2 >= x(0) + labelW) && x(m.j) + labelW / 2 <= W)
            .map((m, k) => {
                const edge = k === 0 && x(m.j) - labelW / 2 < padL - 4;
                return `<text class="an-axis" x="${(edge ? padL : x(m.j)).toFixed(1)}" y="${H - 6}" text-anchor="${edge ? 'start' : 'middle'}">${window.AnalyticsView.formatShortMonth(m.mk)}</text>`;
            }).join('');

        // Dernière série en premier : la période choisie se dessine par-dessus
        const lines = list.slice().reverse().map(s => {
            let d = '', pen = false;
            idx.forEach((i, j) => {
                const p = s.points[i];
                if (!p || p.balance === null) { pen = false; return; }
                d += `${pen ? 'L' : 'M'} ${x(j).toFixed(1)} ${y(p.balance).toFixed(1)} `;
                pen = true;
            });
            return d ? `<path class="an-line ${s.cls}" style="stroke:${s.color}" d="${d}"></path>` : '';
        }).join('');

        wrap.innerHTML = `
            <svg class="an-bars an-balance" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="anBalanceTitle">
                <g class="privacy-blur">${grid}</g>
                ${zero}
                <g class="privacy-blur">${lines}</g>
                ${xLabels}
                <line class="an-cross" x1="0" x2="0" y1="${padT}" y2="${padT + plotH}" visibility="hidden"></line>
                <g class="an-dots"></g>
                <rect class="an-hit" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}"></rect>
            </svg>
            <div class="an-tip" hidden></div>`;
        this._bindBalance(wrap, list, idx, x, y, padL, plotW);
        this._drawTable(list);
    },

    _bindBalance(wrap: HTMLElement, list: BalanceSeries[], idx: number[], x: (j:number)=>number, y: (v:number)=>number, padL:number, plotW:number) {
        const svg = wrap.querySelector('svg');
        const tip = wrap.querySelector<HTMLElement>('.an-tip');
        if (!svg || !tip) return;
        const cross = svg.querySelector('.an-cross');
        const dots = svg.querySelector('.an-dots');
        if (!cross || !dots) return;
        const lang = window.AnalyticsCharts._lang();
        const fmtDay = (iso:string) => new Date(iso + 'T00:00:00').toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });
        const show = (evt:PointerEvent) => {
            const r = svg.getBoundingClientRect();
            const px = (evt.clientX - r.left) * (svg.viewBox.baseVal.width / r.width);
            const j = Math.max(0, Math.min(idx.length - 1, Math.round(((px - padL) / plotW) * (idx.length - 1))));
            const i = idx[j];
            cross.setAttribute('x1', x(j).toFixed(1)); cross.setAttribute('x2', x(j).toFixed(1));
            cross.setAttribute('visibility', 'visible');
            dots.innerHTML = list.map(s => { const p = s.points[i];
                return p && p.balance !== null ? `<circle class="an-dot" cx="${x(j).toFixed(1)}" cy="${y(p.balance).toFixed(1)}" r="4" style="fill:${s.color}"></circle>` : ''; }).join('');
            tip.innerHTML = `<div class="an-tip-title">${fmtDay(list[0].points[i].date)}</div>` + list.map(s => {
                const p = s.points[i];
                if (!p || p.balance === null) return '';
                const name = list.length > 1 ? window.escapeHtml(s.label) : this._t('analytics_chart_balance_value', 'Solde');
                return `<div class="an-tip-row"><i class="an-swatch" style="background:${s.color}"></i>${name}<b class="privacy-blur">${formatCurrency(p.balance)}</b></div>`;
            }).join('');
            tip.hidden = false;
            const wr = wrap.getBoundingClientRect();
            const cx = x(j) * (r.width / svg.viewBox.baseVal.width) + (r.left - wr.left);
            const tw = tip.offsetWidth;
            let left = cx > wr.width / 2 ? cx - tw - 10 : cx + 10;
            left = Math.max(0, Math.min(left, wr.width - tw));
            tip.style.left = `${left}px`;
        };
        const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dots.innerHTML = ''; };
        svg.addEventListener('pointermove', show);
        svg.addEventListener('pointerdown', show);
        svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
        window.AnalyticsCharts._onOutside('balance', wrap, hide);
    },

    // Comparaison : début, fin et variation de chaque année affichée
    _drawTable(list: BalanceSeries[]) {
        const el = document.getElementById('anBalanceTable');
        if (!el) return;
        if (list.length < 2) { el.innerHTML = ''; return; }
        const t = (k: string, f: string) => this._t(k, f);
        const rows = list.map(s => {
            const vals = s.points.filter((p): p is Point & {balance:number} => p.balance !== null);
            if (!vals.length) return '';
            const a = vals[0].balance, b = vals[vals.length - 1].balance;
            const avg = vals.reduce((sum, p) => sum + p.balance, 0) / vals.length;
            const diff = b - a;
            return `<tr>
                <th scope="row"><i class="an-swatch ${s.k ? 'is-dashed' : ''}" style="background:${s.color}"></i>${window.escapeHtml(s.label)}</th>
                <td><span class="privacy-blur">${formatCurrency(a)}</span></td>
                <td><span class="privacy-blur">${formatCurrency(b)}</span></td>
                <td><span class="privacy-blur">${diff > 0 ? '+' : ''}${formatCurrency(diff)}</span></td>
                <td><span class="privacy-blur">${formatCurrency(avg)}</span></td>
            </tr>`;
        }).join('');
        el.innerHTML = `
            <div class="an-compare-table-wrap"><table class="an-compare-table">
                <thead><tr>
                    <th scope="col">${t('analytics_balance_col_period', 'Période')}</th>
                    <th scope="col">${t('analytics_balance_col_start', 'Début')}</th>
                    <th scope="col">${t('analytics_balance_col_end', 'Fin')}</th>
                    <th scope="col">${t('trends_th_variation', 'Variation')}</th>
                    <th scope="col">${t('trends_th_average', 'Moyenne')}</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table></div>`;
    },

    // Graduations sur [lo, hi], sans forcer le zéro (un solde vit loin de zéro)
    _rangeTicks(lo:number, hi:number, count:number) {
        const raw = (hi - lo) / count;
        const mag = Math.pow(10, Math.floor(Math.log10(raw)));
        const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) ?? 10 * mag;
        const start = Math.floor(lo / step) * step;
        const out = [];
        for (let v = start; v < hi + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
        if (out.length < 2) out.push(out[0] + step);
        return out;
    },

    // ── Moyennes et rythme ────────────────────────────────────────────────

    _drawRhythm() {
        const a = this._rhythm;
        const units = {
            month: [1, 'unit_per_month', '/ mois'],
            week: [52 / 12, 'unit_per_week', '/ sem.'],
            day: [365.25 / 12, 'unit_per_day', '/ jour'],
            hour: [(365.25 * 24) / 12, 'unit_per_hour', '/ heure'],
        } as const;
        const [div, unitKey, unitFb] = units[this._granularity()];
        const unit = this._t(unitKey, unitFb);
        const set = (id:string, v:number, signed = false) => {
            const el = document.getElementById(`anRhythm${id}`);
            if (!el) return;
            if (!a) { el.textContent = '—'; return; }
            const val = v / div;
            el.innerHTML = `${signed && val > 0 ? '+' : ''}${formatCurrency(val)} <small>${window.escapeHtml(unit)}</small>`;
        };
        set('Income', a ? a.income : 0);
        set('Fixed', a ? a.fixed : 0);
        set('Var', a ? a.variable : 0);
        set('Net', a ? a.income - a.fixed - a.variable : 0, true);
        const basis = document.getElementById('anRhythmBasis');
        if (basis) basis.textContent = a && a.nbDays
            ? window.i18n.tp('analytics_rhythm_basis', { n: a.nbDays }, `Moyennes sur ${a.nbDays} jours de la période choisie`) : '';
    },
};
