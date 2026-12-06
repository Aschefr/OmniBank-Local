import type {FoundServer} from './serverConfig';

interface Props {servers:FoundServer[] | null;t(key:string):string;connect(ip:string,port:string):void}
export function ServerResults({servers,t,connect}:Props) {
    if (!servers?.length) return <div style={{fontSize:12,color:'var(--text-muted)',padding:8}}>{t(servers ? 'server_discovery_empty' : 'server_discovery_searching')}</div>;
    return servers.map(s => <div key={s.ip+':'+s.port} style={{display:'flex',justifyContent:'space-between',alignItems:'center',background:'var(--bg-base)',padding:'8px 12px',borderRadius:8,border:'1px solid var(--border-color)',cursor:'pointer'}}
        onClick={() => connect(s.ip,s.port)}>
        <div><div style={{fontWeight:700,fontSize:13,color:'var(--text-main)'}}>🟢 {s.name} ({s.ip}:{s.port})</div>
            <div style={{fontSize:11,color:'var(--text-muted)'}}>Sesterix v{s.version}</div></div>
        <button className="btn btn-primary" style={{fontSize:11,padding:'4px 10px'}} aria-label={t('server_discovery_connect')+' '+s.name}>{t('server_discovery_connect')}</button>
    </div>);
}
