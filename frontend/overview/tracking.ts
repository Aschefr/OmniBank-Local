import {controllerMethods} from '../controllerMethods';
import type {Chart as ChartInstance} from 'chart.js';
import type {CockpitStats, cockpitFinances} from './cockpitFinances';
declare const Chart: typeof ChartInstance;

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
    _trackingChart: null as {destroy():void} | null,
    _forecastTracking: null as Tracking | null,
    _trackingHintOpen:false,
    async _fetchForecastTracking(simAccParam = '', pending: Promise<Tracking> | null = null) {
        try {
            this._forecastTracking = await (pending || API.get<Tracking>('/api/simulator/forecast-tracking' + simAccParam));
        } catch (err) {
            console.warn('[OverviewView] Erreur chargement suivi de la prévision:', err);
            this._forecastTracking = null;
        }
        this._renderForecastTracking();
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

    _renderForecastTracking() {
        const container = document.getElementById('ovCockpitTracking');
        if (!container) return;
        if (this._trackingChart) {
            this._trackingChart.destroy();
            this._trackingChart = null;
        }
        const data = this._forecastTracking;
        if (!data || !data.available) {
            window.app.mountedScreen?.updateTracking?.(undefined);
            return;
        }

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

        const open = trackingOpen();

        window.app.mountedScreen?.updateTracking?.({
            title, hint, status: data.is_first_day ? 'first-day' : data.status, statusText,
            open, hintOpen: !!this._trackingHintOpen, exercise: isExercise, note: notes.join(' · '), pace: pace ?? undefined,
        });
        if (open) this._drawForecastTracking(data);
    },

    toggleForecastTrackingHint() {
        this._trackingHintOpen = !this._trackingHintOpen;
        this._renderForecastTracking();
    },

    toggleForecastTracking() {
        const open = trackingOpen();
        window.ProfileStorage?.set('ov_tracking_open', String(!open));
        this._renderForecastTracking();
    },

    _drawForecastTracking(data: Tracking) {
        const canvas = document.querySelector<HTMLCanvasElement>('#ovTrackingCanvas');
        if (!canvas || typeof Chart === 'undefined') return;
        const realByDate = Object.fromEntries(data.real.map(p => [p.date, p.balance]));
        const forecastByDate = Object.fromEntries(data.points.map(p => [p.date, p]));
        const dates = [...new Set([...data.points.map(p => p.date), ...data.real.map(p => p.date)])].sort();
        const styles = getComputedStyle(document.body);
        const accent = styles.getPropertyValue('--accent').trim() || '#6366f1';
        const muted = styles.getPropertyValue('--text-muted').trim() || '#94a3b8';
        const grid = styles.getPropertyValue('--border-color').trim() || 'rgba(148,163,184,0.2)';
        const band = 'rgba(148,163,184,0.14)';
        const forecast = (day: string) => forecastByDate[day]?.balance ?? null;
        const limit = (day: string, sign: number) => forecastByDate[day] ? forecastByDate[day].balance + sign * forecastByDate[day].tolerance : null;
        const isExercise = data.kind === 'exercise';
        const euro = (value: number | string | null) => `${Math.round(Number(value)).toLocaleString(window.i18n?.lang === 'en' ? 'en-US' : 'fr-FR')} €`;

        this._trackingChart = new Chart(canvas, {
            type: 'line',
            data: {
                labels: dates,
                datasets: [
                    { label: 'high', order: 3, data: dates.map(d => limit(d, 1)), borderWidth: 0, pointRadius: 0, backgroundColor: band, fill: '+1', spanGaps: true },
                    { label: 'low', order: 3, data: dates.map(d => limit(d, -1)), borderWidth: 0, pointRadius: 0, fill: false, spanGaps: true },
                    { label: window.i18n.t('cockpit_track_legend_forecast'), order: 2, data: dates.map(forecast), borderColor: muted, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0, tension: 0, fill: false, spanGaps: true },
                    { label: window.i18n.t('cockpit_track_legend_real'), order: 1, data: dates.map(d => realByDate[d] ?? null), borderColor: accent, backgroundColor: accent, borderWidth: 2.5, pointRadius: dates.length <= 14 || data.real.length <= 1 ? 3 : 0, tension: 0, fill: false, spanGaps: true },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        filter: item => item.datasetIndex >= 2 && item.parsed.y !== null,
                        callbacks: {
                            title: items => this._trackingDate(items[0].label),
                            label: item => `${item.dataset.label} : ${euro(item.parsed.y)}`,
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: muted, maxTicksLimit: isExercise ? 12 : 6, maxRotation: 0, font: { size: 12 }, callback: (value, index) => this._trackingDate(dates[index]) },
                    },
                    y: {
                        grid: { color: grid },
                        border: { display: false },
                        ticks: { color: muted, maxTicksLimit: 4, font: { size: 12 }, callback: value => euro(value) },
                    },
                },
            },
        });
    },

});
