import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import type {ShellActions} from '../layout/shellActions';
import {serverDialogSession} from './serverConfig';
import {ServerResults, type FoundServer} from './ServerResults';

type Server = ShellActions['server'];
type Status = {kind: 'working' | 'error' | 'success' | 'empty'; text: string};
const statusColors = {
    working: ['rgba(51, 102, 255, 0.15)', 'var(--accent)'],
    error: ['rgba(239, 68, 68, 0.15)', '#ef4444'],
    success: ['rgba(54, 179, 126, 0.15)', 'var(--success)'],
    empty: ['rgba(245, 158, 11, 0.15)', '#f59e0b'],
};

export function ServerDialog({server}: Pick<ShellActions, 'server'>) {
    const session = useSyncExternalStore(serverDialogSession.subscribe, serverDialogSession.get);
    return session && <ServerConnectionForm key={JSON.stringify(session)} server={server} initial={session} />;
}

export function ServerConnectionForm({server, initial}: {
    server: Server;
    initial: NonNullable<ReturnType<typeof serverDialogSession.get>>;
}) {
    const [host, setHost] = useState(initial.host);
    const [port, setPort] = useState(initial.port);
    const [status, setStatus] = useState<Status | null>(null);
    const [servers, setServers] = useState<FoundServer[] | null>();
    const currentRequest = useRef(0);
    const currentSession = useRef(serverDialogSession.get());
    const t = (key: string) => window.i18n?.t(key) ?? key;
    const isCurrent = (request: number) => request === currentRequest.current && currentSession.current === serverDialogSession.get();

    async function connect(save: boolean, targetHost = host, targetPort = port) {
        const request = ++currentRequest.current;
        const address = targetHost.trim();
        if (!address) {
            setStatus({kind: 'error', text: 'Veuillez saisir une adresse IP ou un nom de domaine.'});
            return;
        }
        if (['demo', 'demo.omnibank.local'].includes(address.toLowerCase())) {
            server.enableDemoMode();
            return;
        }
        setStatus({kind: 'working', text: '⏳ Test de connexion en cours...'});
        try {
            const result = await server.testConnection(address, targetPort.trim() || '8434');
            if (!isCurrent(request)) return;
            if (save) server.saveConnection(result.url);
            else setStatus({kind: 'success', text: `✅ Connexion réussie ! ${result.name} (v${result.version}) disponible.`});
        } catch (error) {
            if (isCurrent(request)) setStatus({kind: 'error', text: `❌ Impossible de joindre le serveur (${error instanceof Error ? error.message : 'Délai dépassé'}). Vérifiez l’IP et le port.`});
        }
    }

    async function discover() {
        const request = ++currentRequest.current;
        setServers(null);
        setStatus({kind: 'working', text: '🔍 Recherche des serveurs OmniBank sur le Wi-Fi local...'});
        const found = await server.discoverServers(host.trim(), port.trim() || '8434');
        if (!isCurrent(request)) return;
        setServers(found);
        setStatus(found.length ? {kind: 'success', text: `🎉 ${found.length} serveur(s) OmniBank détecté(s) !`}
            : {kind: 'empty', text: "Aucun serveur détecté sur le Wi-Fi. Saisissez l’IP manuellement ou lancez le Mode Démo."});
    }

    useEffect(() => {
        if (initial.autoScan) void discover();
        return () => { currentRequest.current++; };
    }, [initial]);

    return <>
        <div id="serverConfigModal" role="dialog" aria-modal="true" aria-labelledby="serverConfigTitle" className="modal-overlay" style={{display: 'flex', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: '99998', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '440px', maxWidth: '92vw', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)', color: 'var(--text-main)'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'}}>
                <h3 id="serverConfigTitle" style={{margin: '0', fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)'}}>
                    <span>📡</span> <span>Connexion au Serveur OmniBank</span>
                </h3>
                <button onClick={() => server.closeModal()} style={{background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '18px', cursor: 'pointer'}}>✕</button>
            </div>
            <p style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0', lineHeight: '1.5'}}>
                Saisissez l'adresse de votre instance OmniBank auto-hébergée (Docker, PC local ou VPN Tailscale).
            </p>
            <div style={{marginBottom: '14px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}}>Adresse du serveur (IP ou Domaine)</label>
                <input type="text" id="serverHostInput" value={host} onChange={event => setHost(event.currentTarget.value)} placeholder="ex: 192.168.1.50 ou omnibank.home" style={{width: '100%', fontSize: '14px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
            </div>
            <div style={{marginBottom: '16px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}}>Port HTTP (défaut : 8434)</label>
                <input type="number" id="serverPortInput" placeholder="8434" value={port} onChange={event => setPort(event.currentTarget.value)} style={{width: '100%', fontSize: '14px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
            </div>
            <div id="serverConfigStatus" role="status" style={{display: status ? undefined : 'none', fontSize: '13px', padding: '10px 12px', borderRadius: '8px', marginBottom: '16px',
                background: status && statusColors[status.kind][0] || undefined, color: status && statusColors[status.kind][1] || undefined}}>{status?.text}</div>
            <div id="discoveredServersContainer" style={{marginBottom: '16px', display: servers === undefined ? 'none' : undefined}}>
                <label style={{display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px'}}>Serveurs détectés sur le réseau Wi-Fi</label>
                <div id="discoveredServersList" style={{display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '140px', overflowY: 'auto'}}>
                    {servers !== undefined && <ServerResults servers={servers} t={t} connect={(ip, detectedPort) => {
                        setHost(ip);
                        setPort(detectedPort);
                        void connect(true, ip, detectedPort);
                    }} />}
                </div>
            </div>
            <div style={{display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px'}}>
                <button className="btn btn-secondary" style={{fontSize: '12px', padding: '8px 12px'}} onClick={() => discover()}>🔍 Auto-détection Wi-Fi</button>
                <div style={{display: 'flex', gap: '8px', marginLeft: 'auto'}}>
                    <button className="btn btn-secondary" style={{fontSize: '13px'}} onClick={() => connect(false)}>Tester</button>
                    <button className="btn btn-primary" style={{fontSize: '13px'}} onClick={() => connect(true)}>Enregistrer</button>
                </div>
            </div>
            <div style={{marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-color)'}}>
                <button className="btn btn-secondary" style={{width: '100%', fontSize: '12.5px', padding: '9px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', borderStyle: 'dashed'}} onClick={() => server.enableDemoMode()}>✨ Explorer le Mode Démo (Sans serveur)</button>
                <button className="btn btn-secondary" style={{width: '100%', marginTop: '8px', fontSize: '12px', padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)'}} onClick={() => server.resetLocalAppData()}>🗑️ Oublier ce serveur / Effacer les données locales</button>
            </div>
            <div style={{display: 'none'}}><div style={{display: 'none'}}>
                </div>
            </div>
        </div>
    </div>
    </>;
}
