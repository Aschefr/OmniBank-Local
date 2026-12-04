import {renderOfflineDemo,type FoundServer} from './ServerResults';
// server_config.js - Remote Server, Local Network Auto-Discovery & Offline Store Demo Mode

import {demoResponse, initialDemoState} from './offlineDemo';
interface ServerSession {host: string; port: string; autoScan: boolean}
let session: ServerSession | null = null;
const listeners = new Set<() => void>();
function setSession(value: ServerSession | null) {
    session = value;
    listeners.forEach(listener => listener());
}
export const serverDialogSession = {
    get: () => session,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    },
};

export const ServerConfig = {
    _demoState: null as ReturnType<typeof initialDemoState> | null,

    isDemoMode() {
        return localStorage.getItem('omnibank_demo_mode') === 'true';
    },

    enableDemoMode() {
        localStorage.setItem('omnibank_demo_mode', 'true');
        localStorage.removeItem('omnibank_server_url');
        this.closeModal();
        window.location.reload();
    },

    disableDemoMode() {
        localStorage.removeItem('omnibank_demo_mode');
        this.openModal({ autoScan: true });
    },

    _ensureDemoBanner() {
        if (!this.isDemoMode() || typeof document === 'undefined') return;
        if (document.getElementById('omniDemoModeBanner')) return;
        const banner = document.createElement('div');
        banner.id = 'omniDemoModeBanner';
        banner.style.cssText = 'background:linear-gradient(90deg,#4f46e5,#0ea5e9);color:#fff;font-size:12px;font-weight:600;padding:6px 14px;display:flex;align-items:center;justify-content:center;gap:12px;z-index:9999;position:relative;';
        renderOfflineDemo(banner,key => window.i18n.t(key),() => this.disableDemoMode());
        document.body.prepend(banner);
    },

    _getDemoState() {
        return this._demoState ??= initialDemoState();
    },

    handleDemoRequest(url: string, config: RequestInit = {}) {
        setTimeout(() => this._ensureDemoBanner(), 100);
        return demoResponse(url, config, this._getDemoState());
    },

    openModal({autoScan = false} = {}) {
        const saved = API.getBaseUrl();
        const hostname = window.location.hostname;
        let host = saved || (hostname === 'localhost' || hostname === '127.0.0.1' ? '' : hostname);
        let port = window.location.port || '8434';
        if (saved) {
            try {
                const parsed = new URL(saved);
                host = parsed.hostname;
                port = parsed.port || (parsed.protocol === 'https:' ? '443' : '8434');
            } catch {}
        }
        setSession({host, port, autoScan});
    },

    closeModal() {
        setSession(null);
    },

    async testConnection(host: string, port: string) {
        const cleanHost = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
        const protocol = host.startsWith('https://') || port === '443' ? 'https' : 'http';
        const url = cleanHost.includes(':') ? `${protocol}://${cleanHost}` : `${protocol}://${cleanHost}:${port}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);
        const fetchFn = window._originalFetch || window.fetch;
        const options = {signal: controller.signal, headers: {Accept: 'application/json'}};
        try {
            let response = await fetchFn(url + '/api/system/discovery', options).catch(() => null);
            if (!response?.ok) response = await fetchFn(url + '/api/version', options);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const {version = 'Inconnue', name = 'OmniBank'} = await response.json();
            return {url, version, name};
        } finally {
            clearTimeout(timeout);
        }
    },

    saveConnection(url: string) {
        localStorage.removeItem('omnibank_demo_mode');
        API.setBaseUrl(url);
        if (typeof showToast === 'function') showToast(`Serveur configuré : ${url}`, 'success');
        this.closeModal();
        setTimeout(() => window.location.reload(), 500);
    },

    async getLocalIPSubnets() {
        const subnets = new Set(['192.168.1', '192.168.0']);
        return new Promise<string[]>((resolve) => {
            try {
                const pc = new RTCPeerConnection({ iceServers: [] });
                pc.createDataChannel('omnibank_discovery');
                pc.createOffer().then(offer => pc.setLocalDescription(offer)).catch(() => {});

                const finish = () => {
                    try { pc.close(); } catch(e) {}
                    resolve(Array.from(subnets));
                };

                const timer = setTimeout(finish, 800);

                pc.onicecandidate = (event) => {
                    if (!event || !event.candidate || !event.candidate.candidate) {
                        clearTimeout(timer);
                        finish();
                        return;
                    }
                    const cand = event.candidate.candidate;
                    const match = cand.match(/([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})/);
                    if (match) {
                        const ip = match[1];
                        if (!ip.startsWith('127.') && !ip.startsWith('0.')) {
                            const prefix = ip.split('.').slice(0, 3).join('.');
                            subnets.add(prefix);
                        }
                    }
                };
            } catch(e) {
                resolve(Array.from(subnets));
            }
        });
    },

    async discoverServers(inputHost: string, port: string) {
        const found:FoundServer[] = [];
        const fetchFn = window._originalFetch || window.fetch;

        // Candidats prioritaires : mDNS .local et boucle locale
        const candidates = ['omnibank.local', 'unraid.local', 'localhost', '127.0.0.1'];
        const currentHost = window.location.hostname;

        const addHostAndSubnet = (hostStr:string) => {
            if (!hostStr) return;
            const clean = hostStr.replace(/^https?:\/\//i, '').replace(/:.*$/, '').replace(/\/.*$/, '').trim();
            if (!clean || candidates.includes(clean)) return;
            candidates.push(clean);

            if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(clean)) {
                const parts = clean.split('.');
                const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
                for (let i = 1; i <= 254; i++) {
                    const ip = `${prefix}.${i}`;
                    if (!candidates.includes(ip)) candidates.push(ip);
                }
            } else if (/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(clean)) {
                for (let i = 1; i <= 254; i++) {
                    const ip = `${clean}.${i}`;
                    if (!candidates.includes(ip)) candidates.push(ip);
                }
            }
        };

        addHostAndSubnet(inputHost);
        addHostAndSubnet(currentHost);

        const detectedSubnets = await this.getLocalIPSubnets();
        detectedSubnets.forEach(prefix => {
            for (let i = 1; i <= 254; i++) {
                const ip = `${prefix}.${i}`;
                if (!candidates.includes(ip)) candidates.push(ip);
            }
        });

        const checkServer = async (ip:string) => {
            try {
                const controller = new AbortController();
                const tid = setTimeout(() => controller.abort(), 1100);
                let res = await fetchFn(`http://${ip}:${port}/api/system/discovery`, { signal: controller.signal }).catch(() => null);
                if (!res || !res.ok) {
                    res = await fetchFn(`http://${ip}:${port}/api/version`, { signal: controller.signal });
                }
                clearTimeout(tid);
                if (res && res.ok) {
                    const json = await res.json();
                    return {
                        ip,
                        port,
                        name: json.name || 'OmniBank Local',
                        version: json.version || '?'
                    };
                }
            } catch (e) {}
            return null;
        };

        const chunkSize = 30;
        for (let i = 0; i < candidates.length; i += chunkSize) {
            const batch = candidates.slice(i, i + chunkSize);
            const results = await Promise.all(batch.map(ip => checkServer(ip)));
            results.forEach(r => {
                if (r && !found.some(existing => existing.ip === r.ip && existing.port === r.port)) {
                    found.push(r);
                }
            });
            if (found.length > 0 && i >= 60) break;
        }

        return found;
    },

    resetLocalAppData() {
        try {
            localStorage.removeItem('omnibank_server_url');
            localStorage.removeItem('omnibank_demo_mode');
            localStorage.clear();
            sessionStorage.clear();
        } catch (e) {}
        this.closeModal();
        window.location.reload();
    },

    initNativeBridge() {
        if (typeof window === 'undefined' || !window.Capacitor) return;
        try {
            const cap = window.Capacitor;
            const plugins = cap.Plugins || {};
            if (plugins.SplashScreen && typeof plugins.SplashScreen.hide === 'function') {
                setTimeout(() => plugins.SplashScreen?.hide().catch(() => {}), 300);
            }
            if (plugins.StatusBar && typeof plugins.StatusBar.setBackgroundColor === 'function') {
                plugins.StatusBar.setBackgroundColor({ color: '#0b1120' }).catch(() => {});
            }
            if (plugins.App && typeof plugins.App.addListener === 'function') {
                plugins.App.addListener('backButton', () => {
                    if (serverDialogSession.get()) {
                        this.closeModal();
                        return;
                    }
                    const sidebar = document.querySelector('.app-sidebar.mobile-open');
                    if (sidebar) {
                        document.getElementById('sidebarCloseBtn')?.click();
                        return;
                    }
                    if (window.app && window.app.currentView && window.app.currentView !== 'dashboard') {
                        if (typeof window.app.switchView === 'function') {
                            window.app.switchView('dashboard');
                            return;
                        }
                    }
                    if (typeof plugins.App?.minimizeApp === 'function') {
                        plugins.App.minimizeApp().catch(() => {});
                    }
                });
            }
        } catch (e) {}
    }
};


if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => ServerConfig.initNativeBridge());
}
