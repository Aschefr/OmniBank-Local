import {startupState} from '../layout/startupState';

type ProgressPhase = 'unseen' | 'idle' | 'active' | 'done';

export class RequestProgress {
    private activeCount = 0;
    private startTimer?: number;
    private doneTimer?: number;
    private resetTimer?: number;
    private progressInterval?: number;
    private view: {phase: ProgressPhase; width: number} = {phase: 'unseen', width: 0};
    private listeners = new Set<() => void>();

    constructor(private readonly startupVisible: () => boolean) {}

    get _activeCount() { return this.activeCount; }

    snapshot = () => this.view;

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };

    private publish(phase: ProgressPhase, width: number) {
        this.view = {phase, width};
        this.listeners.forEach(listener => listener());
    }

    start() {
        this.activeCount++;
        clearTimeout(this.doneTimer);
        clearTimeout(this.resetTimer);

        // Le chargement plein écran rend la barre de requêtes superflue au démarrage.
        if (this.startupVisible() || this.activeCount !== 1) return;

        clearTimeout(this.startTimer);
        this.startTimer = window.setTimeout(() => {
            if (!this.activeCount || this.startupVisible()) return;

            this.publish('active', this.view.width < 15 ? 18 : this.view.width);
            clearInterval(this.progressInterval);
            this.progressInterval = window.setInterval(() => {
                const width = this.view.width;
                if (width < 85) {
                    const step = Math.max((85 - width) * 0.12, 0.3);
                    this.publish('active', Math.min(width + step, 88));
                }
            }, 180);
        }, 120);
    }

    done() {
        this.activeCount = Math.max(0, this.activeCount - 1);
        if (this.activeCount) return;

        clearTimeout(this.startTimer);
        clearInterval(this.progressInterval);

        // Laisser une requête consécutive reprendre la barre avant de la terminer.
        clearTimeout(this.doneTimer);
        this.doneTimer = window.setTimeout(() => {
            if (this.activeCount || this.view.phase !== 'active') return;

            this.publish('active', 100);
            this.resetTimer = window.setTimeout(() => {
                if (this.activeCount) return;

                this.publish('done', 100);
                window.setTimeout(() => {
                    if (!this.activeCount) this.publish(this.view.phase === 'done' ? 'idle' : this.view.phase, 0);
                }, 400);
            }, 180);
        }, 180);
    }
}

export const GlobalProgress = new RequestProgress(() => startupState.started && !startupState.snapshot().revealed);
window.GlobalProgress = GlobalProgress;

/**
 * Helper universel pour sécuriser les clics de boutons :
 * - Fige la largeur actuelle (évite le saut de mise en page)
 * - Applique la classe .is-loading (micro-spinner CSS)
 * - Désactive le bouton (anti double-clic)
 * - Rétablit l'état initial en bloc finally
 *
 * @param {HTMLElement|string} buttonOrSelector
 * @param {Function} asyncFn
 * @returns {Promise<*>}
 */
export async function withButtonLoading<T>(buttonOrSelector: HTMLElement | string | null, asyncFn: () => Promise<T> | T) {
    const btn = typeof buttonOrSelector === 'string'
        ? document.querySelector(buttonOrSelector)
        : buttonOrSelector;

    if (!btn || !(btn instanceof HTMLElement)) {
        return (typeof asyncFn === 'function') ? await asyncFn() : undefined;
    }

    const control: HTMLElement & {disabled?: boolean} = btn;
    if (control.disabled || btn.classList.contains('is-loading')) {
        return;
    }

    const rect = btn.getBoundingClientRect();
    const prevMinWidth = btn.style.minWidth;
    const prevPointerEvents = btn.style.pointerEvents;
    const wasDisabled = control.disabled;

    if (rect.width > 0) {
        btn.style.minWidth = `${rect.width}px`;
    }

    btn.classList.add('is-loading');
    control.disabled = true;

    try {
        return (typeof asyncFn === 'function') ? await asyncFn() : undefined;
    } finally {
        btn.classList.remove('is-loading');
        control.disabled = wasDisabled;
        btn.style.minWidth = prevMinWidth;
        btn.style.pointerEvents = prevPointerEvents;
    }
}

Object.assign(window, {withButtonLoading});
