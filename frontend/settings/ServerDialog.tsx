import {useEffect, useRef, useState, useSyncExternalStore, type CSSProperties} from 'react';
import type {ShellActions} from '../layout/shellActions';
import {serverDialogSession, type FoundServer} from './serverConfig';
import {ServerResults} from './ServerResults';

type Server = ShellActions['server'];
type Status = {kind: 'working' | 'error' | 'success' | 'empty'; text: string};
const statusColors = {
    working: ['rgba(51, 102, 255, 0.15)', 'var(--accent)'],
    error: ['rgba(239, 68, 68, 0.15)', '#ef4444'],
    success: ['rgba(54, 179, 126, 0.15)', 'var(--success)'],
    empty: ['rgba(245, 158, 11, 0.15)', '#f59e0b'],
};

export function OfflineDemoBanner({server, t = translate}: Pick<ShellActions, 'server'> & {t?: Translate}) {
    const demo = useSyncExternalStore(serverDialogSession.subscribe, server.isDemoMode);
    if (!demo) return null;
    return <div id="omniDemoModeBanner" style={{background:'linear-gradient(90deg,var(--accent-hover),#0ea5e9)',color:'#fff',fontSize:12,fontWeight:600,padding:'6px 14px',display:'flex',alignItems:'center',justifyContent:'center',gap:12,zIndex:9999,position:'relative'}}>
        <span>✨ <span data-i18n="server_offline_demo">{t('server_offline_demo')}</span></span>
        <button onClick={() => server.disableDemoMode()} data-i18n="server_offline_connect" style={{background:'rgba(255,255,255,0.2)',border:'1px solid rgba(255,255,255,0.4)',color:'#fff',borderRadius:6,padding:'2px 8px',fontSize:11,fontWeight:700,cursor:'pointer'}}>{t('server_offline_connect')}</button>
    </div>;
}

export function ServerDialog({server}: Pick<ShellActions, 'server'>) {
    useEffect(() => server.initNativeBridge(), [server]);
    const session = useSyncExternalStore(serverDialogSession.subscribe, serverDialogSession.get);
    return session && <ServerConnectionForm key={JSON.stringify(session)} server={server} initial={session} />;
}

type Translate = (key: string, params?: Record<string, string | number>) => string;
const translate: Translate = (key, params) => (params ? window.i18n?.tp(key, params) : window.i18n?.t(key)) ?? key;

/** Lien vers la politique de confidentialité des applis mobiles (exigé dans l'appli par Apple et Google). */
export function PrivacyPolicyLink({t = translate, style}: {t?: Translate; style?: CSSProperties}) {
    return <a href={t('server_privacy_url')} target="_blank" rel="noopener noreferrer" style={{color: 'var(--text-muted)', ...style}}>{t('server_privacy_link')}</a>;
}

