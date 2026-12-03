import {useSyncExternalStore} from 'react';
import {chatActivity} from './activity';

type Props = {t(key:string):string};
function CompressionSpinner({gap}:{gap:number}) {
    return <span aria-hidden="true" style={{display:'inline-block',width:10,height:10,border:'2px solid #f59e0b',
        borderTopColor:'transparent',borderRadius:'50%',animation:'spin 0.8s linear infinite',verticalAlign:'middle',marginRight:gap}}/>;
}

export function CompressionBanner({t}:Props) {
    const {compressing} = useSyncExternalStore(chatActivity.subscribe,chatActivity.snapshot);
    return (
        <div id="chatTimelineIndicator" style={{ display: compressing ? 'flex' : 'none', alignSelf: 'center', width: '90%', maxWidth: '680px', padding: '8px 16px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '10px', fontSize: '12px', color: '#f59e0b', margin: '0 auto 8px' }}>
            <CompressionSpinner gap={8}/>
            <span id="chatTimelineIndicatorText">{t('chat_compressing_in_progress')}</span>
        </div>
    );
}

export function TokenStatus({t}:Props) {
    const {compressing,usage} = useSyncExternalStore(chatActivity.subscribe,chatActivity.snapshot);
    const percent = usage?.limit ? Math.min(100, Math.round(usage.used/usage.limit*100)) : 0;
    const color = percent >= 90 ? '#ef4444' : percent >= 70 ? '#f59e0b' : '#10b981';
    const label = usage && t('chat_context_tokens').replace('{used}',usage.used.toLocaleString())
        .replace('{limit}',usage.limit.toLocaleString()).replace('{percent}',String(percent));
    const hint = usage ? t('chat_context_tokens_hint').replace('{limit}',usage.limit.toLocaleString())
        .replace('{num_ctx}',(usage.num_ctx || usage.limit).toLocaleString()) : undefined;
    return <>
        <div id="chatCompressionStatus" style={{ display: compressing ? 'block' : 'none', fontSize: '11px', textAlign: 'right', fontWeight: '500', color: '#f59e0b' }}>
            <CompressionSpinner gap={4}/>
            <span id="chatCompressionStatusText">{t('chat_compressing_in_progress')}</span>
        </div>

        <div id="chatTokenIndicator" title={hint} style={{display:compressing ? 'none' : undefined,color, fontSize: '11px', textAlign: 'right', fontWeight: '500', transition: 'color 0.3s ease' }}>
            {label}
        </div>
    </>;
}
