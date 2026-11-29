/**
 * Le point du Cockpit (mode personnel) : deux ou trois phrases sur la période, dépliables en détail.
 * Le serveur calcule les faits et les phrases (sans IA) ; si l'IA est réglée, il réécrit en tâche de fond un court
 * paragraphe qui remplace les phrases, et ce module le récupère quand il est prêt.
 */
window.OverviewPoint = {
    _data: null,
    _pollTimer: null,
    _polls: 0,
    MAX_POLLS: 8,
    POLL_MS: 15000,

    _t(key, fallback, vars) {
        let s = (window.i18n && window.i18n.t(key)) || '';
        if (!s || s === key) s = fallback;
        Object.entries(vars || {}).forEach(([k, v]) => { s = s.split(`{${k}}`).join(v); });
        return s;
    },

    _esc(s) {
        return window.escapeHtml ? window.escapeHtml(String(s ?? '')) : String(s ?? '');
    },

    _lang() {
        return (window.i18n && window.i18n.lang) === 'en' ? 'en' : 'fr';
    },

    _open() {
        try { return window.ProfileStorage ? String(window.ProfileStorage.get('home_point_open')) === 'true' : false; } catch (e) { return false; }
    },

    _day(iso) {
        if (!iso) return '';
        const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
        return d.toLocaleDateString(this._lang() === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' });
    },

    _since(iso) {
        const at = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
        const min = Math.max(0, Math.round((Date.now() - at.getTime()) / 60000));
        if (min < 1) return this._t('point_ai_now', "à l'instant");
        if (min < 60) return this._t('point_ai_minutes', 'il y a {n} min', { n: min });
        const h = Math.round(min / 60);
        if (h < 24) return this._t('point_ai_hours', 'il y a {n} h', { n: h });
        return this._t('point_ai_days', 'il y a {n} j', { n: Math.round(h / 24) });
    },

    async load() {
        const box = document.getElementById('ovPoint');
        if (!box) return;
        clearTimeout(this._pollTimer);
        this._polls = 0;
        this._placeholder(box);
        try {
            const data = await API.get(`/api/point?lang=${this._lang()}`);
            this._data = data;
            this.render();
            this._schedulePoll();
        } catch (e) {
            console.warn('[OverviewPoint] Point indisponible :', e);
            box.hidden = true;
        }
    },

    // Pendant le calcul, la place du point est déjà prise : les tuiles en dessous ne sautent plus à son arrivée.
    // Rien en mode organisation, où le point ne s'affiche pas.
    _placeholder(box) {
        const cfg = (window.app && window.app.config) || {};
        if (cfg.enable_org_mode === 'true' || cfg.enable_org_mode === true || !box.hidden) return;
        box.hidden = false;
        box.className = 'ov-point is-loading';
        box.setAttribute('aria-busy', 'true');
        box.innerHTML = `
            <div class="ov-point-head">
                <h3 class="ov-point-title"><span class="ov-point-dot" aria-hidden="true"></span>${this._esc(this._t('point_title', 'Le point'))}</h3>
            </div>
            <div class="ov-point-skeleton" aria-hidden="true"><span></span><span></span><span></span><span class="is-meta"></span></div>
            <div class="ov-point-actions"><span class="ov-point-skeleton-btn" aria-hidden="true"></span></div>`;
    },

    // Le paragraphe de l'IA s'écrit en tâche de fond : on repasse le chercher, quelques fois au plus
    _schedulePoll() {
        const ai = this._data && this._data.ai;
        if (!ai || !ai.writing || this._polls >= this.MAX_POLLS) return;
        this._pollTimer = setTimeout(async () => {
            this._polls += 1;
            if (!document.getElementById('ovPoint')) return;
            try {
                const data = await API.get(`/api/point?lang=${this._lang()}`);
                this._data = data;
                this.render();
            } catch (e) { /* on garde ce qui est affiché */ }
            this._schedulePoll();
        }, this.POLL_MS);
    },

    _text(d) {
        const ai = d.ai || {};
        if (ai.text && (ai.state === 'ok' || ai.state === 'stale')) return { text: ai.text, byAi: true };
        return { text: d.summary, byAi: false };
    },

    _meta(d, byAi) {
        const ai = d.ai || {};
        const parts = [];
        if (byAi && ai.at) {
            let s = this._t('point_ai_written', "Rédigé par l'IA {when}", { when: this._since(ai.at) });
            if (ai.state === 'stale') s += ` · ${this._t('point_ai_rewriting', 'la situation a changé, réécriture à venir')}`;
            parts.push(s);
        } else if (ai.enabled && ai.writing) {
            parts.push(this._t('point_ai_writing', "L'IA rédige le point…"));
        }
        if (d.freshness) parts.push(d.freshness);
        return parts.join(' · ');
    },

    _row(line, i) {
        const tone = line.tone ? ` is-${line.tone}` : '';
        const link = line.link ? ` is-link" role="button" tabindex="0" data-point-link="${i}` : '';
        return `<li class="ov-point-row${tone}${link}">
            <span class="ov-point-row-main">
                <span class="ov-point-row-text">${this._esc(line.text)}</span>
                ${line.sub ? `<span class="ov-point-row-sub">${this._esc(line.sub)}</span>` : ''}
            </span>
            ${line.value ? `<span class="ov-point-row-value privacy-blur">${this._esc(line.value)}</span>` : ''}
        </li>`;
    },

    render() {
        const box = document.getElementById('ovPoint');
        const d = this._data;
        if (!box) return;
        box.removeAttribute('aria-busy');
        if (!d || !d.available) { box.hidden = true; return; }
        const { text, byAi } = this._text(d);
        const open = this._open();
        const p = d.period || {};
        const period = this._t('point_period', 'Du {start} au {end} · jour {day} sur {total}', {
            start: this._day(p.start), end: this._day(p.end), day: p.days_elapsed, total: p.days_total });
        const details = d.details || [];
        const meta = this._meta(d, byAi);
        const canDeepen = !!(d.ai && d.ai.enabled);
        box.hidden = false;
        box.className = `ov-point is-${d.health || 'ok'}`;
        box.innerHTML = `
            <div class="ov-point-head">
                <h3 class="ov-point-title"><span class="ov-point-dot" aria-hidden="true"></span>${this._esc(this._t('point_title', 'Le point'))}</h3>
                <span class="ov-point-period">${this._esc(period)}</span>
            </div>
            <p class="ov-point-text privacy-blur">${this._esc(text)}</p>
            ${meta ? `<p class="ov-point-meta">${this._esc(meta)}</p>` : ''}
            <div class="ov-point-actions">
                ${details.length ? `<button type="button" class="ov-point-btn" aria-expanded="${open}" aria-controls="ovPointDetails" onclick="window.OverviewPoint.toggle()">${this._esc(open
                    ? this._t('point_less', 'Masquer le détail')
                    : this._t('point_more', 'Voir le détail ({n})', { n: details.length }))}</button>` : ''}
                ${canDeepen ? `<button type="button" class="ov-point-btn" onclick="window.OverviewPoint.deepen()">${this._esc(this._t('point_deepen', "Approfondir avec l'IA"))}</button>` : ''}
            </div>
            <ul class="ov-point-details" id="ovPointDetails"${open ? '' : ' hidden'}>${details.map((l, i) => this._row(l, i)).join('')}</ul>`;
        box.querySelectorAll('[data-point-link]').forEach(el => {
            const go = () => this.follow(details[Number(el.dataset.pointLink)].link);
            el.addEventListener('click', go);
            el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
        });
    },

    toggle() {
        const open = !this._open();
        try { if (window.ProfileStorage) window.ProfileStorage.set('home_point_open', open); } catch (e) { /* préférence seulement */ }
        this.render();
    },

    // Chaque ligne ouvre la page qui la montre ; Récurrences et Historique gardent un bouton Retour vers le Cockpit
    follow(link) {
        if (!link || !window.app) return;
        if (link.view === 'recurrences' && link.focus && window.RecurrenceView) {
            window.RecurrenceView._pendingFocus = {
                year: link.focus.year, templateIds: link.focus.template_ids || [], txIds: link.focus.tx_ids || [],
                backToView: 'overview' };
        } else if (link.view === 'all_operations' && window.AllOperationsView) {
            window.AllOperationsView.pendingFilter = { backToView: 'overview' };
        }
        window.app.loadView(link.view);
    },

    // Une conversation qui commence par le point, la question pré-remplie : on l'envoie ou on la reformule
    async deepen() {
        const d = this._data;
        if (!d) return;
        try {
            const title = this._t('point_chat_title', 'Le point du {date}', { date: this._day(new Date().toISOString()) });
            const session = await API.post('/api/chat/sessions', { title, role: 'advisor' });
            await API.post(`/api/chat/sessions/${session.id}/system-message`, {
                content: `## ${this._t('point_title', 'Le point')}\n\n${d.markdown}`, role: 'assistant' });
            if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem('chatActiveSessionId', session.id);
            else sessionStorage.setItem('chatActiveSessionId', session.id);
            if (window.ChatView) window.ChatView.activeSessionId = session.id;
            window.app.loadView('chat');
            setTimeout(() => {
                const input = document.getElementById('chatInput');
                if (input) {
                    input.value = this._t('point_deepen_prompt',
                        'Peux-tu détailler ce point : ce qui change cette période, et ce qui mérite d’être surveillé ?');
                    input.focus();
                }
            }, 300);
        } catch (e) {
            console.error('[OverviewPoint] Conversation non créée :', e);
            if (window.showToast) showToast(this._t('point_deepen_error', 'La conversation n’a pas pu être ouverte.'), 'error', 3000);
        }
    },

    destroy() {
        clearTimeout(this._pollTimer);
    },
};