export function ServerConnectionForm({server, initial, t = translate}: {
    t?: Translate;
    server: Server;
    initial: NonNullable<ReturnType<typeof serverDialogSession.get>>;
}) {
    const [host, setHost] = useState(initial.host);
    const [port, setPort] = useState(initial.port);
    const [cfClientId, setCfClientId] = useState(initial.cfClientId ?? '');
    const [cfClientSecret, setCfClientSecret] = useState(initial.cfClientSecret ?? '');
    const [status, setStatus] = useState<Status | null>(null);
    const [servers, setServers] = useState<FoundServer[] | null>();
    const currentRequest = useRef<AbortController | null>(null);
    const hostInput = useRef<HTMLInputElement>(null);
    const currentSession = useRef(serverDialogSession.get());
    const isCurrent = (signal: AbortSignal) => !signal.aborted && currentSession.current === serverDialogSession.get();
    const cfChanged = cfClientId !== (initial.cfClientId ?? '') || cfClientSecret !== (initial.cfClientSecret ?? '');
    const hasCf = Boolean(cfClientId.trim() || cfClientSecret.trim());
    const cfPayload = (hasCf || cfChanged) ? {clientId: cfClientId.trim(), clientSecret: cfClientSecret.trim()} : undefined;
    function beginRequest() {
        currentRequest.current?.abort();
        currentRequest.current = new AbortController();
        return currentRequest.current.signal;
    }

    async function connect(save: boolean, targetHost = host, targetPort = port) {
        const request = beginRequest();
        const address = targetHost.trim();
        if (!address) {
            setStatus({kind: 'error', text: t('server_connection_require_host')});
            return;
        }
        if (['demo', 'demo.sesterix.local', 'demo.omnibank.local'].includes(address.toLowerCase())) {
            server.enableDemoMode();
            return;
        }
        // Jeton repris tel quel : il reste au serveur pour lequel il a été saisi (pas à un serveur détecté
        // ou tapé à la place). Un jeton modifié dans la fenêtre suit le serveur choisi.
        const sameServer = address === initial.host.trim() && (targetPort.trim() || '8434') === (initial.port.trim() || '8434');
        const payload = cfChanged || sameServer ? cfPayload : undefined;
        setStatus({kind: 'working', text: t('server_connection_testing')});
        try {
            const result = payload
                ? await server.testConnection(address, targetPort.trim() || '8434', request, payload)
                : await server.testConnection(address, targetPort.trim() || '8434', request);
            if (!isCurrent(request)) return;
            if (save) {
                if (payload) server.saveConnection(result.url, payload);
                else server.saveConnection(result.url);
            } else setStatus({kind: 'success', text: t('server_connection_connected', result)});
        } catch (error) {
            if (isCurrent(request)) setStatus({kind: 'error', text: t('server_connection_failed', {error: error instanceof Error ? error.message : t('server_connection_timeout')})});
        }
    }

    async function discover() {
        const request = beginRequest();
        setServers(null);
        setStatus({kind: 'working', text: t('server_connection_scanning')});
        const found = await server.discoverServers(host.trim(), port.trim() || '8434', request);
        if (!isCurrent(request)) return;
        setServers(found);
        setStatus(found.length ? {kind: 'success', text: t('server_connection_found', {count: found.length})}
            : {kind: 'empty', text: t('server_connection_none')});
    }

    useEffect(() => {
        const opener = document.activeElement;
        hostInput.current?.focus();
        if (initial.autoScan) void discover();
        return () => {
            currentRequest.current?.abort();
            if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
        };
    }, [initial]);

    return <>
        <div id="serverConfigModal" onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); server.closeModal(); } }} role="dialog" aria-modal="true" aria-labelledby="serverConfigTitle" className="modal-overlay" style={{display: 'flex', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: '99998', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '10px', width: '440px', maxWidth: '92vw', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)', color: 'var(--text-main)'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'}}>
                <h3 id="serverConfigTitle" style={{margin: '0', fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)'}}>
                    <span aria-hidden="true">📡</span> <span>{t('server_connection_title')}</span>
                </h3>
                <button aria-label={t('btn_close')} onClick={() => server.closeModal()} style={{background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '18px', cursor: 'pointer'}}>✕</button>
            </div>
            <p style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0', lineHeight: '1.5'}}>
                {t('server_connection_help')}
            </p>
            <div style={{marginBottom: '14px'}}>
                <label htmlFor="serverHostInput" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}}>{t('server_connection_host')}</label>
                <input ref={hostInput} type="text" id="serverHostInput" value={host} onChange={event => setHost(event.currentTarget.value)} placeholder={t('server_connection_placeholder')} style={{width: '100%', fontSize: '14px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
            </div>
            <div style={{marginBottom: '16px'}}>
                <label htmlFor="serverPortInput" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}}>{t('server_connection_port')}</label>
                <input type="number" id="serverPortInput" placeholder="8434" value={port} onChange={event => setPort(event.currentTarget.value)} style={{width: '100%', fontSize: '14px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
            </div>
            <details open={hasCf || undefined} style={{marginBottom: '16px', fontSize: '12.5px', color: 'var(--text-muted)'}}>
                <summary style={{cursor: 'pointer', fontWeight: '600', marginBottom: '8px'}}>{t('server_cf_access_title')}</summary>
                <p style={{margin: '0 0 10px 0', fontSize: '12px', lineHeight: '1.45'}}>{t('server_cf_access_desc')}</p>
                <div style={{marginBottom: '10px'}}>
                    <label htmlFor="serverCfClientIdInput" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '4px'}}>{t('server_cf_client_id')}</label>
                    <input type="text" id="serverCfClientIdInput" autoComplete="off" value={cfClientId} onChange={event => setCfClientId(event.currentTarget.value)} placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.access" style={{width: '100%', fontSize: '13px', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
                </div>
                <div>
                    <label htmlFor="serverCfClientSecretInput" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '4px'}}>{t('server_cf_client_secret')}</label>
                    <input type="password" id="serverCfClientSecretInput" autoComplete="off" value={cfClientSecret} onChange={event => setCfClientSecret(event.currentTarget.value)} placeholder="••••••••" style={{width: '100%', fontSize: '13px', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
                </div>
            </details>
            <div id="serverConfigStatus" role="status" style={{display: status ? undefined : 'none', fontSize: '13px', padding: '10px 12px', borderRadius: '8px', marginBottom: '16px',
                background: status && statusColors[status.kind][0] || undefined, color: status && statusColors[status.kind][1] || undefined}}>{status?.text}</div>
            <div id="discoveredServersContainer" style={{marginBottom: '16px', display: servers === undefined ? 'none' : undefined}}>
                <span style={{display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px'}}>{t('server_connection_results')}</span>
                <div id="discoveredServersList" style={{display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '140px', overflowY: 'auto'}}>
                    {servers !== undefined && <ServerResults servers={servers} t={t} connect={(ip, detectedPort) => {
                        setHost(ip);
                        setPort(detectedPort);
                        void connect(true, ip, detectedPort);
                    }} />}
                </div>
            </div>
            <div style={{display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px'}}>
                <button className="btn btn-secondary" style={{fontSize: '12px', padding: '8px 12px'}} onClick={() => discover()}>{t('server_connection_detect')}</button>
                <div style={{display: 'flex', gap: '8px', marginLeft: 'auto'}}>
                    <button className="btn btn-secondary" style={{fontSize: '13px'}} onClick={() => connect(false)}>{t('server_connection_test')}</button>
                    <button className="btn btn-primary" style={{fontSize: '13px'}} onClick={() => connect(true)}>{t('btn_save')}</button>
                </div>
            </div>
            <div style={{marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-color)'}}>
                <button className="btn btn-secondary" style={{width: '100%', fontSize: '12.5px', padding: '9px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', borderStyle: 'dashed'}} onClick={() => server.enableDemoMode()}>{t('server_connection_demo')}</button>
                <button className="btn btn-secondary" style={{width: '100%', marginTop: '8px', fontSize: '12px', padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)'}} onClick={() => server.resetLocalAppData()}>{t('server_connection_forget')}</button>
                <PrivacyPolicyLink t={t} style={{display: 'block', textAlign: 'center', marginTop: '12px', fontSize: '12px'}} />
            </div>
        </div>
    </div>
    </>;
}
