// analytics_trends.js — Synthèse en graphiques, ce qui venait de la page Tendances : évolution du solde (avec les
// années précédentes en comparaison) et moyennes et rythme. Suit la période et les comptes choisis en haut de la page.
import {type Point, type Range, type AnalyticsAccount, type Rhythm, type BalanceSeries} from './balancePlot.ts';
export const analyticsTrends = {
    MAX_POINTS: 400,         // au-delà, un point par semaine ou plus pour garder la courbe légère
    _history: null as Point[] | null,          // solde jour par jour, tout l'historique, pour les comptes affichés
    _historyKey: null as string | null,
    _seq: 0,

    _t(key:string, fallback:string) {
        const v = window.i18n && window.i18n.t(key);
        return v && v !== key ? v : fallback;
    },
    _get(key:string) { try { return window.ProfileStorage?.get(key); } catch (e) { return null; } },
    _set(key:string, v:string) { try { window.ProfileStorage?.set(key, v); } catch (e) { /* préférence non retenue */ } },

    async load() {
        const seq = ++this._seq;
        const range = this.range();
        const acc = this._accountsKey();
        // « Rapprochés seulement » : le solde de la barre latérale ; sinon toutes les opérations jusqu'à aujourd'hui
        const rec = window.AnalyticsView && window.AnalyticsView.reconciled === 'reconciled' ? 'reconciled' : 'all';
        const bal = this.balanceKey(window.AnalyticsView && window.AnalyticsView.selectedAccountIds, window.app && window.app.accounts);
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
        return {rhythm, noLoans:bal.noLoans, ...this.balanceSeries(this._history ?? [],range,true)};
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
    balanceSeries(hist: Point[], r: Range, compare: boolean, colors = ['var(--an-s1)', 'var(--an-other)', 'var(--an-s4)']): {list:BalanceSeries[];canCompare:boolean} {
        if (!hist.length) return {list:[],canCompare:false};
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
        if (start > end) return {list:[],canCompare:false};
        const label = (k: number) => r.kind === 'year' ? String(r.year - k)
            : k === 0 ? this._t('analytics_balance_this_period', 'Période choisie')
            : k === 1 ? this._t('analytics_balance_year_before', 'Un an avant') : this._t('analytics_balance_two_years_before', 'Deux ans avant');
        const list = [{ k: 0, label: label(0), points: take(start, end), cls: 'an-line-0', color: colors[0] }];
        const days = (Date.parse(end) - Date.parse(start)) / 86400000;
        const canCompare = r.kind !== 'all' && days <= 366;
        if (canCompare && compare) {
            [1, 2].forEach(k => {
                const s = this._shiftYear(start, k), e = this._shiftYear(end, k);
                if (e < first) return;
                list.push({ k, label: label(k), points: take(s, e), cls: `an-line-${k}`, color: colors[k] });
            });
        }
        return {list,canCompare};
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

};
