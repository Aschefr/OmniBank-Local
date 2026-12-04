import {useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {cleanupTools,CleanupDialog,type CleanupTool,type CleanupOverview} from './CleanupTools';
import {CleanupStatus} from './CleanupDetails';
import {dataCleanup} from './dataCleanup';
import {loadCleanupView} from './cleanupViews';

export function CleanupBadge() {
    const {count}=useSyncExternalStore(dataCleanup.subscribe,dataCleanup.get);
    return <span id="cleanupModalTriggerBadge" className="cleanup-badge cleanup-badge-warning" style={{display:count?'inline-block':'none'}}>{count || ''}</span>;
}
function ToolPreview({tool}:{tool:CleanupTool}) {
    const [detail,setDetail]=useState<ReactNode>();
    useEffect(() => {
        let alive=true;
        loadCleanupView(tool,dataCleanup).then(next => {if (alive) setDetail(next);})
            .catch(cause => {if (alive) setDetail(<CleanupStatus error={cause instanceof Error ? cause.message : String(cause)}/>);});
        return () => {alive=false;};
    },[tool]);
    return detail ?? <CleanupStatus/>;
}
export function CleanupWorkspace() {
    const request=useSyncExternalStore(dataCleanup.subscribe,dataCleanup.get);
    const [overview,setOverview]=useState<{revision:number;data:CleanupOverview} | null>(null);
    const [tool,setTool]=useState<CleanupTool>('abandoned_recurrences');
    const [error,setError]=useState<string | null>(null);
    const selected=useRef(tool);
    const open=request.visible;
    useEffect(() => {
        if (!open) return;
        let alive=true;
        setOverview(null);setError(null);
        dataCleanup.overview().then(result => {
            if (!alive) return;
            const current=request.requestedTool ?? selected.current;
            selected.current=request.requestedTool || (result.tools[current]?.count ? current : cleanupTools.find(item => result.tools[item.id]?.count)?.id ?? current);
            setTool(selected.current);setOverview({revision:request.revision,data:result});dataCleanup.updateCount(result.total_anomalies);
        }).catch(cause => {if (alive) setError(cause instanceof Error ? cause.message : String(cause));});
        return () => {alive=false;};
    },[open,request.revision,request.requestedTool]);
    const data = overview?.revision === request.revision ? overview.data : null;
    return open && <CleanupDialog active={tool} visible overview={data} error={error} rescan={dataCleanup.rescan} close={dataCleanup.close}
        select={id => {selected.current=id;setTool(id);}}>{data ? <ToolPreview key={tool+request.revision} tool={tool}/> : <CleanupStatus/>}</CleanupDialog>;
}
