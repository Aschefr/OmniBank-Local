export const ProfileStorage = {
    _prefix: 'default',
    init(profileId: string) {
        if (profileId) this._prefix = profileId;
    },
    getActiveProfileId() {
        return this._prefix || (window.app && window.app.activeProfileId) || 'default';
    },
    get(key: string) {
        const val = localStorage.getItem(`${this._prefix}_${key}`);
        if (val !== null) return val;
        if (this._prefix === 'default') {
            return localStorage.getItem(key);
        }
        return null;
    },
    set(key: string, val: string | number | boolean) {
        localStorage.setItem(`${this._prefix}_${key}`, String(val));
    },
    remove(key: string) {
        localStorage.removeItem(`${this._prefix}_${key}`);
        if (this._prefix === 'default') {
            localStorage.removeItem(key);
        }
    }
};
window.ProfileStorage = ProfileStorage;

const ProfileSessionStorage = {
    _getPrefix() {
        if (window.ProfileStorage && typeof window.ProfileStorage.getActiveProfileId === 'function') {
            return window.ProfileStorage.getActiveProfileId();
        }
        return (window.app && window.app.activeProfileId) || 'default';
    },
    getItem(key: string) {
        try {
            return sessionStorage.getItem(`${this._getPrefix()}_${key}`);
        } catch (_) {
            return null;
        }
    },
    setItem(key: string, val: string | number | boolean) {
        try {
            sessionStorage.setItem(`${this._getPrefix()}_${key}`, String(val));
        } catch (_) {}
    },
    removeItem(key: string) {
        try {
            sessionStorage.removeItem(`${this._getPrefix()}_${key}`);
        } catch (_) {}
    },
    get(key: string) { return this.getItem(key); },
    set(key: string, val: string | number | boolean) { this.setItem(key, val); },
    remove(key: string) { this.removeItem(key); }
};
window.ProfileSessionStorage = ProfileSessionStorage;

window.escapeHtml = function(str: unknown) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

/**
 * Texte passé en argument d'un gestionnaire en ligne : onclick="f(${jsArg(nom)})", sans guillemets autour.
 * escapeHtml seul ne suffit pas dans un onclick : le navigateur décode &#39; en ' avant d'exécuter le JS, et
 * « Livret d'épargne » casse alors la chaîne (ou un libellé de banque y glisse du code).
 */
window.jsArg = function(value: unknown) {
    return window.escapeHtml(JSON.stringify(value === null || value === undefined ? '' : String(value)));
};

/**
 * EventBus réactif et universel pour la synchronisation automatique des vues et de la sidebar.
 */
export const EventBus = {
    _listeners: {} as Record<string, ((data: unknown) => void)[]>,
    on(event: string, callback: (data: unknown) => void) {
        if (!this._listeners[event]) this._listeners[event] = [];
        this._listeners[event].push(callback);
        return () => this.off(event, callback);
    },
    off(event: string, callback: (data: unknown) => void) {
        if (!this._listeners[event]) return;
        this._listeners[event] = this._listeners[event].filter(cb => cb !== callback);
    },
    emit(event: string, data?: unknown) {
        if (this._listeners[event]) {
            this._listeners[event].forEach(cb => {
                try {
                    cb(data);
                } catch (err) {
                    console.error(`[EventBus] Erreur dans le handler '${event}':`, err);
                }
            });
        }
        try {
            window.dispatchEvent(new CustomEvent(`omnibank:${event}`, { detail: data }));
        } catch (e) {}
    }
};
window.EventBus = EventBus;
