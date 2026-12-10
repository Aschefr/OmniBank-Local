import {openOverlay} from './systemBack';

// Tirer pour actualiser, sur téléphone uniquement : le doigt tire la page vers le bas alors
// qu'elle est déjà tout en haut. On recharge les données de la page affichée (jamais la page
// entière, jamais un relevé bancaire).
export interface PullToRefreshOptions {
    /** Vrai sur téléphone (écran étroit et tactile). */
    phone?: () => boolean;
    /** Pages où le geste est coupé (la discussion a son propre défilement). */
    skip?: () => boolean;
    t?: (key: string) => string;
}

const trigger = 64;   // distance tirée (après résistance) qui déclenche l'actualisation
const travel = 96;    // course maximale de l'indicateur
const resistance = 0.5;
const longest = 15000;
const shortest = 450;

const fallback: Record<string, string> = {
    pull_refresh_pull: 'Tirer pour actualiser',
    pull_refresh_release: 'Relâcher pour actualiser',
    pull_refresh_loading: 'Actualisation…',
};

function isPhone() {
    return window.matchMedia('(max-width: 768px)').matches && window.matchMedia('(pointer: coarse)').matches;
}

function scrolledAway(target: EventTarget | null) {
    const root = document.scrollingElement;
    if (root && root.scrollTop > 0) return true;
    for (let node = target instanceof Element ? target : null; node && node !== document.body; node = node.parentElement) {
        if (node.scrollTop > 0) return true;
    }
    return false;
}

function blocked(target: EventTarget | null) {
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"], [data-no-pull-refresh]')) return true;
    if (document.body.style.overflow === 'hidden') return true;   // page « Plus » ou fenêtre ouverte
    return openOverlay() !== null;
}

function indicator(label: (key: string) => string) {
    const box = document.createElement('div');
    box.className = 'pull-refresh';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    box.innerHTML = '<span class="pull-refresh-disc" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18">'
        + '<circle class="pull-refresh-track" cx="12" cy="12" r="8.5"/><circle class="pull-refresh-arc" cx="12" cy="12" r="8.5"/></svg></span>'
        + '<span class="pull-refresh-label"></span>';
    const text = box.querySelector('.pull-refresh-label') as HTMLElement;
    const arc = box.querySelector('.pull-refresh-arc') as SVGCircleElement;
    let shownKey = '';
    return {
        element: box,
        draw(distance: number, key: string) {
            if (!box.isConnected) document.body.appendChild(box);
            const ratio = Math.min(1, distance / trigger);
            box.style.setProperty('--pull', distance + 'px');
            box.style.setProperty('--pull-ratio', String(ratio));
            arc.style.strokeDashoffset = String(53.4 * (1 - ratio * 0.8));
            box.classList.toggle('is-ready', key === 'pull_refresh_release');
            box.classList.toggle('is-loading', key === 'pull_refresh_loading');
            if (key !== shownKey) {
                shownKey = key;
                text.textContent = label(key);
            }
        },
        hide() {
            box.classList.remove('is-ready', 'is-loading');
            box.classList.add('is-leaving');
            box.style.setProperty('--pull', '0px');
            shownKey = '';
            window.setTimeout(() => {
                if (box.classList.contains('is-leaving')) {
                    box.classList.remove('is-leaving');
                    box.remove();
                }
            }, 220);
        },
        reset() { box.classList.remove('is-leaving'); },
    };
}

export function startPullToRefresh(refresh: () => Promise<unknown> | unknown, options: PullToRefreshOptions = {}) {
    const phone = options.phone ?? isPhone;
    const skip = options.skip ?? (() => false);
    const label = (key: string) => {
        const translated = options.t ? options.t(key) : window.i18n?.t?.(key);
        return translated && translated !== key ? translated : fallback[key] ?? key;
    };
    const view = indicator(label);
    let state: 'idle' | 'pending' | 'pulling' | 'refreshing' = 'idle';
    let startX = 0;
    let startY = 0;
    let distance = 0;
    let touchId = -1;

    function find(list: TouchList) {
        for (let i = 0; i < list.length; i++) if (list[i].identifier === touchId) return list[i];
        return null;
    }

    function start(event: TouchEvent) {
        if (state === 'refreshing') return;
        state = 'idle';
        if (event.touches.length !== 1 || !phone() || skip() || scrolledAway(event.target) || blocked(event.target)) return;
        const touch = event.touches[0];
        touchId = touch.identifier;
        startX = touch.clientX;
        startY = touch.clientY;
        distance = 0;
        state = 'pending';
    }

    function move(event: TouchEvent) {
        if (state !== 'pending' && state !== 'pulling') return;
        const touch = find(event.touches);
        if (!touch || event.touches.length !== 1) { cancel(); return; }
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;
        if (state === 'pending') {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            // Défilement vers le bas ou balayage horizontal : on laisse faire la page
            if (dy <= 0 || Math.abs(dy) < Math.abs(dx) * 1.2) { state = 'idle'; return; }
            state = 'pulling';
            view.reset();
        }
        if (scrolledAway(event.target)) { cancel(); return; }
        distance = Math.max(0, Math.min(travel, dy * resistance));
        if (event.cancelable && distance > 0) event.preventDefault();
        view.draw(distance, distance >= trigger ? 'pull_refresh_release' : 'pull_refresh_pull');
    }

    function cancel() {
        if (state === 'pulling') view.hide();
        state = 'idle';
    }

    async function end(event: TouchEvent) {
        if (state === 'pending') { state = 'idle'; return; }
        if (state !== 'pulling' || (find(event.changedTouches) === null && event.type !== 'touchcancel')) return;
        if (event.type === 'touchcancel' || distance < trigger) { cancel(); return; }
        state = 'refreshing';
        view.draw(trigger, 'pull_refresh_loading');
        const begun = Date.now();
        try {
            await Promise.race([
                Promise.resolve().then(refresh),
                new Promise(resolve => window.setTimeout(resolve, longest)),
            ]);
        } catch (error) {
            console.warn('[Actualiser] Échec du rechargement', error);
        }
        const wait = shortest - (Date.now() - begun);
        if (wait > 0) await new Promise(resolve => window.setTimeout(resolve, wait));
        state = 'idle';
        view.hide();
    }

    const passive = {passive: true} as const;
    const active = {passive: false} as const;
    document.addEventListener('touchstart', start, passive);
    document.addEventListener('touchmove', move, active);
    document.addEventListener('touchend', end, passive);
    document.addEventListener('touchcancel', end, passive);
    return () => {
        document.removeEventListener('touchstart', start);
        document.removeEventListener('touchmove', move);
        document.removeEventListener('touchend', end);
        document.removeEventListener('touchcancel', end);
        view.element.remove();
        state = 'idle';
    };
}
