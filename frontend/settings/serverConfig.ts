// server_config.js - Remote Server, Local Network Auto-Discovery & Offline Store Demo Mode

import {demoResponse, initialDemoState} from './offlineDemo';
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
        banner.innerHTML = `
            <span>✨ Mode Démo Hors-ligne (Données simulées)</span>
            <button onclick="window.ServerConfig.disableDemoMode()" style="background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.4);color:#fff;border-radius:6px;padding:2px 8px;font-size:11px;font-weight:700;cursor:pointer;">Connecter mon serveur</button>
        `;
        document.body.prepend(banner);
    },

    _getDemoState() {
        return this._demoState ??= initialDemoState();
    },

    handleDemoRequest(url: string, config: RequestInit = {}) {
        setTimeout(() => this._ensureDemoBanner(), 100);
        return demoResponse(url, config, this._getDemoState());
    },

    openModal(opts: {autoScan?:boolean} = {}) {
        const modal = document.getElementById('serverConfigModal');
        if (!modal) return;

        const currentUrl = API.getBaseUrl();
        const hostInput = document.querySelector<HTMLInputElement>('#serverHostInput');
        const portInput = document.querySelector<HTMLInputElement>('#serverPortInput');
        const statusEl = document.getElementById('serverConfigStatus');
        const discContainer = document.getElementById('discoveredServersContainer');

        if (statusEl) statusEl.style.display = 'none';
        if (discContainer) discContainer.style.display = 'none';

        if (currentUrl) {
            try {
                const parsed = new URL(currentUrl);
                if (hostInput) hostInput.value = parsed.hostname;
                if (portInput) portInput.value = parsed.port || (parsed.protocol === 'https:' ? '443' : '8434');
            } catch (e) {
                if (hostInput) hostInput.value = currentUrl;
            }
        } else {
            const hn = window.location.hostname || '';
            if (hostInput) hostInput.value = (hn === 'localhost' || hn === '127.0.0.1') ? '' : hn;
            if (portInput) portInput.value = window.location.port || '8434';
        }

        modal.style.display = 'flex';
        if (opts && opts.autoScan) {
            this.discoverServers();
        }
    },

    closeModal() {
        const modal = document.getElementById('serverConfigModal');
        if (modal) modal.style.display = 'none';
    },

    async testConnection(targetHost?:string, targetPort?:string) {
        const hostInput = document.querySelector<HTMLInputElement>('#serverHostInput');
        const portInput = document.querySelector<HTMLInputElement>('#serverPortInput');
        const statusEl = document.getElementById('serverConfigStatus');

        const host = targetHost || (hostInput ? hostInput.value.trim() : '');
        let port = targetPort || (portInput ? portInput.value.trim() : '8434');

        if (!host) {
            if (statusEl) {
                statusEl.style.display = 'block';
                statusEl.style.background = 'rgba(239, 68, 68, 0.15)';
                statusEl.style.color = '#ef4444';
                statusEl.textContent = 'Veuillez saisir une adresse IP ou un nom de domaine.';
            }
            return false;
        }

        // Reconnaissance spéciale du mot-clé "demo" pour les vérificateurs Apple App Store / Google Play
        if (host.toLowerCase() === 'demo' || host.toLowerCase() === 'demo.omnibank.local') {
            this.enableDemoMode();
            return 'demo';
        }

        let cleanHost = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
        let protocol = 'http';
        if (host.startsWith('https://') || port === '443') {
            protocol = 'https';
        }

        const testUrl = cleanHost.includes(':') ? `${protocol}://${cleanHost}` : `${protocol}://${cleanHost}:${port}`;

        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = 'rgba(51, 102, 255, 0.15)';
            statusEl.style.color = 'var(--accent)';
            statusEl.textContent = '⏳ Test de connexion en cours...';
        }

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 4000);

            const fetchFn = window._originalFetch || window.fetch;
            let res = await fetchFn(`${testUrl}/api/system/discovery`, {
                signal: controller.signal,
                headers: { 'Accept': 'application/json' }
            }).catch(() => null);

            if (!res || !res.ok) {
                res = await fetchFn(`${testUrl}/api/version`, {
                    signal: controller.signal,
                    headers: { 'Accept': 'application/json' }
                });
            }
            clearTimeout(timeoutId);

            if (res && res.ok) {
                const json = await res.json();
                const ver = json.version || 'Inconnue';
                const srvName = json.name || 'OmniBank';
                if (statusEl) {
                    statusEl.style.background = 'rgba(54, 179, 126, 0.15)';
                    statusEl.style.color = 'var(--success)';
                    statusEl.textContent = `✅ Connexion réussie ! ${srvName} (v${ver}) disponible.`;
                }
                return testUrl;
            } else {
                throw new Error(`HTTP ${res ? res.status : 'Erreur'}`);
            }
        } catch (e) {
            if (statusEl) {
                statusEl.style.background = 'rgba(239, 68, 68, 0.15)';
                statusEl.style.color = '#ef4444';
                statusEl.textContent = `❌ Impossible de joindre le serveur (${e instanceof Error ? e.message : 'Délai dépassé'}). Vérifiez l'IP et le port.`;
            }
            return false;
        }
    },

    async saveConnection() {
        const validatedUrl = await this.testConnection();
        if (validatedUrl && validatedUrl !== 'demo') {
            localStorage.removeItem('omnibank_demo_mode');
            API.setBaseUrl(validatedUrl);
            if (typeof showToast === 'function') {
                showToast(`Serveur configuré : ${validatedUrl}`, 'success');
            }
            this.closeModal();
            setTimeout(() => window.location.reload(), 500);
        }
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

    async discoverServers() {
        const statusEl = document.getElementById('serverConfigStatus');
        const discContainer = document.getElementById('discoveredServersContainer');
        const discList = document.getElementById('discoveredServersList');

        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = 'rgba(51, 102, 255, 0.15)';
            statusEl.style.color = 'var(--accent)';
            statusEl.textContent = '🔍 Recherche des serveurs OmniBank sur le Wi-Fi local...';
        }

        if (discContainer) discContainer.style.display = 'block';
        if (discList) discList.innerHTML = '<div style="font-size:12px; color:var(--text-muted); padding:8px;">Scan mDNS & sous-réseaux locaux en cours...</div>';

        const found: {ip:string; port:string; name:string; version:string}[] = [];
        const fetchFn = window._originalFetch || window.fetch;

        // Candidats prioritaires : mDNS .local et boucle locale
        const candidates = ['omnibank.local', 'unraid.local', 'localhost', '127.0.0.1'];
        const currentHost = window.location.hostname;
        const inputHost = document.querySelector<HTMLInputElement>('#serverHostInput')?.value.trim() || '';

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

        const portInput = document.querySelector<HTMLInputElement>('#serverPortInput');
        const port = portInput ? (portInput.value.trim() || '8434') : '8434';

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

        if (found.length > 0) {
            if (statusEl) {
                statusEl.style.background = 'rgba(54, 179, 126, 0.15)';
                statusEl.style.color = 'var(--success)';
                statusEl.textContent = `🎉 ${found.length} serveur(s) OmniBank détecté(s) !`;
            }
            if (discList) {
                discList.innerHTML = found.map(s => `
                    <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-base); padding:8px 12px; border-radius:8px; border:1px solid var(--border-color); cursor:pointer;" onclick="window.ServerConfig.selectDiscovered('${s.ip}', ${s.port})">
                        <div>
                            <div style="font-weight:700; font-size:13px; color:var(--text-main);">🟢 ${window.escapeHtml(s.name)} (${s.ip}:${s.port})</div>
                            <div style="font-size:11px; color:var(--text-muted);">OmniBank v${s.version}</div>
                        </div>
                        <button class="btn btn-primary" style="font-size:11px; padding:4px 10px;">Connexion 1-Clic</button>
                    </div>
                `).join('');
            }
        } else {
            if (statusEl) {
                statusEl.style.background = 'rgba(245, 158, 11, 0.15)';
                statusEl.style.color = '#f59e0b';
                statusEl.textContent = 'Aucun serveur détecté sur le Wi-Fi. Saisissez l\'IP manuellement ou lancez le Mode Démo.';
            }
            if (discList) {
                discList.innerHTML = '<div style="font-size:12px; color:var(--text-muted); padding:8px;">Aucune instance détectée automatiquement.</div>';
            }
        }
    },

    selectDiscovered(ip:string, port:number | string) {
        const hostInput = document.querySelector<HTMLInputElement>('#serverHostInput');
        const portInput = document.querySelector<HTMLInputElement>('#serverPortInput');
        if (hostInput) hostInput.value = ip;
        if (portInput) portInput.value = String(port);
        this.saveConnection();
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
                    const modal = document.getElementById('serverConfigModal');
                    if (modal && modal.style.display === 'flex') {
                        this.closeModal();
                        return;
                    }
                    const sidebar = document.querySelector('.app-sidebar.mobile-open');
                    if (sidebar) {
                        sidebar.classList.remove('mobile-open');
                        const overlay = document.querySelector('.sidebar-overlay.active');
                        if (overlay) overlay.classList.remove('active');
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
