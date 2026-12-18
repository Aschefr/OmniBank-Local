import {useEffect, useId, useLayoutEffect, useRef, useState, type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {api} from './api';

/*
 * « Dernier chiffre vu » : pour chaque montant suivi, l'appareil retient la dernière valeur réellement affichée
 * à l'écran (page visible, montant dans la fenêtre, rien par-dessus). Quand le montant a changé depuis, à l'écran
 * ou pendant que l'appli était fermée, il glisse de l'ancienne valeur vers la nouvelle, un court instant après
 * être apparu, surligné de la couleur d'accent. Une pastille montre ensuite l'écart pendant 24 h, ou jusqu'au
 * changement suivant ; un appui dessus dit quand le montant a bougé : l'heure du changement des données (relevé,
 * saisie, rapprochement), donnée par le serveur, et non celle où l'écart a été vu.
 * L'identifiant d'un montant porte sa période : un nouveau cycle repart sans écart.
 */
const STORE = 'seen_figures', MAX_ENTRIES = 300, MIN_GAP = 1, DURATION = 1100, DELAY = 450, GLOW = 1600;
/** Durée de vie de la pastille, et fenêtre où des changements rapprochés (une synchro en plusieurs temps) s'additionnent */
const BADGE_LIFE = 24 * 3600000, MERGE = 10000;
/** Dernière valeur vue et son moment ; puis le dernier changement montré : de, vers, quand il a eu lieu, quand il a été montré */
type Entry = [value: number, seenAt: number, from?: number, to?: number, changedAt?: number, shownAt?: number];
interface Change { id: string; from: number; to: number; at: number; shown: number }

function load(): Record<string, Entry> {
    try { return JSON.parse(window.ProfileStorage?.get(STORE) || '{}') || {}; } catch { return {}; }
}
function remember(id: string, value: number, change?: [from: number, to: number, at: number, shown: number]) {
    const store = load(), old = store[id];
    store[id] = change ? [value, Date.now(), ...change] : old && old.length > 2 ? [value, Date.now(), ...old.slice(2)] as Entry : [value, Date.now()];
    const ids = Object.keys(store);
    if (ids.length > MAX_ENTRIES) ids.sort((a, b) => store[a][1] - store[b][1]).slice(0, ids.length - MAX_ENTRIES).forEach(key => delete store[key]);
    try { window.ProfileStorage?.set(STORE, JSON.stringify(store)); } catch { /* stockage plein : pas d'écart la prochaine fois */ }
}
function changeOf(id: string | null): Change | null {
    const entry = id === null ? undefined : load()[id];
    if (!entry || entry[2] === undefined || entry[3] === undefined || entry[4] === undefined) return null;
    return {id: id!, from: entry[2], to: entry[3], at: entry[4], shown: entry[5] ?? entry[4]};
}
/** Corrige l'heure d'un changement déjà enregistré, s'il est toujours le dernier montré */
function redate(id: string, shown: number, at: number) {
    const store = load(), entry = store[id];
    if (!entry || entry[5] !== shown) return;
    entry[4] = at;
    try { window.ProfileStorage?.set(STORE, JSON.stringify(store)); } catch { /* l'heure provisoire reste */ }
}

let serverChange: Promise<number | null> | null = null;
/** Dernière écriture côté serveur qui peut faire bouger un montant ; une seule question pour les montants qui bougent ensemble */
function lastServerChange(): Promise<number | null> {
    serverChange ??= api.get<{data_changed_at?: string | null}>('/api/autopilot/status', {silent: true})
        .then(status => { const at = status?.data_changed_at ? Date.parse(status.data_changed_at) : NaN; return Number.isFinite(at) ? at : null; })
        .catch(() => null)
        .finally(() => { serverChange = null; });
    return serverChange;
}
/**
 * Quand le montant a vraiment bougé : il valait encore l'ancien chiffre à `seenAt`, le nouveau à `now`.
 * Une écriture du serveur entre les deux le date ; sinon le passage à minuit (échéances du jour, nouveau jour
 * du cycle) ; sinon `fallback`, le moment où il est apparu à l'écran.
 */
export function changeMoment(seenAt: number, now: number, serverAt: number | null, fallback = now) {
    if (serverAt !== null && serverAt > seenAt) return Math.min(serverAt, now);
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    return midnight.getTime() > seenAt ? midnight.getTime() : fallback;
}
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** Quelque chose recouvre le montant (fenêtre, écran de chargement) : on attendra qu'il soit dégagé */
function covered(element: HTMLElement) {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height) return true;
    const x = Math.min(Math.max(box.left + box.width / 2, 0), window.innerWidth - 1);
    const y = Math.min(Math.max(box.top + box.height / 2, 0), window.innerHeight - 1);
    const hit = document.elementFromPoint(x, y);
    return !!hit && !element.contains(hit) && !hit.contains(element);
}
function glow(element: HTMLElement | null) {
    if (!element) return;
    element.classList.remove('sx-seen-moving');
    void element.offsetWidth; // relance le surlignage s'il était déjà en cours
    element.classList.add('sx-seen-moving');
}

