import {useEffect, useLayoutEffect, useRef, useState, type RefObject} from 'react';
import {showToast} from './toasts';

/*
 * « Dernier chiffre vu » : pour chaque montant suivi, l'appareil retient la dernière valeur réellement affichée
 * à l'écran (page visible, montant dans la fenêtre). Quand le montant a changé depuis, à l'écran ou pendant que
 * l'appli était fermée, il glisse de l'ancienne valeur vers la nouvelle et une pastille montre l'écart.
 * La pastille cumule les changements tant qu'elle est affichée et disparaît quand on quitte l'appli ou la page.
 * L'identifiant d'un montant porte sa période : un nouveau cycle repart sans écart.
 */
const STORE = 'seen_figures', MAX_ENTRIES = 300, MIN_GAP = 1, DURATION = 1100;
type Entry = [value: number, seenAt: number];

function load(): Record<string, Entry> {
    try { return JSON.parse(window.ProfileStorage?.get(STORE) || '{}') || {}; } catch { return {}; }
}
function remember(id: string, value: number) {
    const store = load();
    store[id] = [value, Date.now()];
    const ids = Object.keys(store);
    if (ids.length > MAX_ENTRIES) ids.sort((a, b) => store[a][1] - store[b][1]).slice(0, ids.length - MAX_ENTRIES).forEach(key => delete store[key]);
    try { window.ProfileStorage?.set(STORE, JSON.stringify(store)); } catch { /* stockage plein : pas d'écart la prochaine fois */ }
}
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export interface SeenFigure {
    /** Valeur à afficher (en cours de glissement, ou la valeur réelle) */
    shown: number | null;
    /** Écart montré par la pastille, null quand rien à signaler */
    delta: number | null;
    /** Valeur et moment de référence de la pastille */
    from: number | null; since: number | null;
}

/** Suit un montant affiché par `ref`. `id` null ou `value` null : pas de suivi (valeur pas encore connue). */
export function useSeenFigure(id: string | null, value: number | null, ref: RefObject<HTMLElement | null>): SeenFigure {
    const [shown, setShown] = useState<number | null>(value);
    const [badge, setBadge] = useState<{from: number; since: number; id: string} | null>(null);
    const live = useRef({shown: value, frame: 0, inView: false, id, value});
    live.current.id = id;
    live.current.value = value;
    const play = useRef(() => {
        const state = live.current, {id: key, value: next} = state;
        const show = (number: number | null) => { state.shown = number; setShown(number); };
        if (key === null || next === null) { cancelAnimationFrame(state.frame); state.frame = 0; show(next); return; }
        const previous = load()[key];
        if (document.visibilityState !== 'visible' || !state.inView) {
            // Pas encore vu : on garde l'ancien chiffre pour le faire glisser quand il sera à l'écran
            if (state.frame === 0) show(previous && Math.abs(next - previous[0]) >= MIN_GAP ? previous[0] : next);
            return;
        }
        remember(key, next);
        if (!previous || Math.abs(next - previous[0]) < MIN_GAP) {
            if (state.frame === 0) show(next);
            return;
        }
        setBadge(current => current?.id === key ? current : {from: previous[0], since: previous[1], id: key});
        const start = state.frame !== 0 && state.shown !== null ? state.shown : previous[0];
        cancelAnimationFrame(state.frame);
        state.frame = 0;
        if (reducedMotion()) { show(next); return; }
        const began = performance.now();
        const step = (now: number) => {
            const progress = Math.min(1, (now - began) / DURATION);
            show(progress < 1 ? start + (next - start) * (1 - Math.pow(1 - progress, 3)) : next);
            state.frame = progress < 1 ? requestAnimationFrame(step) : 0;
        };
        state.frame = requestAnimationFrame(step);
    }).current;

    // Avant l'affichage : sans quoi le nouveau chiffre apparaîtrait un instant avant de glisser
    useLayoutEffect(play, [id, value, play]);

    useEffect(() => {
        const state = live.current, element = ref.current;
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') setBadge(null);
            else play();
        };
        document.addEventListener('visibilitychange', onVisibility);
        let observer: IntersectionObserver | null = null;
        if (element && typeof IntersectionObserver === 'function') {
            observer = new IntersectionObserver(entries => {
                const inView = entries.some(entry => entry.isIntersecting);
                if (inView !== state.inView) { state.inView = inView; if (inView) play(); }
            }, {threshold: 0.6});
            observer.observe(element);
        } else { state.inView = true; play(); }
        return () => { document.removeEventListener('visibilitychange', onVisibility); observer?.disconnect(); cancelAnimationFrame(state.frame); state.frame = 0; };
    }, [ref, play]);

    const current = badge && badge.id === id ? badge : null;
    const delta = current && value !== null && Math.abs(value - current.from) >= MIN_GAP ? value - current.from : null;
    return {shown: value === null ? null : shown ?? value, delta, from: delta === null ? null : current!.from, since: delta === null ? null : current!.since};
}

/** Pourcentage d'une jauge pendant le glissement : proportionnel au montant affiché, borné à 0–100. */
export function shownPercent(percent: number, figure: SeenFigure, value: number | null) {
    if (figure.shown === null || value === null || value === 0 || figure.shown === value) return percent;
    return Math.max(0, Math.min(100, percent * figure.shown / value));
}

function t(key: string, fallback: string, params?: Record<string, string>) {
    const text = (params ? window.i18n?.tp?.(key, params) : window.i18n?.t?.(key)) || fallback;
    return params ? Object.entries(params).reduce((out, [name, val]) => out.split('{' + name + '}').join(val), text) : text;
}
export function sinceText(since: number, now = new Date()) {
    const date = new Date(since), lang = window.i18n?.lang === 'en' ? 'en-GB' : 'fr-FR';
    const time = date.toLocaleTimeString(lang, {hour: '2-digit', minute: '2-digit'});
    const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((day(now) - day(date)) / 86400000);
    if (days <= 0) return t('seen_since_today', 'depuis {time}', {time});
    if (days === 1) return t('seen_since_yesterday', 'depuis hier {time}', {time});
    return t('seen_since_date', 'depuis le {date}', {date: date.toLocaleDateString(lang, {day: 'numeric', month: 'short'})});
}

/** Pastille d'écart, à placer dans la ligne du titre. Un appui montre l'ancien et le nouveau chiffre. */
export function SeenBadge({figure, value, money}: {figure: SeenFigure; value: number | null; money(amount: number): string}) {
    if (figure.delta === null || figure.since === null || figure.from === null || value === null) return null;
    const amount = money(Math.abs(figure.delta)), when = sinceText(figure.since);
    const label = t(figure.delta < 0 ? 'seen_badge_down' : 'seen_badge_up', figure.delta < 0 ? 'En baisse de {amount} {when}' : 'En hausse de {amount} {when}', {amount, when});
    const detail = t('seen_badge_detail', '{when} : {from} → {to}', {when: when.charAt(0).toUpperCase() + when.slice(1), from: money(figure.from), to: money(value)});
    return <span className="sx-seen-badge privacy-blur" role="button" tabIndex={0} title={label} aria-label={label}
        onClick={event => { event.stopPropagation(); showToast(detail, 'info', 5000); }}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); showToast(detail, 'info', 5000); } }}>
        <span aria-hidden="true">{figure.delta < 0 ? '↓' : '↑'}</span> {amount}</span>;
}
