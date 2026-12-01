// common.js

const ProfileStorage = {
    _prefix: 'default',
    init(profileId) {
        if (profileId) this._prefix = profileId;
    },
    getActiveProfileId() {
        return this._prefix || (window.app && window.app.activeProfileId) || 'default';
    },
    get(key) {
        const val = localStorage.getItem(`${this._prefix}_${key}`);
        if (val !== null) return val;
        if (this._prefix === 'default') {
            return localStorage.getItem(key);
        }
        return null;
    },
    set(key, val) {
        localStorage.setItem(`${this._prefix}_${key}`, val);
    },
    remove(key) {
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
    getItem(key) {
        try {
            return sessionStorage.getItem(`${this._getPrefix()}_${key}`);
        } catch (_) {
            return null;
        }
    },
    setItem(key, val) {
        try {
            sessionStorage.setItem(`${this._getPrefix()}_${key}`, val);
        } catch (_) {}
    },
    removeItem(key) {
        try {
            sessionStorage.removeItem(`${this._getPrefix()}_${key}`);
        } catch (_) {}
    },
    get(key) { return this.getItem(key); },
    set(key, val) { this.setItem(key, val); },
    remove(key) { this.removeItem(key); }
};
window.ProfileSessionStorage = ProfileSessionStorage;

window.escapeHtml = function(str) {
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
window.jsArg = function(value) {
    return window.escapeHtml(JSON.stringify(value === null || value === undefined ? '' : String(value)));
};

/**
 * EventBus réactif et universel pour la synchronisation automatique des vues et de la sidebar.
 */
const EventBus = {
    _listeners: {},
    on(event, callback) {
        if (!this._listeners[event]) this._listeners[event] = [];
        this._listeners[event].push(callback);
        return () => this.off(event, callback);
    },
    off(event, callback) {
        if (!this._listeners[event]) return;
        this._listeners[event] = this._listeners[event].filter(cb => cb !== callback);
    },
    emit(event, data) {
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

async function _handleApiError(res) {
    const text = await res.text();
    let errMsg = text;
    try {
        const json = JSON.parse(text);
        if (json && json.detail) {
            errMsg = typeof json.detail === 'string' ? json.detail : JSON.stringify(json.detail);
        }
    } catch(e) {}
    
    if (window.ErrorReporter && typeof window.ErrorReporter.recordApiError === 'function') {
        window.ErrorReporter.recordApiError(res.url || 'API', res.status, errMsg);
    }
    
    const err = new Error(errMsg);
    err.status = res.status;
    err.detail = errMsg;
    throw err;
}

const API = {
    _inflight: {},
    getBaseUrl() {
        return localStorage.getItem('omnibank_server_url') || '';
    },
    setBaseUrl(url) {
        if (url) {
            let clean = url.trim().replace(/\/+$/, '');
            if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
                clean = 'http://' + clean;
            }
            localStorage.setItem('omnibank_server_url', clean);
        } else {
            localStorage.removeItem('omnibank_server_url');
        }
    },
    // Profil de ce navigateur : plusieurs personnes utilisent le même serveur, chacune sur son profil.
    // Il part dans chaque requête (en-tête X-OmniBank-Profile), jamais dans un cookie. Seul endroit
    // où il est rangé : remplacer localStorage par sessionStorage ici donnerait un profil par onglet.
    PROFILE_KEY: 'omni_profile_id',
    _profileStore() { return localStorage; },
    getProfileId() {
        try { return this._profileStore().getItem(this.PROFILE_KEY) || ''; } catch (_) { return ''; }
    },
    setProfileId(profileId) {
        try {
            if (profileId) this._profileStore().setItem(this.PROFILE_KEY, profileId);
            else this._profileStore().removeItem(this.PROFILE_KEY);
        } catch (_) {}
    },
    /** Identifiant de l'appareil : le serveur reconnaît qu'un autre appareil utilise un autre profil. */
    CLIENT_KEY: 'omni_client_id',
    getClientId() {
        try {
            let id = localStorage.getItem(this.CLIENT_KEY);
            if (!id) {
                id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
                localStorage.setItem(this.CLIENT_KEY, id);
            }
            return id;
        } catch (_) { return ''; }
    },
    // Jetons de session des profils protégés par PIN (SEC-08), un par profil. localStorage : survit au
    // changement de profil (qui vide sessionStorage) ; le serveur le révoque au verrouillage.
    SESSIONS_KEY: 'omni_session_tokens',
    LEGACY_SESSION_KEY: 'omni_session_token',
    _sessionTokens() {
        try { return JSON.parse(localStorage.getItem(this.SESSIONS_KEY) || '{}') || {}; } catch (_) { return {}; }
    },
    getSessionToken(profileId = this.getProfileId()) {
        if (!profileId) {
            try { return localStorage.getItem(this.LEGACY_SESSION_KEY) || ''; } catch (_) { return ''; }
        }
        return this._sessionTokens()[profileId] || '';
    },
    setSessionToken(token, profileId = this.getProfileId()) {
        try {
            if (!profileId) {
                if (token) localStorage.setItem(this.LEGACY_SESSION_KEY, token);
                else localStorage.removeItem(this.LEGACY_SESSION_KEY);
                return;
            }
            const tokens = this._sessionTokens();
            if (token) tokens[profileId] = token;
            else delete tokens[profileId];
            localStorage.setItem(this.SESSIONS_KEY, JSON.stringify(tokens));
        } catch (_) {}
    },
    /** URL ouverte hors fetch (EventSource, téléchargements, nouvel onglet) : elle nomme le profil, et un
     *  ticket à usage unique remplace le jeton de session, car une URL finit en clair dans les journaux d'accès. */
    async withSession(url) {
        if (!url) return url;
        const addParam = (u, name, value) => `${u}${u.includes('?') ? '&' : '?'}${name}=${encodeURIComponent(value)}`;
        const profileId = this.getProfileId();
        const withProfile = profileId ? addParam(url, 'omni_profile', profileId) : url;
        if (!this.getSessionToken()) return withProfile;
        try {
            const res = await fetch(this.fullUrl('/api/profiles/session-ticket'), { method: 'POST', silent: true });
            const { ticket } = await res.json();
            if (ticket) return addParam(withProfile, 'omni_ticket', ticket);
        } catch (_) {}
        return withProfile;
    },
    /** L'onglet s'ouvre avant l'attente du ticket : après coup, le navigateur pourrait le bloquer. */
    async openWithSession(url) {
        // Capacitor : window.open renvoie la fenêtre de l'application, l'onglet préparé la remplacerait
        if (this.isCapacitor()) {
            window.open(await this.withSession(url), '_blank');
            return;
        }
        const tab = window.open('', '_blank');
        const target = await this.withSession(url);
        if (tab) tab.location.href = target;
    },
    isCapacitor() {
        return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    },
    /** URL d'un fichier du serveur ouvert hors de l'application : location.origin n'est pas le serveur dans Capacitor. */
    fileUrl(path) {
        const url = this.fullUrl(`/${path.replace(/^\/+/, '')}`);
        return url.startsWith('/') ? `${window.location.origin}${url}` : url;
    },
    /** Ouvre un fichier du serveur (pièce jointe) dans le navigateur ou le lecteur du système. */
    async openFile(path) {
        const url = this.fileUrl(path);
        if (window.__TAURI_INTERNALS__) {
            try {
                await window.__TAURI_INTERNALS__.invoke('plugin:shell|open', { path: await this.withSession(url) });
            } catch(err) { console.error('Shell open failed', err); }
        } else {
            await this.openWithSession(url);
        }
    },
    fullUrl(endpoint) {
        const base = this.getBaseUrl();
        if (!base) return endpoint;
        const cleanBase = base.replace(/\/+$/, '');
        const cleanEp = endpoint.startsWith('/') ? endpoint : '/' + endpoint;
        return cleanBase + cleanEp;
    },
    /**
     * Invalidate the inflight GET cache.
     * Called automatically after any POST/PUT/DELETE mutation.
     */
    _invalidateInflight() {
        this._inflight = {};
    },
    _getCommonHeaders() {
        const headers = {};
        if (window.app && window.app.currentUser) {
            headers['X-User-Name'] = encodeURIComponent(window.app.currentUser);
        }
        if (window.i18n && window.i18n.currentLang) {
            headers['Accept-Language'] = window.i18n.currentLang;
        }
        return headers;
    },
    async get(endpoint, extraOptions = {}) {
        // PERF: Déduplication — si un GET identique est déjà en cours, réutiliser la même Promise
        // Des en-têtes différents (jeton du coffre…) peuvent donner une autre réponse
        const cacheKey = extraOptions.headers ? `${endpoint}|${JSON.stringify(extraOptions.headers)}` : endpoint;
        if (this._inflight[cacheKey]) {
            return this._inflight[cacheKey];
        }

        const targetUrl = this.fullUrl(endpoint);
        const separator = targetUrl.includes('?') ? '&' : '?';
        const url = `${targetUrl}${separator}_t=${Date.now()}`;
        
        const fetchOptions = {
            ...extraOptions,
            headers: Object.assign(this._getCommonHeaders(), extraOptions.headers || {})
        };

        const promise = fetch(url, fetchOptions).then(async res => {
            if (!res.ok) await _handleApiError(res);
            return res.json();
        });

        this._inflight[cacheKey] = promise;
        // Auto-expire après 500ms pour éviter les données stale
        promise.finally(() => {
            setTimeout(() => { delete this._inflight[cacheKey]; }, 500);
        }).catch(() => {}); // L'appelant reçoit l'erreur par `promise` : cette chaîne ne doit pas la signaler une 2e fois

        return promise;
    },
    async post(endpoint, data, extraOptions = {}) {
        this._invalidateInflight();
        const { skipMutateEvent, silent, ...restOptions } = extraOptions;
        const targetUrl = this.fullUrl(endpoint);
        const headers = Object.assign({ 'Content-Type': 'application/json' }, this._getCommonHeaders(), restOptions.headers || {});
        // Les en-têtes fusionnés passent après restOptions : ses propres headers ne doivent pas effacer Content-Type
        const fetchOptions = {
            method: 'POST',
            ...restOptions,
            headers
        };
        if (data !== undefined) {
            fetchOptions.body = JSON.stringify(data);
        }
        const res = await fetch(targetUrl, fetchOptions);
        this._invalidateInflight(); // une lecture lancée pendant l'écriture a pu lire l'état d'avant
        if (!res.ok) await _handleApiError(res);
        const json = await res.json();
        if (window.app && typeof window.app.updateHeaderHistoryState === 'function') {
            window.app.updateHeaderHistoryState();
        }
        if (window.EventBus && !skipMutateEvent && !silent) {
            window.EventBus.emit('data:mutated', { endpoint, method: 'POST', data: json });
        }
        return json;
    },
    async put(endpoint, data, extraOptions = {}) {
        this._invalidateInflight();
        const { skipMutateEvent, silent, ...restOptions } = extraOptions;
        const targetUrl = this.fullUrl(endpoint);
        const headers = Object.assign({ 'Content-Type': 'application/json' }, this._getCommonHeaders(), restOptions.headers || {});
        // Les en-têtes fusionnés passent après restOptions : ses propres headers ne doivent pas effacer Content-Type
        const fetchOptions = {
            method: 'PUT',
            ...restOptions,
            headers
        };
        if (data !== undefined) {
            fetchOptions.body = JSON.stringify(data);
        }
        const res = await fetch(targetUrl, fetchOptions);
        this._invalidateInflight(); // une lecture lancée pendant l'écriture a pu lire l'état d'avant
        if (!res.ok) await _handleApiError(res);
        const json = await res.json();
        if (window.app && typeof window.app.updateHeaderHistoryState === 'function') {
            window.app.updateHeaderHistoryState();
        }
        if (window.EventBus && !skipMutateEvent && !silent) {
            window.EventBus.emit('data:mutated', { endpoint, method: 'PUT', data: json });
        }
        return json;
    },
    async del(endpoint, data = null, customHeaders = null, extraOptions = {}) {
        this._invalidateInflight();
        const { skipMutateEvent, silent, ...restOptions } = extraOptions;
        const targetUrl = this.fullUrl(endpoint);
        const options = { 
            method: 'DELETE', 
            ...restOptions,
            headers: Object.assign(this._getCommonHeaders(), customHeaders || {}, restOptions.headers || {})
        };
        if (data !== null && data !== undefined) {
            options.headers['Content-Type'] = 'application/json';
            options.body = JSON.stringify(data);
        }
        const res = await fetch(targetUrl, options);
        this._invalidateInflight(); // une lecture lancée pendant l'écriture a pu lire l'état d'avant
        if (!res.ok) await _handleApiError(res);
        if (res.status === 204) {
            if (window.app && typeof window.app.updateHeaderHistoryState === 'function') {
                window.app.updateHeaderHistoryState();
            }
            if (window.EventBus && !skipMutateEvent && !silent) {
                window.EventBus.emit('data:mutated', { endpoint, method: 'DELETE', data: null });
            }
            return { ok: true };
        }
        const json = await res.json();
        if (window.app && typeof window.app.updateHeaderHistoryState === 'function') {
            window.app.updateHeaderHistoryState();
        }
        if (window.EventBus && !skipMutateEvent && !silent) {
            window.EventBus.emit('data:mutated', { endpoint, method: 'DELETE', data: json });
        }
        return json;
    },
    async delete(endpoint, data = null) {
        return this.del(endpoint, data);
    },
    async patch(endpoint, data) {
        this._invalidateInflight();
        const targetUrl = this.fullUrl(endpoint);
        const res = await fetch(targetUrl, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        this._invalidateInflight(); // une lecture lancée pendant l'écriture a pu lire l'état d'avant
        if (!res.ok) await _handleApiError(res);
        if (res.status === 204) {
            if (window.app && typeof window.app.updateHeaderHistoryState === 'function') {
                window.app.updateHeaderHistoryState();
            }
            if (window.EventBus) {
                window.EventBus.emit('data:mutated', { endpoint, method: 'PATCH', data: null });
            }
            return { ok: true };
        }
        const json = await res.json();
        if (window.app && typeof window.app.updateHeaderHistoryState === 'function') {
            window.app.updateHeaderHistoryState();
        }
        if (window.EventBus) {
            window.EventBus.emit('data:mutated', { endpoint, method: 'PATCH', data: json });
        }
        return json;
    }
};
window.API = API;

// ─── Global Top Progress Bar Manager (Responsive & Mobile-safe) ───
const GlobalProgress = {
    _element: null,
    _activeCount: 0,
    _startTimer: null,
    _doneTimer: null,
    _resetTimer: null,
    _progress: 0,
    _progressInterval: null,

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
            this._startTimer = setTimeout(() => {
                if (this._activeCount > 0 && !this._isAppInitLoaderVisible()) {
                    const el = this._getOrCreateElement();
                    el.classList.remove('is-done');
                    el.classList.add('is-active');
                    if (this._progress < 15) {
                        this._progress = 18;
                    }
                    el.style.width = `${this._progress}%`;

                    clearInterval(this._progressInterval);
                    this._progressInterval = setInterval(() => {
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
            this._doneTimer = setTimeout(() => {
                if (this._activeCount > 0) return;

                const el = this._element || document.getElementById('globalProgressBar');
                if (el && el.classList.contains('is-active')) {
                    this._progress = 100;
                    el.style.width = '100%';

                    this._resetTimer = setTimeout(() => {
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
window.withButtonLoading = async function(buttonOrSelector, asyncFn) {
    const btn = typeof buttonOrSelector === 'string'
        ? document.querySelector(buttonOrSelector)
        : buttonOrSelector;

    if (!btn || !(btn instanceof HTMLElement)) {
        return (typeof asyncFn === 'function') ? await asyncFn() : undefined;
    }

    if (btn.disabled || btn.classList.contains('is-loading')) {
        return;
    }

    const rect = btn.getBoundingClientRect();
    const prevMinWidth = btn.style.minWidth;
    const prevPointerEvents = btn.style.pointerEvents;
    const wasDisabled = btn.disabled;

    if (rect.width > 0) {
        btn.style.minWidth = `${rect.width}px`;
    }

    btn.classList.add('is-loading');
    btn.disabled = true;

    try {
        return (typeof asyncFn === 'function') ? await asyncFn() : undefined;
    } finally {
        btn.classList.remove('is-loading');
        btn.disabled = wasDisabled;
        btn.style.minWidth = prevMinWidth;
        btn.style.pointerEvents = prevPointerEvents;
    }
};

// Global fetch interceptor for remote server URL support & global progress tracking
if (typeof window._originalFetch === 'undefined') {
    window._originalFetch = window.fetch;
    window.fetch = function(resource, config) {
        const urlStr = typeof resource === 'string'
            ? resource
            : (resource instanceof Request ? resource.url : '');

        const isApi = urlStr.includes('/api/');
        if (isApi && window.ServerConfig && typeof window.ServerConfig.isDemoMode === 'function' && window.ServerConfig.isDemoMode()) {
            return window.ServerConfig.handleDemoRequest(urlStr, config);
        }
        const isSilent = (config && config.silent === true) || (config && config.headers && (config.headers['X-Silent'] === 'true' || config.headers.silent === true));

        if (isApi && !isSilent && window.GlobalProgress) {
            window.GlobalProgress.start();
        }

        const isStaticAsset = urlStr.startsWith('/static/') || urlStr.startsWith('/i18n/') || urlStr.startsWith('i18n/') || urlStr.startsWith('/css/') || urlStr.startsWith('/js/') || urlStr.startsWith('/img/') || urlStr.includes('.json');

        if (!isStaticAsset && typeof resource === 'string' && resource.startsWith('/')) {
            const baseUrl = API.getBaseUrl();
            if (baseUrl) {
                resource = baseUrl.replace(/\/+$/, '') + resource;
            }
        } else if (!isStaticAsset && resource instanceof Request && typeof resource.url === 'string' && resource.url.startsWith('/')) {
            const baseUrl = API.getBaseUrl();
            if (baseUrl) {
                const target = baseUrl.replace(/\/+$/, '') + resource.url;
                resource = new Request(target, resource);
            }
        }

        const needsSession = isApi || urlStr.includes('/uploads/');
        const sessionToken = needsSession ? API.getSessionToken() : '';
        const profileId = needsSession ? API.getProfileId() : '';
        if (needsSession && !(resource instanceof Request)) {
            config = Object.assign({}, config);
            const headers = new Headers(config.headers || {});
            if (sessionToken) headers.set('X-OmniBank-Session', sessionToken);
            if (profileId) headers.set('X-OmniBank-Profile', profileId);
            const clientId = API.getClientId();
            if (clientId) headers.set('X-OmniBank-Client', clientId);
            config.headers = headers;
        }

        // Écritures en fetch direct (chat, import, envoi de fichier) : même vidage du cache de lecture que API.post
        const method = ((config && config.method) || (resource instanceof Request ? resource.method : 'GET')).toUpperCase();
        const isWrite = isApi && method !== 'GET' && method !== 'HEAD';
        if (isWrite) API._invalidateInflight();

        try {
            let p = window._originalFetch.call(this, resource, config);
            if (isWrite) {
                p = Promise.resolve(p).finally(() => API._invalidateInflight());
            }
            if (needsSession) {
                p = Promise.resolve(p).then(res => {
                    if (res.status === 401) {
                        res.clone().json().then(body => {
                            // Requête partie avant un déverrouillage : son refus ne doit pas effacer le nouveau jeton
                            if (API.getSessionToken() !== sessionToken) return;
                            if (body && body.code === 'pin_required' && window.app && typeof window.app.handlePinRequired === 'function') {
                                window.app.handlePinRequired();
                            }
                        }).catch(() => {});
                    } else if (res.status === 409 && profileId) {
                        res.clone().json().then(body => {
                            // Profil supprimé depuis un autre appareil : en choisir un autre
                            if (body && body.code === 'profile_unknown' && API.getProfileId() === profileId) {
                                API.setProfileId('');
                                window.location.reload();
                            }
                        }).catch(() => {});
                    }
                    return res;
                });
            }
            if (isApi && !isSilent && window.GlobalProgress) {
                return Promise.resolve(p).finally(() => {
                    window.GlobalProgress.done();
                });
            }
            return p;
        } catch (err) {
            if (isApi && !isSilent && window.GlobalProgress) {
                window.GlobalProgress.done();
            }
            throw err;
        }
    };
}
