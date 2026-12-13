import {startReportChat} from '../chat/reportDraft';
import {interpolate} from '../locale/I18nManager';
import type { PointLine, PointLink } from './PointSummary';
export interface PointData {
    available: boolean; health?: string; summary: string; markdown: string; freshness?: string;
    ai?: {text?: string; state?: string; at?: string; enabled?: boolean; writing?: boolean};
    details?: PointLine[]; period?: {start?: string; end?: string; days_elapsed?: number; days_total?: number};
}
export const pointService = {
    _t(key: string, fallback: string, vars?: Record<string,string | number | undefined>) {
        const translated = window.i18n?.t(key);
        return interpolate(translated && translated !== key ? translated : fallback, vars);
    },


    _lang() {
        return (window.i18n && window.i18n.lang) === 'en' ? 'en' : 'fr';
    },

    _open() {
        try { return window.ProfileStorage ? String(window.ProfileStorage.get('home_point_open')) === 'true' : false; } catch (e) { return false; }
    },

    _day(iso?: string) {
        if (!iso) return '';
        const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
        return d.toLocaleDateString(this._lang() === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' });
    },

    _since(iso: string) {
        const at = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
        const min = Math.max(0, Math.round((Date.now() - at.getTime()) / 60000));
        if (min < 1) return this._t('point_ai_now', "à l'instant");
        if (min < 60) return this._t('point_ai_minutes', 'il y a {n} min', { n: min });
        const h = Math.round(min / 60);
        if (h < 24) return this._t('point_ai_hours', 'il y a {n} h', { n: h });
        return this._t('point_ai_days', 'il y a {n} j', { n: Math.round(h / 24) });
    },

    _text(d: PointData) {
        const ai = d.ai || {};
        if (ai.text && (ai.state === 'ok' || ai.state === 'stale')) return { text: ai.text, byAi: true };
        return { text: d.summary, byAi: false };
    },

    _meta(d: PointData, byAi: boolean) {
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

    // Chaque ligne ouvre la page qui la montre ; Récurrences et Historique gardent un bouton Retour vers le Cockpit
    follow(link?: PointLink) {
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
    async deepen(d: PointData) {
        try {
            const title = this._t('point_chat_title', 'Le point du {date}', { date: this._day(new Date().toISOString()) });
            await startReportChat(title,`## ${this._t('point_title', 'Le point')}\n\n${d.markdown}`,
                this._t('point_deepen_prompt','Pouvez-vous détailler ce point : ce qui change cette période, et ce qui mérite d’être surveillé ?'),
                () => window.app.loadView('chat'));
        } catch (e) {
            console.error('[OverviewPoint] Conversation non créée :', e);
            if (typeof showToast === 'function') showToast(this._t('point_deepen_error', 'La conversation n’a pas pu être ouverte.'), 'error', 3000);
        }
    },

    fetch(): Promise<PointData> {
        return API.get<PointData>(`/api/point?lang=${this._lang()}`);
    },
};
