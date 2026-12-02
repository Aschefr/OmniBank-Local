export const GlobalProgress = {
    _element: null as HTMLElement | null,
    _activeCount: 0,
    _startTimer: undefined as number | undefined,
    _doneTimer: undefined as number | undefined,
    _resetTimer: undefined as number | undefined,
    _progress: 0,
    _progressInterval: undefined as number | undefined,

    _isAppInitLoaderVisible() {
        const loader = document.getElementById('appInitLoader');
        return loader && loader.style.display !== 'none' && loader.style.opacity !== '0';
    },

    _getOrCreateElement() {
        if (!this._element || !document.body.contains(this._element)) {
            this._element = document.getElementById('globalProgressBar');
            if (!this._element) {
                this._element = document.createElement('div');
                this._element.id = 'globalProgressBar';
                this._element.className = 'global-progress-bar';
                document.body.appendChild(this._element);
            }
        }
        return this._element;
    },

    start() {
        this._activeCount++;
        clearTimeout(this._doneTimer);
        clearTimeout(this._resetTimer);

        // Ne pas afficher la micro-barre si l'écran de chargement initial plein écran est actif
        if (this._isAppInitLoaderVisible()) return;

        if (this._activeCount === 1) {
            clearTimeout(this._startTimer);
            // Seuil de 120ms : évite les micro-flashs sur les requêtes locales instantanées
            this._startTimer = window.setTimeout(() => {
                if (this._activeCount > 0 && !this._isAppInitLoaderVisible()) {
                    const el = this._getOrCreateElement();
                    el.classList.remove('is-done');
                    el.classList.add('is-active');
                    if (this._progress < 15) {
                        this._progress = 18;
                    }
                    el.style.width = `${this._progress}%`;

                    clearInterval(this._progressInterval);
                    this._progressInterval = window.setInterval(() => {
                        if (this._progress < 85) {
                            const step = (85 - this._progress) * 0.12;
                            this._progress += Math.max(step, 0.3);
                            el.style.width = `${Math.min(this._progress, 88)}%`;
                        }
                    }, 180);
                }
            }, 120);
        }
    },

    done() {
        this._activeCount = Math.max(0, this._activeCount - 1);
        if (this._activeCount === 0) {
            clearTimeout(this._startTimer);
            clearInterval(this._progressInterval);

            // Fenêtre d'hystérésis (180ms) : évite le clignotement / retour à zéro si une autre requête s'enchaîne
            clearTimeout(this._doneTimer);
            this._doneTimer = window.setTimeout(() => {
                if (this._activeCount > 0) return;

                const el = this._element || document.getElementById('globalProgressBar');
                if (el && el.classList.contains('is-active')) {
                    this._progress = 100;
                    el.style.width = '100%';

                    this._resetTimer = window.setTimeout(() => {
                        if (this._activeCount > 0) return;
                        el.classList.add('is-done');
                        el.classList.remove('is-active');

                        setTimeout(() => {
                            if (this._activeCount === 0) {
                                this._progress = 0;
                                el.style.width = '0%';
                                el.classList.remove('is-done');
                            }
                        }, 400);
                    }, 180);
                }
            }, 180);
        }
    }
};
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
