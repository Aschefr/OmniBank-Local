type RequestOptions = RequestInit & {skipMutateEvent?: boolean; silent?: boolean};

async function _handleApiError(res: Response) {
    const text = await res.text();
    let errMsg = text;
    try {
        const json = JSON.parse(text);
        if (json && json.detail) {
            errMsg = typeof json.detail === 'string' ? json.detail : JSON.stringify(json.detail);
        }
        // Mot de passe maître ou identifiants bancaires tapés sur un téléphone en HTTP : refusés, à faire sur le PC.
        if (json?.detail?.code === 'secrets_need_the_pc') {
            errMsg = window.i18n?.t('phone_secrets_on_pc_body') || json.detail.message;
        }
        // Téléphone retiré sur le PC (accès depuis le téléphone de l'appli Windows) : retour à la saisie du code.
        if (json && json.code === 'device_not_paired' && !window.__TAURI_INTERNALS__) location.replace('/pair');
    } catch(e) {}

    if (window.ErrorReporter && typeof window.ErrorReporter.recordApiError === 'function') {
        window.ErrorReporter.recordApiError(res.url || 'API', res.status, errMsg);
    }

    throw Object.assign(new Error(errMsg), {status: res.status, detail: errMsg});
}

export const api = {
    _inflight: {} as Record<string, Promise<unknown> | undefined>,
    getBaseUrl() {
        return localStorage.getItem('omnibank_server_url') || '';
    },
    setBaseUrl(url: string) {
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
    CF_ACCESS_ID_KEY: 'omnibank_cf_access_client_id',
    CF_ACCESS_SECRET_KEY: 'omnibank_cf_access_client_secret',
    // Le jeton Cloudflare n'appartient qu'au serveur pour lequel il a été saisi : il ne part que vers
    // cette origine, et seulement en https (jamais en clair vers un autre serveur du réseau).
    CF_ACCESS_ORIGIN_KEY: 'omnibank_cf_access_origin',
    getCfAccessCredentials(): {clientId: string; clientSecret: string} {
        try {
            return {
                clientId: localStorage.getItem(this.CF_ACCESS_ID_KEY) || '',
                clientSecret: localStorage.getItem(this.CF_ACCESS_SECRET_KEY) || '',
            };
        } catch (_) {
            return {clientId: '', clientSecret: ''};
        }
    },
    setCfAccessCredentials(clientId: string, clientSecret: string, serverUrl = '') {
        try {
            const cleanId = clientId.trim();
            const cleanSecret = clientSecret.trim();
            const origin = cleanId && cleanSecret ? this.cfAccessOrigin(serverUrl) : '';
            if (cleanId) localStorage.setItem(this.CF_ACCESS_ID_KEY, cleanId);
            else localStorage.removeItem(this.CF_ACCESS_ID_KEY);
            if (cleanSecret) localStorage.setItem(this.CF_ACCESS_SECRET_KEY, cleanSecret);
            else localStorage.removeItem(this.CF_ACCESS_SECRET_KEY);
            if (origin) localStorage.setItem(this.CF_ACCESS_ORIGIN_KEY, origin);
            else localStorage.removeItem(this.CF_ACCESS_ORIGIN_KEY);
        } catch (_) {}
    },
    /** Origine https d'une adresse, vide pour une adresse http ou illisible. */
    cfAccessOrigin(url: string) {
        try {
            const parsed = new URL(url, window.location.href);
            return parsed.protocol === 'https:' ? parsed.origin : '';
        } catch (_) {
            return '';
        }
    },
    /** En-têtes Cloudflare pour une requête vers `targetUrl`, vides si ce n'est pas le serveur du jeton. */
    getCfAccessHeaders(targetUrl: string): Record<string, string> {
        const {clientId, clientSecret} = this.getCfAccessCredentials();
        if (!clientId || !clientSecret) return {};
        let boundOrigin = '';
        try { boundOrigin = localStorage.getItem(this.CF_ACCESS_ORIGIN_KEY) || ''; } catch (_) {}
        if (!boundOrigin || this.cfAccessOrigin(targetUrl) !== boundOrigin) return {};
        return {
            'CF-Access-Client-Id': clientId,
            'CF-Access-Client-Secret': clientSecret,
        };
    },
    // Profil de ce navigateur : plusieurs personnes utilisent le même serveur, chacune sur son profil.
    // Il part dans chaque requête (en-tête X-OmniBank-Profile), jamais dans un cookie. Seul endroit
    // où il est rangé : remplacer localStorage par sessionStorage ici donnerait un profil par onglet.
    PROFILE_KEY: 'omni_profile_id',
    _profileStore() { return localStorage; },
    getProfileId() {
        try { return this._profileStore().getItem(this.PROFILE_KEY) || ''; } catch (_) { return ''; }
    },
    setProfileId(profileId: string) {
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
    _sessionTokens(): Record<string,string> {
        try { return JSON.parse(localStorage.getItem(this.SESSIONS_KEY) || '{}') || {}; } catch (_) { return {}; }
    },
    getSessionToken(profileId?: string) {
        profileId ??= this.getProfileId();
        if (!profileId) {
            try { return localStorage.getItem(this.LEGACY_SESSION_KEY) || ''; } catch (_) { return ''; }
        }
        return this._sessionTokens()[profileId] || '';
    },
    setSessionToken(token: string, profileId?: string) {
        profileId ??= this.getProfileId();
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
    async withSession(url: string) {
        if (!url) return url;
        const addParam = (u: string, name: string, value: string) => `${u}${u.includes('?') ? '&' : '?'}${name}=${encodeURIComponent(value)}`;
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
    async openWithSession(url: string) {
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
    isAndroidApp() {
        return this.isCapacitor() && window.Capacitor?.getPlatform?.() === 'android';
    },
    /** URL d'un fichier du serveur ouvert hors de l'application : location.origin n'est pas le serveur dans Capacitor. */
    fileUrl(path: string) {
        const url = this.fullUrl(`/${path.replace(/^\/+/, '')}`);
        return url.startsWith('/') ? `${window.location.origin}${url}` : url;
    },
    /** Ouvre un fichier du serveur (pièce jointe) dans le navigateur ou le lecteur du système. */
    async openFile(path: string) {
        const url = this.fileUrl(path);
        if (window.__TAURI_INTERNALS__) {
            try {
                await window.__TAURI_INTERNALS__.invoke('plugin:shell|open', { path: await this.withSession(url) });
            } catch(err) { console.error('Shell open failed', err); }
        } else {
            await this.openWithSession(url);
        }
    },
    fullUrl(endpoint: string) {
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
        const headers: Record<string,string> = {};
        if (window.app && window.app.currentUser) {
            headers['X-User-Name'] = encodeURIComponent(window.app.currentUser);
        }
        if (window.i18n && window.i18n.currentLang) {
            headers['Accept-Language'] = window.i18n.currentLang;
        }
        return headers;
    },
    async get<T>(endpoint: string, extraOptions: RequestOptions = {}): Promise<T> {
        // PERF: Déduplication — si un GET identique est déjà en cours, réutiliser la même Promise
        // Des en-têtes différents (jeton du coffre…) peuvent donner une autre réponse
        const cacheKey = extraOptions.headers ? `${endpoint}|${JSON.stringify(extraOptions.headers)}` : endpoint;
        if (!extraOptions.signal && this._inflight[cacheKey]) {
            return this._inflight[cacheKey] as Promise<T>;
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

        // Une lecture annulable appartient à son appelant : ne pas interrompre les autres consommateurs.
        if (extraOptions.signal) return promise;
        this._inflight[cacheKey] = promise;
        // Auto-expire après 500ms pour éviter les données stale
        promise.finally(() => {
            setTimeout(() => { if (this._inflight[cacheKey] === promise) delete this._inflight[cacheKey]; }, 500);
        }).catch(() => {}); // L'appelant reçoit l'erreur par `promise` : cette chaîne ne doit pas la signaler une 2e fois

        return promise;
    },

    post<T>(endpoint: string, data?: unknown, options?: RequestOptions) {
        return this.mutate<T>('POST', endpoint, data, options);
    },
    put<T>(endpoint: string, data?: unknown, options?: RequestOptions) {
        return this.mutate<T>('PUT', endpoint, data, options);
    },
    del<T>(endpoint: string, data?: unknown, customHeaders?: Record<string,string>, options?: RequestOptions) {
        return this.mutate<T>('DELETE', endpoint, data, options, customHeaders);
    },
    delete<T>(endpoint: string, data?: unknown) {
        return this.del<T>(endpoint, data);
    },
    patch<T>(endpoint: string, data: unknown) {
        return this.mutate<T>('PATCH', endpoint, data);
    },
    async mutate<T>(method: 'POST' | 'PUT' | 'DELETE' | 'PATCH', endpoint: string, data: unknown,
                    options: RequestOptions = {}, customHeaders?: Record<string,string>): Promise<T> {
        this._invalidateInflight();
        const {skipMutateEvent, silent, ...rest} = options;
        const headers = new Headers(method === 'PATCH' ? {} : this._getCommonHeaders());
        if (method !== 'DELETE') headers.set('Content-Type', 'application/json');
        for (const source of [customHeaders, rest.headers]) {
            new Headers(source).forEach((value, name) => headers.set(name, value));
        }
        const request: RequestInit = {method, ...rest, headers};
        if (data !== undefined && (method !== 'DELETE' || data !== null)) {
            request.body = JSON.stringify(data);
            if (method === 'DELETE') headers.set('Content-Type', 'application/json');
        }
        const response = await fetch(this.fullUrl(endpoint), request);
        this._invalidateInflight();
        if (!response.ok) await _handleApiError(response);
        const empty = response.status === 204 && (method === 'DELETE' || method === 'PATCH');
        const result = empty ? null : await response.json();
        window.app?.updateHeaderHistoryState?.();
        if (!skipMutateEvent && !silent) window.EventBus.emit('data:mutated', {endpoint, method, data:result});
        return empty ? {ok:true} as T : result;
    }
};
