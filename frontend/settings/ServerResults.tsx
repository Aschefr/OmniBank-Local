import type {FoundServer} from './serverConfig';

interface Props {servers:FoundServer[] | null;t(key:string):string;connect(ip:string,port:string):void}
export function ServerResults({servers,t,connect}:Props) {
    if (!servers?.length) return <div className="srv-empty">{t(servers ? 'server_discovery_empty' : 'server_discovery_searching')}</div>;
    return servers.map(s => <div key={s.ip+':'+s.port} className="srv-row" onClick={() => connect(s.ip,s.port)}>
        <span className="srv-dot" aria-hidden="true"/>
        <div className="srv-row-text"><div className="srv-row-name">{s.name}</div>
            <div className="srv-row-meta">{s.ip}:{s.port} · v{s.version}</div></div>
        <button type="button" className="btn btn-primary srv-connect" aria-label={t('server_discovery_connect')+' '+s.name}>{t('server_discovery_connect')}</button>
    </div>);
}
