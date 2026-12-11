import {useEffect, useRef, useState, useSyncExternalStore, type CSSProperties} from 'react';
import type {ShellActions} from '../layout/shellActions';
import {serverDialogSession, type FoundServer} from './serverConfig';
import {ServerResults} from './ServerResults';
import {LineIcon} from '../layout/LineIcon';

type Server = ShellActions['server'];
type Status = {kind: 'working' | 'error' | 'success' | 'empty'; text: string};
const statusIcons = {error: 'warning-circle', success: 'check-circle', empty: 'info'} as const;

export function OfflineDemoBanner({server, t = translate}: Pick<ShellActions, 'server'> & {t?: Translate}) {
    const demo = useSyncExternalStore(serverDialogSession.subscribe, server.isDemoMode);
    if (!demo) return null;
    return <div id="omniDemoModeBanner" style={{background:'linear-gradient(90deg,var(--accent-hover),#0ea5e9)',color:'#fff',fontSize:12,fontWeight:600,padding:'6px 14px',display:'flex',alignItems:'center',justifyContent:'center',gap:12,zIndex:9999,position:'relative'}}>
        <span><LineIcon name="sparkle"/> <span data-i18n="server_offline_demo">{t('server_offline_demo')}</span></span>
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
        // La liste des serveurs trouvés se suffit : pas de message en double au-dessus
        setStatus(found.length ? null : {kind: 'empty', text: t('server_connection_none')});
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

    return <div id="serverConfigModal" onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); server.closeModal(); } }} role="dialog" aria-modal="true" aria-labelledby="serverConfigTitle" className="modal-overlay srv-overlay">
        <div className="modal srv-modal">
            <div className="modal-header">
                <div className="modal-header-info">
                    <h3 id="serverConfigTitle" className="modal-header-title">{t('server_connection_title')}</h3>
                    <div className="modal-header-desc">{t('server_connection_help')}</div>
                </div>
                <button type="button" className="modal-close-btn" aria-label={t('btn_close')} onClick={() => server.closeModal()}>✕</button>
            </div>
            <div className="srv-body">
                <div className="srv-field">
                    <label htmlFor="serverHostInput">{t('server_connection_host')}</label>
                    <input ref={hostInput} type="text" id="serverHostInput" value={host} onChange={event => setHost(event.currentTarget.value)} placeholder={t('server_connection_placeholder')} />
                </div>
                <div className="srv-field">
                    <label htmlFor="serverPortInput">{t('server_connection_port')}</label>
                    <input type="number" id="serverPortInput" placeholder="8434" value={port} onChange={event => setPort(event.currentTarget.value)} />
                </div>
                <details className="srv-cf" open={hasCf || undefined}>
                    <summary><LineIcon name="caret-right" size={14} />{t('server_cf_access_title')}</summary>
                    <p>{t('server_cf_access_desc')}</p>
                    <div className="srv-field">
                        <label htmlFor="serverCfClientIdInput">{t('server_cf_client_id')}</label>
                        <input type="text" id="serverCfClientIdInput" autoComplete="off" value={cfClientId} onChange={event => setCfClientId(event.currentTarget.value)} placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.access" />
                    </div>
                    <div className="srv-field">
                        <label htmlFor="serverCfClientSecretInput">{t('server_cf_client_secret')}</label>
                        <input type="password" id="serverCfClientSecretInput" autoComplete="off" value={cfClientSecret} onChange={event => setCfClientSecret(event.currentTarget.value)} placeholder="••••••••" />
                    </div>
                </details>
                <button type="button" className="btn btn-secondary srv-detect" onClick={() => discover()}><LineIcon name="magnifying-glass" size={16} />{t('server_connection_detect')}</button>
                <div id="serverConfigStatus" role="status" className={'srv-status' + (status ? ' is-' + status.kind : '')} hidden={!status}>
                    {status && (status.kind === 'working' ? <span className="sxr-spin" aria-hidden="true" /> : <LineIcon name={statusIcons[status.kind]} size={16} />)}
                    <span>{status?.text}</span>
                </div>
                <div id="discoveredServersContainer" className="srv-found" hidden={servers === undefined}>
                    <span className="srv-found-title">{t('server_connection_results')}</span>
                    <div id="discoveredServersList" className="srv-list">
                        {servers !== undefined && <ServerResults servers={servers} t={t} connect={(ip, detectedPort) => {
                            setHost(ip);
                            setPort(detectedPort);
                            void connect(true, ip, detectedPort);
                        }} />}
                    </div>
                </div>
                <div className="srv-more">
                    <button type="button" className="btn btn-secondary srv-demo" onClick={() => server.enableDemoMode()}><LineIcon name="sparkle" size={16} />{t('server_connection_demo')}</button>
                    <button type="button" className="btn srv-forget" onClick={() => server.resetLocalAppData()}><LineIcon name="trash" size={16} />{t('server_connection_forget')}</button>
                    <PrivacyPolicyLink t={t} style={{display: 'block', textAlign: 'center', marginTop: '4px', fontSize: '12.5px'}} />
                </div>
            </div>
            <div className="modal-footer-pinned">
                <button type="button" className="btn btn-secondary" onClick={() => connect(false)}>{t('server_connection_test')}</button>
                <button type="button" className="btn btn-primary" onClick={() => connect(true)}>{t('btn_save')}</button>
            </div>
        </div>
    </div>;
}
