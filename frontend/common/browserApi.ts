import './browserState';
import './progress';
import {api} from './api';

const LOGIN_RELOAD_KEY = 'omni_login_redirect_reload';
let loginCheck: Promise<void> | null = null;

/** Appli web derrière un proxy de connexion (Cloudflare Access par exemple) : quand sa session expire, le
 *  proxy redirige les appels vers sa page de connexion et le navigateur les refuse (« Failed to fetch »).
 *  Si l'adresse de version est elle aussi redirigée, la page est rechargée : la navigation passe alors par
 *  la page de connexion. Au plus un rechargement toutes les 30 s, pour ne jamais boucler. */
function reloadIfLoginRedirect(originalFetch: typeof fetch) {
    if (loginCheck) return;
    loginCheck = originalFetch.call(window, '/api/version', {redirect: 'manual', cache: 'no-store'})
        .then(res => {
            if (res.type !== 'opaqueredirect') return;
            const last = Number(sessionStorage.getItem(LOGIN_RELOAD_KEY) || 0);
            if (Date.now() - last < 30000) return;
            sessionStorage.setItem(LOGIN_RELOAD_KEY, String(Date.now()));
            window.location.reload();
        })
        .catch(() => {})
        .finally(() => { loginCheck = null; });
}

// Global fetch interceptor for remote server URL support & global progress tracking
export function installBrowserApi() {
    window.API = api;
    if (window._originalFetch) return;
    const originalFetch = window.fetch;
    window._originalFetch = originalFetch;
    window.fetch = function(resource, config) {
        const urlStr = typeof resource === 'string'
            ? resource
            : (resource instanceof Request ? resource.url : '');

        const isApi = urlStr.includes('/api/');
        if (isApi && window.ServerConfig && typeof window.ServerConfig.isDemoMode === 'function' && window.ServerConfig.isDemoMode()) {
            return window.ServerConfig.handleDemoRequest(urlStr, config);
        }
        const headers = new Headers(config?.headers);
        const isSilent = config?.silent === true || headers.get('X-Silent') === 'true' || headers.get('silent') === 'true';

        if (isApi && !isSilent && window.GlobalProgress) {
            window.GlobalProgress.start();
        }

        const isStaticAsset = urlStr.startsWith('/static/') || urlStr.startsWith('/i18n/') || urlStr.startsWith('i18n/') || urlStr.startsWith('/css/') || urlStr.startsWith('/js/') || urlStr.startsWith('/img/') || urlStr.includes('.json');

        if (!isStaticAsset && typeof resource === 'string' && resource.startsWith('/')) {
            const baseUrl = api.getBaseUrl();
            if (baseUrl) {
                resource = baseUrl.replace(/\/+$/, '') + resource;
            }
        } else if (!isStaticAsset && resource instanceof Request && typeof resource.url === 'string' && resource.url.startsWith('/')) {
            const baseUrl = api.getBaseUrl();
            if (baseUrl) {
                const target = baseUrl.replace(/\/+$/, '') + resource.url;
                resource = new Request(target, resource);
            }
        }

        const needsSession = isApi || urlStr.includes('/uploads/');
        const sessionToken = needsSession ? api.getSessionToken() : '';
        const profileId = needsSession ? api.getProfileId() : '';
        const androidClient = needsSession && api.isAndroidApp();
        const targetUrl = typeof resource === 'string' ? resource : (resource instanceof Request ? resource.url : urlStr);
        const cfHeaders = needsSession ? api.getCfAccessHeaders(targetUrl) : {};
        const hasCfHeaders = Object.keys(cfHeaders).length > 0;
        if (needsSession && (!(resource instanceof Request) || androidClient || hasCfHeaders)) {
            config = Object.assign({}, config);
            const headers = new Headers(config.headers ?? (resource instanceof Request ? resource.headers : undefined));
            if (sessionToken) headers.set('X-OmniBank-Session', sessionToken);
            if (profileId) headers.set('X-OmniBank-Profile', profileId);
            const clientId = api.getClientId();
            if (clientId) headers.set('X-OmniBank-Client', clientId);
            if (androidClient) headers.set('X-OmniBank-Platform', 'android');
            if (cfHeaders['CF-Access-Client-Id'] && !headers.has('CF-Access-Client-Id')) {
                headers.set('CF-Access-Client-Id', cfHeaders['CF-Access-Client-Id']);
            }
            if (cfHeaders['CF-Access-Client-Secret'] && !headers.has('CF-Access-Client-Secret')) {
                headers.set('CF-Access-Client-Secret', cfHeaders['CF-Access-Client-Secret']);
            }
            config.headers = headers;
        }

        // Écritures en fetch direct (chat, import, envoi de fichier) : même vidage du cache de lecture que api.post
        const method = ((config && config.method) || (resource instanceof Request ? resource.method : 'GET')).toUpperCase();
        const isWrite = isApi && method !== 'GET' && method !== 'HEAD';
        if (isWrite) api._invalidateInflight();

        try {
            let p = originalFetch.call(window, resource, config);
            if (isWrite) {
                p = Promise.resolve(p).finally(() => api._invalidateInflight());
            }
            // Appli web servie par le serveur lui-même (pas l'appli mobile ni Windows)
            if (isApi && !api.getBaseUrl() && !api.isCapacitor() && !window.__TAURI_INTERNALS__) {
                p = Promise.resolve(p).catch(err => {
                    if (err instanceof TypeError) reloadIfLoginRedirect(originalFetch);
                    throw err;
                });
            }
            if (needsSession) {
                p = Promise.resolve(p).then(res => {
                    if (res.status === 401) {
                        res.clone().json().then(body => {
                            // Requête partie avant un déverrouillage : son refus ne doit pas effacer le nouveau jeton
                            if (api.getSessionToken() !== sessionToken) return;
                            if (body && body.code === 'pin_required' && window.app && typeof window.app.handlePinRequired === 'function') {
                                window.app.handlePinRequired();
                            }
                        }).catch(() => {});
                    } else if (res.status === 409 && profileId) {
                        res.clone().json().then(body => {
                            // Profil supprimé depuis un autre appareil : en choisir un autre
                            if (body && body.code === 'profile_unknown' && api.getProfileId() === profileId) {
                                api.setProfileId('');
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
