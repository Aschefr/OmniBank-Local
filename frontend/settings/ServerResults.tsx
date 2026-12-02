import {renderContainer} from '../containerRoot';

export interface FoundServer {ip:string;port:string;name:string;version:string}
interface Props {servers:FoundServer[] | null;t(key:string):string;connect(ip:string,port:string):void}
export function ServerResults({servers,t,connect}:Props) {
    if (!servers?.length) return <div style={{fontSize:12,color:'var(--text-muted)',padding:8}}>{t(servers ? 'server_discovery_empty' : 'server_discovery_searching')}</div>;
    return servers.map(s => <div key={s.ip+':'+s.port} style={{display:'flex',justifyContent:'space-between',alignItems:'center',background:'var(--bg-base)',padding:'8px 12px',borderRadius:8,border:'1px solid var(--border-color)',cursor:'pointer'}}
        onClick={() => connect(s.ip,s.port)}>
        <div><div style={{fontWeight:700,fontSize:13,color:'var(--text-main)'}}>🟢 {s.name} ({s.ip}:{s.port})</div>
            <div style={{fontSize:11,color:'var(--text-muted)'}}>OmniBank v{s.version}</div></div>
        <button className="btn btn-primary" style={{fontSize:11,padding:'4px 10px'}} aria-label={t('server_discovery_connect')+' '+s.name}>{t('server_discovery_connect')}</button>
    </div>);
}
export function renderServerResults(host:HTMLElement,props:Props) {renderContainer(host,<ServerResults {...props}/>);}
export function renderOfflineDemo(host:HTMLElement,t:(key:string)=>string,connect:()=>void) {
    renderContainer(host,<><span>✨ {t('server_offline_demo')}</span>
        <button onClick={connect} style={{background:'rgba(255,255,255,0.2)',border:'1px solid rgba(255,255,255,0.4)',color:'#fff',borderRadius:6,padding:'2px 8px',fontSize:11,fontWeight:700,cursor:'pointer'}}>{t('server_offline_connect')}</button></>);
}
