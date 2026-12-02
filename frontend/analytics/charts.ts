import {plotScale} from './balancePlot.ts';
// analytics_charts.js — Synthèse en graphiques : répartition des dépenses (barres classées ou anneau) et recettes/dépenses
// par mois (avec les transferts reçus et envoyés quand un compte est filtré), puis l'évolution du solde et les moyennes
// (analytics_trends.js, ex-page Tendances).
// Mêmes données que les tableaux (/api/stats/categories_by_month), mêmes filtres.
import {analyticsTrends} from './trends';
type Amounts = Record<string,number>;
interface ChartData {
    by_type?: Record<string,{grand_total?:number; totals_per_cat?:Amounts; totals_per_month?:Amounts}>;
    months?:string[]; transfer_flow?:{in?:Amounts; out?:Amounts};
}
interface Month {mk:string; income:number; expense:number; tin:number; tout:number}
interface Category {name:string; amount:number}
interface Breakdown {items:Category[]; total:number}
type Slice = Category & {color:string} & ({isOther:true; members:Category[]} | {isOther?:false});
interface Slices {items:Slice[]; total:number}
export const analyticsCharts = {
    TOP_ROWS: 12,            // barres : catégories visibles avant « Afficher les n catégories »
    MAX_SLICES: 12,          // anneau : au-delà, les plus petites catégories sont regroupées dans « Autres »
    _showAll: false,
    _series: [] as Month[],
    _withFlow: false,
    _lastHeight: 0,
    _resizeObs: null as ResizeObserver | null,
    _lastWidth: 0,

    _t(key:string, fallback:string) {
        const v = window.i18n && window.i18n.t(key);
        return v && v !== key ? v : fallback;
    },

    render(container:HTMLElement, data: ChartData) {
        this._series = this._monthlySeries(data);
        // Compte filtré avec des transferts : le graphique par mois montre tout ce qui entre et sort du compte
        this._withFlow = this._series.some(s => s.tin || s.tout);
        const tinLabel = this._t('analytics_chart_transfer_in', 'Transferts reçus');
        const toutLabel = this._t('analytics_chart_transfer_out', 'Transferts envoyés');

        container.innerHTML = `
            <section class="an-chart-card an-card-bars" aria-labelledby="anBarsTitle">
                <header class="an-chart-head">
                    <h3 id="anBarsTitle" class="an-chart-title">${this._withFlow
                        ? this._t('analytics_chart_flow', 'Entrées et sorties par mois')
                        : this._t('analytics_chart_monthly', 'Recettes et dépenses par mois')}</h3>
                    <div class="an-legend-inline">
                        <span><i class="an-swatch" style="background:var(--an-income)"></i>${window.app.getTypeLabel('income')}</span>
                        ${this._withFlow ? `<span><i class="an-swatch" style="background:var(--an-transfer-in)"></i>${tinLabel}</span>` : ''}
                        <span><i class="an-swatch" style="background:var(--an-expense)"></i>${this._t('export_kpi_expenses', 'Dépenses')}</span>
                        ${this._withFlow ? `<span><i class="an-swatch" style="background:var(--an-transfer-out)"></i>${toutLabel}</span>` : ''}
                    </div>
                </header>
                <div class="an-bars-wrap" id="anBarsWrap"></div>
            </section>`;

        this._drawBars();
        this._watchResize(container.parentElement || container);
    },

    // ── Répartition des dépenses ──────────────────────────────────────────

    // Barres classées par défaut ; l'anneau est au choix, retenu pour chaque profil
    _style(): 'ring' | 'bars' {
        let v = null;
        try { v = window.ProfileStorage?.get('analytics_breakdown_style'); } catch (e) { /* lecture impossible */ }
        return v === 'ring' ? 'ring' : 'bars';
    },

    _expenseBreakdown(byType: NonNullable<ChartData['by_type']>) {
        const sums: Amounts = {};
        ['expense_fixed', 'expense_var'].forEach(t => {
            const per = byType[t] && byType[t].totals_per_cat;
            if (!per) return;
            for (const [cat, v] of Object.entries(per)) {
                if (v > 0) sums[cat] = (sums[cat] || 0) + v;
            }
        });
        const items = Object.entries(sums).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
        return { items, total: items.reduce((s, c) => s + c.amount, 0) };
    },

    // Clic sur une catégorie : l'historique filtré sur l'année affichée, ou sur le mois en cours (« Ce mois-ci ») ;
    // null pour les autres périodes glissantes et la période personnalisée
    _drillTarget() {
        const v = window.AnalyticsView;
        if (!v || (v.customRange && v.customRange.enabled)) return null;
        if (v.selectedYear) return (cat:string) => v.drillDownYear(cat, v.selectedYear!);
        if (v.months === 1) {
            const d = new Date();
            const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            return (cat:string) => v.drillDown(cat, mk);
        }
        return null;
    },

    _expenseSlices({items:all, total}: Breakdown) {
        // « Autres » seulement s'il regroupe au moins deux catégories
        const keep = all.length > this.MAX_SLICES + 1 ? all.slice(0, this.MAX_SLICES) : all;
        const rest = all.slice(keep.length);
        const items:Slice[] = keep.map((c, i) => ({ ...c, color: `var(--an-s${i + 1})` }));
        if (rest.length) {
            items.push({
                name: this._t('analytics_chart_other', 'Autres'),
                amount: rest.reduce((s, c) => s + c.amount, 0),
                color: 'var(--an-other)',
                isOther: true,
                members: rest,
            });
        }
        return { items, total };
    },

    ringPaths({items,total}: Slices) {
        let angle = -Math.PI / 2;
        return items.map(slice => {
            const start = angle;
            angle += slice.amount / total * 2 * Math.PI;
            return items.length === 1 ? this._ringPath(100,100,92,60) : this._arcPath(100,100,92,60,start,angle,2);
        });
    },

    _arcPath(cx:number, cy:number, rO:number, rI:number, a0:number, a1:number, gap:number) {
        // Retire un demi-écart de chaque côté, en angle, pour que l'espace reste de largeur constante
        const dO = (gap / 2) / rO, dI = (gap / 2) / rI;
        const o0 = a0 + dO, o1 = Math.max(o0, a1 - dO);
        const i0 = a0 + dI, i1 = Math.max(i0, a1 - dI);
        const large = (a1 - a0) > Math.PI ? 1 : 0;
        const p = (r:number, a:number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
        return `M ${p(rO, o0)} A ${rO} ${rO} 0 ${large} 1 ${p(rO, o1)} L ${p(rI, i1)} A ${rI} ${rI} 0 ${large} 0 ${p(rI, i0)} Z`;
    },

    _ringPath(cx:number, cy:number, rO:number, rI:number) {
        return `M ${cx - rO} ${cy} a ${rO} ${rO} 0 1 0 ${rO * 2} 0 a ${rO} ${rO} 0 1 0 ${-rO * 2} 0 Z `
             + `M ${cx - rI} ${cy} a ${rI} ${rI} 0 1 1 ${rI * 2} 0 a ${rI} ${rI} 0 1 1 ${-rI * 2} 0 Z`;
    },

    // ── Recettes et dépenses par mois ─────────────────────────────────────

    _monthlySeries(data: ChartData) {
        const bt = data.by_type || {};
        const per = (t:string) => (bt[t] && bt[t].totals_per_month) || {};
        const inc = per('income'), fx = per('expense_fixed'), vr = per('expense_var');
        // Sens des transferts, envoyé seulement quand des comptes sont filtrés
        const flow = data.transfer_flow || {};
        const tIn = flow.in || {}, tOut = flow.out || {};
        return (data.months || []).map(mk => ({
            mk,
            income: inc[mk] || 0,
            expense: (fx[mk] || 0) + (vr[mk] || 0),
            tin: tIn[mk] || 0,
            tout: tOut[mk] || 0,
        }));
    },

    _drawBars() {
        const wrap = document.getElementById('anBarsWrap');
        if (!wrap) return;
        const series = this._series || [];
        if (!series.length || series.every(s => !s.income && !s.expense && !s.tin && !s.tout)) {
            wrap.innerHTML = `<p class="an-chart-empty">${this._t('analytics_no_data', 'Aucune donnée trouvée sur cette période.')}</p>`;
            return;
        }
        const W = Math.max(280, Math.floor(wrap.clientWidth));
        this._lastWidth = W;
        // Hauteur de la zone : 220 px, plus sur grand écran quand la carte s'étire à côté de la répartition
        const H = Math.max(220, Math.floor(wrap.clientHeight));
        this._lastHeight = H;
        const max = Math.max(...series.map(s => Math.max(s.income + s.tin, s.expense + s.tout)));
        const ticks = this._niceTicks(max, 4);
        const top = ticks[ticks.length - 1] || 1;

        const tickLabels = ticks.map(v => this._compact(v));
        const padL = Math.ceil(Math.max(...tickLabels.map(l => window.AnalyticsView._measureText(l, 11)))) + 10;
        const padR = 4, padT = 8, padB = 24;
        const plotW = W - padL - padR, plotH = H - padT - padB;
        const n = series.length;
        const slot = plotW / n;
        const barW = Math.max(3, Math.min(24, (slot - 6) / 2));
        const y = plotScale(0, top, padT + plotH, padT);

        // Un libellé de mois sur k, pour qu'ils ne se chevauchent pas
        const labelW = window.AnalyticsView._measureText(window.AnalyticsView.formatShortMonth(series[0].mk), 11) + 8;
        const every = Math.max(1, Math.ceil(labelW / slot));

        const grid = ticks.map((v, i) => `
            <line class="an-grid" x1="${padL}" x2="${W - padR}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"></line>
            <text class="an-axis" x="${padL - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${tickLabels[i]}</text>`).join('');

        const bars = series.map((s, i) => {
            const cx = padL + slot * i + slot / 2;
            // Colonne empilée : recettes ou dépenses en bas, transferts au-dessus (2 px d'écart), seul le haut est arrondi
            const bar = (v:number, t:number, x:number, cls:string, tcls:string) => {
                let out = '';
                if (v > 0) out += t > 0
                    ? `<path class="${cls}" d="M ${x.toFixed(1)} ${y(0).toFixed(1)} V ${y(v).toFixed(1)} H ${(x + barW).toFixed(1)} V ${y(0).toFixed(1)} Z"></path>`
                    : `<path class="${cls}" d="${this._colPath(x, y(v), barW, y(0) - y(v))}"></path>`;
                if (t > 0) {
                    const base = v > 0 ? y(v) - 2 : y(0);
                    const h = Math.max(1, base - y(v + t));
                    out += `<path class="${tcls}" d="${this._colPath(x, base - h, barW, h)}"></path>`;
                }
                return out;
            };
            const lbl = (i % every === 0) ? `<text class="an-axis" x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle">${window.AnalyticsView.formatShortMonth(s.mk)}</text>` : '';
            return `<g class="an-month" data-m="${i}">
                <rect class="an-hit" x="${(padL + slot * i).toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${plotH}"></rect>
                ${bar(s.income, s.tin, cx - barW - 1, 'an-bar-income', 'an-bar-tin')}
                ${bar(s.expense, s.tout, cx + 1, 'an-bar-expense', 'an-bar-tout')}
                ${lbl}
            </g>`;
        }).join('');

        wrap.innerHTML = `
            <svg class="an-bars" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="anBarsTitle">
                <g class="privacy-blur">${grid}</g>
                <line class="an-baseline" x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}"></line>
                ${bars}
            </svg>
            <div class="an-tip" hidden></div>`;
        this._bindBars(wrap, series);
    },

    _bindBars(wrap:HTMLElement, series: Month[]) {
        const svg = wrap.querySelector('svg');
        const tip = wrap.querySelector<HTMLElement>('.an-tip');
        if (!svg || !tip) return;
        const show = (g:SVGGElement) => {
            const s = series[Number(g.dataset.m)];
            const net = s.income + s.tin - s.expense - s.tout;
            const flowRow = (v:number, varName:string, key:string, fb:string) => this._withFlow
                ? `<div class="an-tip-row"><i class="an-swatch" style="background:var(${varName})"></i>${this._t(key, fb)}<b class="privacy-blur">${formatCurrency(v)}</b></div>` : '';
            svg.classList.add('has-focus');
            svg.querySelectorAll<SVGGElement>('.an-month').forEach(m => m.classList.toggle('is-focus', m === g));
            tip.innerHTML = `
                <div class="an-tip-title">${this._monthLong(s.mk)}</div>
                <div class="an-tip-row"><i class="an-swatch" style="background:var(--an-income)"></i>${window.app.getTypeLabel('income')}<b class="privacy-blur">${formatCurrency(s.income)}</b></div>
                ${flowRow(s.tin, '--an-transfer-in', 'analytics_chart_transfer_in', 'Transferts reçus')}
                <div class="an-tip-row"><i class="an-swatch" style="background:var(--an-expense)"></i>${this._t('export_kpi_expenses', 'Dépenses')}<b class="privacy-blur">${formatCurrency(s.expense)}</b></div>
                ${flowRow(s.tout, '--an-transfer-out', 'analytics_chart_transfer_out', 'Transferts envoyés')}
                <div class="an-tip-row an-tip-net">${this._t('analytics_chart_net', 'Solde')}<b class="privacy-blur">${net > 0 ? '+' : ''}${formatCurrency(net)}</b></div>`;
            tip.hidden = false;
            const r = wrap.getBoundingClientRect();
            const hit = g.querySelector('.an-hit')!.getBoundingClientRect();
            // À côté du mois survolé (à gauche dans la moitié droite), pour ne pas cacher ses barres
            const tw = tip.offsetWidth;
            const mid = hit.left - r.left + hit.width / 2;
            let left = mid > r.width / 2 ? hit.left - r.left - tw - 6 : hit.right - r.left + 6;
            left = Math.max(0, Math.min(left, r.width - tw));
            tip.style.left = `${left}px`;
        };
        const hide = () => {
            tip.hidden = true;
            svg.classList.remove('has-focus');
            svg.querySelectorAll('.an-month.is-focus').forEach(m => m.classList.remove('is-focus'));
        };
        svg.querySelectorAll<SVGGElement>('.an-month').forEach(g => {
            g.addEventListener('pointerenter', () => show(g));
            g.addEventListener('pointerdown', () => show(g));
        });
        svg.addEventListener('pointerleave', e => { if (e instanceof PointerEvent && e.pointerType === 'mouse') hide(); });
        this._onOutside('bars', wrap, hide);
    },

    // Un toucher hors du graphique efface la sélection (un seul écouteur par graphique, remplacé à chaque rendu)
    _outside: {} as Record<string,(event:PointerEvent)=>void>,
    _onOutside(key:string, el:HTMLElement, fn:()=>void) {
        if (this._outside[key]) document.removeEventListener('pointerdown', this._outside[key], true);
        this._outside[key] = e => { if (!el.isConnected) { document.removeEventListener('pointerdown', this._outside[key], true); delete this._outside[key]; return; }
            if (e.target instanceof Node && !el.contains(e.target)) fn(); };
        document.addEventListener('pointerdown', this._outside[key], true);
    },

    _colPath(x:number, yTop:number, w:number, h:number) {
        // Haut arrondi (4 px), base carrée posée sur la ligne de zéro
        const r = Math.min(4, w / 2, h);
        const b = yTop + h;
        return `M ${x.toFixed(1)} ${b.toFixed(1)} V ${(yTop + r).toFixed(1)} Q ${x.toFixed(1)} ${yTop.toFixed(1)} ${(x + r).toFixed(1)} ${yTop.toFixed(1)} `
             + `H ${(x + w - r).toFixed(1)} Q ${(x + w).toFixed(1)} ${yTop.toFixed(1)} ${(x + w).toFixed(1)} ${(yTop + r).toFixed(1)} V ${b.toFixed(1)} Z`;
    },

    _niceTicks(max:number, count:number) {
        if (max <= 0) return [0, 1];
        const raw = max / count;
        const mag = Math.pow(10, Math.floor(Math.log10(raw)));
        const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) ?? 10 * mag;
        const out = [];
        for (let v = 0; v <= max + step * 0.001; v += step) out.push(v);
        if (out[out.length - 1] < max) out.push(out[out.length - 1] + step);
        return out;
    },

    _compact(v:number) {
        try {
            const code = (window.appBaseCurrency || 'EUR');
            const prof = window.app && window.app.profiles && window.app.profiles.find(p => p.id === window.app.activeProfileId);
            return new Intl.NumberFormat(this._lang(), {
                style: 'currency', currency: (prof && prof.currency) || code,
                notation: v >= 10000 ? 'compact' : 'standard', maximumFractionDigits: v >= 10000 ? 1 : 0,
            }).format(v);
        } catch (e) {
            return String(Math.round(v));
        }
    },

    _monthLong(mk:string) {
        const [yy, mm] = mk.split('-');
        const s = new Date(parseInt(yy, 10), parseInt(mm, 10) - 1, 1).toLocaleDateString(this._lang(), { month: 'long', year: 'numeric' });
        return s.charAt(0).toUpperCase() + s.slice(1);
    },

    _lang() {
        return (window.i18n && window.i18n.currentLang === 'en') ? 'en-US' : 'fr-FR';
    },

    _watchResize(container:HTMLElement) {
        if (this._resizeObs) this._resizeObs.disconnect();
        if (typeof ResizeObserver === 'undefined') return;
        let raf = 0;
        this._resizeObs = new ResizeObserver(() => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => {
                const wrap = document.getElementById('anBarsWrap');
                if (!wrap || !wrap.isConnected) { this.stop(); return; }
                if (Math.abs(Math.floor(wrap.clientWidth) - this._lastWidth) > 4
                    || Math.abs(Math.max(220, Math.floor(wrap.clientHeight)) - (this._lastHeight || 0)) > 4) this._drawBars();
                const T = analyticsTrends;
                const bal = document.getElementById('anBalanceWrap');
                if (T && bal && T._history && Math.abs(Math.floor(bal.clientWidth) - T._lastWidth) > 4) T.drawBalance();
            });
        });
        this._resizeObs.observe(container);
    },

    stop() {
        if (this._resizeObs) { this._resizeObs.disconnect(); this._resizeObs = null; }
        for (const k of Object.keys(this._outside)) { document.removeEventListener('pointerdown', this._outside[k], true); delete this._outside[k]; }
    },
};
