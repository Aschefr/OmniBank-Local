// analytics_charts.js — Synthèse en graphiques : répartition des dépenses (barres classées ou anneau) et recettes/dépenses
// par mois (avec les transferts reçus et envoyés quand un compte est filtré), puis l'évolution du solde et les moyennes
// (analytics_trends.js, ex-page Tendances).
// Mêmes données que les tableaux (/api/stats/categories_by_month), mêmes filtres.
type Amounts = Record<string,number>;
interface ChartData {
    by_type?: Record<string,{grand_total?:number; totals_per_cat?:Amounts; totals_per_month?:Amounts}>;
    months?:string[]; transfer_flow?:{in?:Amounts; out?:Amounts};
}
interface Category {name:string; amount:number}
interface Breakdown {items:Category[]; total:number}
type Slice = Category & {color:string} & ({isOther:true; members:Category[]} | {isOther?:false});
interface Slices {items:Slice[]; total:number}
export const analyticsCharts = {
    TOP_ROWS: 12,            // barres : catégories visibles avant « Afficher les n catégories »
    MAX_SLICES: 12,          // anneau : au-delà, les plus petites catégories sont regroupées dans « Autres »
    _showAll: false,

    _t(key:string, fallback:string) {
        const v = window.i18n && window.i18n.t(key);
        return v && v !== key ? v : fallback;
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

    stop() {
        for (const k of Object.keys(this._outside)) { document.removeEventListener('pointerdown', this._outside[k], true); delete this._outside[k]; }
    },
};
