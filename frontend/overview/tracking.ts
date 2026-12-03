import {controllerMethods} from '../controllerMethods';
import type {TrackingProps} from './ForecastTracking';
import type {CockpitStats, cockpitFinances} from './cockpitFinances';

export interface Tracking {
    available:boolean; kind:string; status:string; period_start:string; is_first_day:boolean;
    gap:number; created_on:string; recent_history:boolean;
    pace?: {kind:'exercise'; engageable:number; expected_spending:number} |
        {kind:'period'; days_left:number; usual_per_day:number};
    real:{date:string;balance:number}[];
    points:{date:string;balance:number;tolerance:number}[];
}
function trackingOpen() {
    const stored = window.ProfileStorage?.get('ov_tracking_open');
    return stored == null || stored === '' ? window.innerWidth > 768 : stored === 'true';
}
export const tracking = controllerMethods<{_stats:CockpitStats | null} & typeof cockpitFinances>()({
    _trackingRequest: 0,
    async _fetchForecastTracking(simAccParam = '', pending: Promise<Tracking> | null = null) {
        const request = ++this._trackingRequest;
        const screen: {updateTracking?(model:TrackingProps | undefined):void} | undefined = window.app.mountedScreen;
        let data: Tracking | null;
        try {
            data = await (pending || API.get<Tracking>('/api/simulator/forecast-tracking' + simAccParam));
        } catch (err) {
            console.warn('[OverviewView] Erreur chargement suivi de la prévision:', err);
            data = null;
        }
        if (request !== this._trackingRequest || window.app.mountedScreen !== screen) return;
        screen?.updateTracking?.(this._forecastTrackingModel(data));
    },

    _trackingEuro(value: number) {
        return `${Math.round(Math.abs(value || 0)).toLocaleString(window.i18n?.lang === 'en' ? 'en-US' : 'fr-FR')} €`;
    },

    _trackingDate(iso: string, withYear = false) {
        const options: Intl.DateTimeFormatOptions = withYear ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' };
        const isEn = window.i18n?.lang === 'en';
        const text = new Date(`${iso}T12:00:00`).toLocaleDateString(isEn ? 'en-GB' : 'fr-FR', options);
        return isEn ? text : text.replace(/^1 /, '1er ');
    },

    /** Le repère de rythme, à partir de la projection affichée sur le Cockpit. */
    _trackingPace(data: Tracking) {
        const pace = data.pace;
        if (!pace) return null;
        const t = window.i18n.t.bind(window.i18n);
        const money = (value: number) => this._trackingEuro(value);
        if (pace.kind === 'exercise') {
            if (pace.engageable < 0) return { level: 'warning', text: t('cockpit_track_pace_org_over').replace('{amount}', money(pace.engageable)) };
            const text = t('cockpit_track_pace_org').replace('{amount}', money(pace.engageable));
            return { level: pace.engageable < pace.expected_spending ? 'warning' : 'calm', text };
        }
        if (!this._stats || !pace.days_left) return null;
        const known = this._calculateProjection(this._stats).projectedEnd;
        if (known < 0) return { level: 'warning', text: t('cockpit_track_pace_over').replace('{amount}', money(known)) };
        if (pace.usual_per_day * pace.days_left <= known) return { level: 'calm', text: t('cockpit_track_pace_ok') };
        const text = t('cockpit_track_pace_tight')
            .replace('{usual}', Math.round(pace.usual_per_day).toLocaleString(window.i18n?.lang === 'en' ? 'en-US' : 'fr-FR'))
            .replace('{allowed}', Math.round(known / pace.days_left).toLocaleString(window.i18n?.lang === 'en' ? 'en-US' : 'fr-FR'));
        return { level: 'warning', text };
    },

    _forecastTrackingModel(data: Tracking | null): TrackingProps | undefined {
        if (!data?.available) return undefined;

        const t = window.i18n.t.bind(window.i18n);
        const isExercise = data.kind === 'exercise';
        const title = isExercise
            ? t('cockpit_track_title_exercise').replace('{year}', data.period_start.slice(0, 4))
            : t('cockpit_track_title_period');
        const statusText = data.is_first_day
            ? t('cockpit_track_first_day')
            : t(`cockpit_track_${data.status}`).replace('{amount}', this._trackingEuro(data.gap));
        const created = t('cockpit_track_recorded').replace('{date}', this._trackingDate(data.created_on, true));
        const notes = [created];
        if (data.recent_history) notes.push(t('cockpit_track_recent'));
        const pace = this._trackingPace(data);
        const hint = t('cockpit_track_title_hint');

        return {
            title, hint, status: data.is_first_day ? 'first-day' : data.status, statusText,
            open: trackingOpen(), exercise: isExercise, note: notes.join(' · '), pace: pace ?? undefined,
            chart: {data, date: iso => this._trackingDate(iso), locale: window.i18n.lang === 'en' ? 'en-US' : 'fr-FR'},
        };
    },
});
