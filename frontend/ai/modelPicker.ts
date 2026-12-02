import {interpolate} from '../locale/I18nManager';
import {renderModelCatalog} from './ModelCatalog';
export interface Preset {
    name: string; tier: string; temperature: number; num_ctx: number; typical_seconds: number; vram_gb: number;
    size_gb: number; installed?: boolean; downloading?: boolean; percent: number; error?: string;
}
interface Catalog {downloadable: boolean; models: Preset[]}
interface PickerOptions {
    current?: string; url?: string; showStudy?: boolean;
    settings?(): {temperature: number; num_ctx: number};
    onPick?(model: Preset): void; onDownloaded?(name: string): void;
}
export interface PickerState {opts: PickerOptions; catalog: Catalog; timer?: number; studyOpen?: boolean}
function errorMessage(error: unknown) {
    if (error && typeof error === 'object' && 'detail' in error && typeof error.detail === 'string') return error.detail;
    return error instanceof Error ? error.message : 'Error';
}
export const modelPicker = {
    _state: {} as Record<string, PickerState>,   // containerId -> { opts, catalog, timer }

    _t(key: string, fallback: string, params?: Record<string,string | number>) {
        const translated = window.i18n?.t(key);
        return interpolate(translated && translated !== key ? translated : fallback, params);
    },

    _num(v: number, digits?: number) {
        const fixed = digits == null ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits };
        return Number(v).toLocaleString(window.i18n && window.i18n.currentLang === 'en' ? 'en-US' : 'fr-FR', fixed);
    },

    _ensureStyles() {
        if (document.getElementById('aiModelPickerStyles')) return;
        const st = document.createElement('style');
        st.id = 'aiModelPickerStyles';
        st.textContent = `
            .amp-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:10px; margin:10px 0 4px; text-align:left; }
            .amp-card { display:flex; flex-direction:column; gap:6px; padding:12px; border:1px solid var(--border-color);
                border-radius:12px; background:var(--bg-base); min-width:0; }
            .amp-card.is-current { border-color:var(--accent); box-shadow:0 0 0 1px var(--accent) inset; }
            .amp-tier { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; color:var(--text-muted); }
            .amp-card.tier-recommended .amp-tier { color:var(--accent); }
            .amp-name { font-size:13.5px; font-weight:700; color:var(--text-main); word-break:break-word; }
            .amp-facts { font-size:12px; color:var(--text-muted); line-height:1.45; margin:0; padding:0; list-style:none; }
            .amp-actions { margin-top:auto; padding-top:4px; display:flex; flex-direction:column; gap:6px; }
            .amp-btn { min-height:34px; border-radius:8px; border:1px solid var(--border-color); background:var(--bg-card);
                color:var(--text-main); font-size:12.5px; font-weight:600; cursor:pointer; padding:6px 10px; }
            .amp-btn.primary { background:var(--accent); border-color:var(--accent); color:#fff; }
            .amp-btn:disabled { opacity:.6; cursor:default; }
            .amp-btn:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
            .amp-bar { height:6px; border-radius:999px; background:var(--border-color); overflow:hidden; }
            .amp-bar > span { display:block; height:100%; background:var(--accent); transition:width .4s ease; }
            .amp-note { font-size:11.5px; color:var(--text-muted); line-height:1.4; }
            .amp-note code { font-size:11.5px; }
            .amp-error { font-size:11.5px; color:var(--danger, #ff5630); line-height:1.4; }
            .amp-current { font-size:12px; font-weight:700; color:var(--accent); }
            .amp-study { margin-top:12px; }
            .amp-study-body { display:flex; flex-direction:column; gap:8px; padding-bottom:4px; }
            .amp-study-scroll { overflow-x:auto; -webkit-overflow-scrolling:touch; }
            .amp-study table { width:max-content; min-width:100%; border-collapse:separate; border-spacing:0; font-size:12px; font-variant-numeric:tabular-nums; }
            /* Modèle et Note restent à gauche quand le tableau défile (téléphone) */
            .amp-study .amp-col-model, .amp-study .amp-col-score { position:sticky; z-index:1; background:var(--amp-sticky-bg, var(--bg-card)); }
            .amp-study .amp-col-model { left:0; width:176px; min-width:176px; max-width:176px; white-space:normal; overflow-wrap:anywhere; }
            .amp-study .amp-col-score { left:176px; box-shadow:inset -1px 0 0 var(--border-color); }
            .amp-study td.amp-col-score { font-weight:700; color:var(--text-main); }
            .amp-study th, .amp-study td { padding:5px 8px; border-bottom:1px solid var(--border-color); text-align:right; white-space:nowrap; }
            .amp-study th:first-child, .amp-study td:first-child { text-align:left; }
            .amp-study th { font-size:11px; font-weight:600; color:var(--text-muted); vertical-align:bottom; }
            .amp-study th small, .amp-study td small { display:block; font-size:10.5px; font-weight:500; color:var(--text-muted); }
            .amp-study td code { font-size:12px; color:var(--text-main); }
            .amp-study tr.is-tier td small { color:var(--accent); font-weight:600; }
            .amp-study tr.is-rejected td, .amp-study tr.is-rejected td code, .amp-study tr.is-rejected td.amp-col-score { color:var(--text-muted); font-weight:500; }
            .amp-study tr.is-rejected td.is-bad { color:var(--danger, #ff5630); font-weight:700; }
            .amp-study tr.is-rejected td small { color:var(--danger, #ff5630); }
            .amp-study table.amp-cards { width:auto; min-width:0; }
            .amp-study table.amp-cards td, .amp-study table.amp-cards th { text-align:left; }
            .amp-study ul { margin:0; padding-left:18px; }
            .amp-study li { font-size:11.5px; color:var(--text-muted); line-height:1.45; }
            .amp-study li + li { margin-top:3px; }
            .amp-study-sub { font-size:12px; font-weight:600; color:var(--text-main); margin-top:4px; }
        `;
        document.head.appendChild(st);
    },

    /**
     * opts.current : modèle actuellement choisi ; opts.onPick(model) : appelé après l'enregistrement d'un choix.
     */
    // opts.url : adresse en cours de test (assistant de démarrage), pas encore enregistrée
    _catalogPath(opts: PickerOptions) {
        return opts && opts.url ? `/api/config/ollama/catalog?url=${encodeURIComponent(opts.url)}` : '/api/config/ollama/catalog';
    },

    async render(containerId: string, opts: PickerOptions = {}) {
        this._ensureStyles();
        const el = document.getElementById(containerId);
        if (!el) return;
        const previous = this._state[containerId];
        clearTimeout(previous?.timer);
        const st: PickerState = {opts, catalog: {models: [], downloadable:false}, studyOpen: previous?.studyOpen};
        this._state[containerId] = st;
        const isCurrent = () => this._state[containerId] === st && document.getElementById(containerId) === el;
        try {
            st.catalog = await API.get<Catalog>(this._catalogPath(opts));
        } catch {
            if (isCurrent()) renderModelCatalog(el, null);
            return;
        }
        if (!isCurrent()) return;
        this._paint(containerId);
        this._schedulePoll(containerId);
    },

    _paint(containerId: string) {
        const el = document.getElementById(containerId);
        const st = this._state[containerId];
        if (!el || !st || !st.catalog) return;
        renderModelCatalog(el, {
            state: st, t: this._t, num: this._num,
            pick: name => this.pick(containerId, name),
            pull: name => this.pull(containerId, name),
        });
    },

    _schedulePoll(containerId: string) {
        const st = this._state[containerId];
        clearTimeout(st.timer);
        if (!st.catalog || !st.catalog.models.some(m => m.downloading)) return;
        const el = document.getElementById(containerId);
        st.timer = window.setTimeout(async () => {
            if (!el?.isConnected) return;
            const wasDownloading = new Set(st.catalog.models.filter(m => m.downloading).map(m => m.name));
            try { st.catalog = await API.get<Catalog>(this._catalogPath(st.opts)); } catch (e) { /* on réessaie */ }
            if (this._state[containerId] !== st || !el.isConnected) return;
            this._paint(containerId);
            const finished = st.catalog.models.find(m => wasDownloading.has(m.name) && m.installed && !m.downloading);
            if (finished && st.opts.onDownloaded) st.opts.onDownloaded(finished.name);
            this._schedulePoll(containerId);
        }, 2000);
    },

    // Le meilleur choix déjà installé : Recommandé, sinon Top qualité, sinon Minimum
    bestInstalled(containerId: string) {
        const models = this._state[containerId]?.catalog?.models || [];
        for (const tier of ['recommended', 'top', 'minimum']) {
            const m = models.find(x => x.tier === tier && x.installed);
            if (m) return m.name;
        }
        return null;
    },

    presetFor(containerId: string, model: string) {
        return (this._state[containerId]?.catalog?.models || []).find(m => m.name === model) || null;
    },

    markCurrent(containerId: string, model: string) {
        const st = this._state[containerId];
        if (!st) return;
        st.opts.current = model;
        this._paint(containerId);
    },

    async pull(containerId: string, model: string) {
        try {
            const url = this._state[containerId]?.opts?.url;
            await API.post('/api/config/ollama/pull', url ? { model, url } : { model });
        } catch (e) {
            showToast(errorMessage(e), 'error');
            return;
        }
        await this.render(containerId, this._state[containerId].opts);
    },

    async pick(containerId: string, model: string) {
        const st = this._state[containerId];
        const m = st.catalog.models.find(x => x.name === model);
        if (!m) return;
        try {
            await API.post('/api/config/', {
                ollama_model: m.name,
                ollama_temperature: String(m.temperature),
                ollama_context: String(m.num_ctx)
            });
        } catch (e) {
            showToast(errorMessage(e), 'error');
            return;
        }
        if (window.app && window.app.config) {
            Object.assign(window.app.config, { ollama_model: m.name, ollama_temperature: String(m.temperature), ollama_context: String(m.num_ctx) });
        }
        st.opts.current = m.name;
        if (st.opts.onPick) st.opts.onPick(m);  // avant de redessiner : les vignettes lisent les réglages affichés
        this._paint(containerId);
        showToast(this._t('ai_models_picked', 'Modèle {name} en service, avec ses réglages.', { name: m.name }), 'success');
    }
};