export interface SeenFigure {
    /** Valeur à afficher (l'ancienne en attendant, en cours de glissement, ou la valeur réelle) */
    shown: number | null;
    /** Écart montré par la pastille, null quand rien à signaler */
    delta: number | null;
    /** Dernier changement : de, vers, et quand il a eu lieu */
    from: number | null; to: number | null; at: number | null;
}

/** Suit un montant affiché par `ref`. `id` null ou `value` null : pas de suivi (valeur pas encore connue). */
export function useSeenFigure(id: string | null, value: number | null, ref: RefObject<HTMLElement | null>): SeenFigure {
    const [shown, setShown] = useState<number | null>(value);
    const [change, setChange] = useState<Change | null>(() => changeOf(id));
    const live = useRef({shown: value, frame: 0, timer: 0, glowTimer: 0, inView: false, id, value, ref});
    live.current.id = id;
    live.current.value = value;
    live.current.ref = ref;
    const steps = useRef<{play(): void; fire(): void} | null>(null);
    if (steps.current === null) {
        const show = (number: number | null) => { live.current.shown = number; setShown(number); };
        const fire = () => {
            const state = live.current, {id: key, value: next} = state, element = state.ref.current;
            state.timer = 0;
            if (key === null || next === null || document.visibilityState !== 'visible' || !state.inView) return;
            if (element && covered(element)) { state.timer = window.setTimeout(fire, 600); return; }
            const previous = load()[key];
            if (!previous || Math.abs(next - previous[0]) < MIN_GAP) return;
            const now = Date.now(), lastShown = previous[5] ?? previous[4];
            const merged = previous[2] !== undefined && previous[4] !== undefined && lastShown !== undefined && now - lastShown < MERGE;
            const from = merged ? previous[2]! : previous[0];
            // Heure provisoire, le temps que le serveur dise quand les données ont changé
            const fallback = merged ? previous[4]! : now, at = changeMoment(previous[1], now, null, fallback);
            remember(key, next, [from, next, at, now]);
            const shown = Math.abs(next - from) >= MIN_GAP ? {id: key, from, to: next, at, shown: now} : null;
            setChange(shown);
            if (shown) void lastServerChange().then(serverAt => {
                const real = changeMoment(previous[1], now, serverAt, at);
                if (real === at) return;
                redate(key, now, real);
                setChange(current => current && current.id === key && current.shown === now ? {...current, at: real} : current);
            });
            glow(element);
            clearTimeout(state.glowTimer);
            state.glowTimer = window.setTimeout(() => element?.classList.remove('sx-seen-moving'), GLOW);
            const start = state.frame !== 0 && state.shown !== null ? state.shown : previous[0];
            cancelAnimationFrame(state.frame);
            state.frame = 0;
            if (reducedMotion()) { show(next); return; }
            const began = performance.now();
            const step = (time: number) => {
                const progress = Math.min(1, (time - began) / DURATION);
                show(progress < 1 ? start + (next - start) * (1 - Math.pow(1 - progress, 3)) : next);
                state.frame = progress < 1 ? requestAnimationFrame(step) : 0;
            };
            state.frame = requestAnimationFrame(step);
        };
        const play = () => {
            const state = live.current, {id: key, value: next} = state;
            clearTimeout(state.timer);
            state.timer = 0;
            if (key === null || next === null) { cancelAnimationFrame(state.frame); state.frame = 0; show(next); return; }
            const previous = load()[key];
            const seen = document.visibilityState === 'visible' && state.inView;
            if (!previous || Math.abs(next - previous[0]) < MIN_GAP) {
                if (state.frame === 0) show(next);
                if (seen) remember(key, next);
                return;
            }
            // Un changement à montrer : l'ancien chiffre reste affiché jusqu'au départ du glissement
            if (state.frame === 0) show(previous[0]);
            if (seen) state.timer = window.setTimeout(fire, DELAY);
        };
        steps.current = {play, fire};
    }
    const {play} = steps.current;

    // Avant l'affichage : sans quoi le nouveau chiffre apparaîtrait un instant avant de glisser
    useLayoutEffect(play, [id, value, play]);
    useLayoutEffect(() => { setChange(changeOf(id)); }, [id]);

    useEffect(() => {
        const state = live.current, element = ref.current;
        const onVisibility = () => { if (document.visibilityState === 'visible') play(); };
        document.addEventListener('visibilitychange', onVisibility);
        let observer: IntersectionObserver | null = null;
        if (element && typeof IntersectionObserver === 'function') {
            observer = new IntersectionObserver(entries => {
                const inView = entries.some(entry => entry.isIntersecting);
                if (inView !== state.inView) { state.inView = inView; if (inView) play(); }
            }, {threshold: 0.6});
            observer.observe(element);
        } else { state.inView = true; play(); }
        return () => {
            document.removeEventListener('visibilitychange', onVisibility); observer?.disconnect();
            cancelAnimationFrame(state.frame); clearTimeout(state.timer); clearTimeout(state.glowTimer);
            state.frame = 0; state.timer = 0; element?.classList.remove('sx-seen-moving');
        };
    }, [ref, play]);

    const current = change && change.id === id && Date.now() - change.shown < BADGE_LIFE && Math.abs(change.to - change.from) >= MIN_GAP ? change : null;
    return {shown: value === null ? null : shown ?? value, delta: current ? current.to - current.from : null,
        from: current?.from ?? null, to: current?.to ?? null, at: current?.at ?? null};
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
/** « aujourd'hui à 14:05 », « hier à 14:05 », « le 12 déc. à 14:05 » */
export function whenText(at: number, now = new Date()) {
    const date = new Date(at), lang = window.i18n?.lang === 'en' ? 'en-GB' : 'fr-FR';
    const time = date.toLocaleTimeString(lang, {hour: '2-digit', minute: '2-digit'});
    const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((day(now) - day(date)) / 86400000);
    if (days <= 0) return t('seen_when_today', 'aujourd\'hui à {time}', {time});
    if (days === 1) return t('seen_when_yesterday', 'hier à {time}', {time});
    return t('seen_when_date', 'le {date} à {time}', {date: date.toLocaleDateString(lang, {day: 'numeric', month: 'short'}), time});
}

/** Pastille d'écart, à placer dans la ligne du titre. Un appui ouvre une petite bulle : quand et de combien. */
export function SeenBadge({figure, value, money}: {figure: SeenFigure; value: number | null; money(amount: number): string}) {
    const [open, setOpen] = useState(false);
    const badge = useRef<HTMLSpanElement>(null), tip = useRef<HTMLSpanElement>(null), tipId = useId();
    const visible = figure.delta !== null && figure.at !== null && value !== null;
    const isOpen = open && visible;

    useLayoutEffect(() => {
        const anchor = badge.current, bubble = tip.current;
        if (!isOpen || !anchor || !bubble) return;
        const box = anchor.getBoundingClientRect(), width = bubble.offsetWidth, height = bubble.offsetHeight;
        const below = box.bottom + 6, above = box.top - height - 6;
        bubble.style.left = Math.round(Math.min(Math.max(box.left + box.width / 2 - width / 2, 8), window.innerWidth - width - 8)) + 'px';
        bubble.style.top = Math.round(below + height > window.innerHeight - 8 && above > 8 ? above : below) + 'px';
    }, [isOpen]);
    useEffect(() => {
        if (!isOpen) return;
        const close = () => setOpen(false);
        // La bulle est dans la pastille côté React : un appui dessus la referme par la pastille elle-même
        const outside = (event: PointerEvent) => { const target = event.target as Node; if (!badge.current?.contains(target) && !tip.current?.contains(target)) close(); };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
        const timer = window.setTimeout(close, 6000);
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', escape);
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('pointerdown', outside, true);
            document.removeEventListener('keydown', escape);
            window.removeEventListener('scroll', close, true);
            window.removeEventListener('resize', close);
        };
    }, [isOpen]);

    if (!visible) return null;
    const delta = figure.delta!, amount = money(Math.abs(delta));
    const sentence = t('seen_badge_tip', 'Ce montant a évolué de {amount} {when}', {amount: (delta < 0 ? '−' : '+') + amount, when: whenText(figure.at!)});
    const toggle = () => setOpen(was => !was);
    return <span ref={badge} className="sx-seen-badge privacy-blur" role="button" tabIndex={0} aria-label={sentence}
        aria-expanded={isOpen} aria-describedby={isOpen ? tipId : undefined}
        onClick={event => { event.stopPropagation(); toggle(); }}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); toggle(); } }}>
        <span aria-hidden="true">{delta < 0 ? '↓' : '↑'}</span> {amount}
        {isOpen && createPortal(<span ref={tip} id={tipId} role="tooltip" className="sx-seen-tip privacy-blur">{sentence}</span>, document.body)}
    </span>;
}
