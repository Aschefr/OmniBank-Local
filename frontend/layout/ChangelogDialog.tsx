import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {changelogRequest, loadChangelog, releaseNoteHtml, type Changelog} from './changelog';
import {LegacyImageNotice, loadLegacyImage} from './LegacyImageNotice';
import {LineIcon} from './LineIcon';

interface OpenRequest {version?:string; lang:string}
const modalStyle = {
    maxWidth:600, maxHeight:'80vh', borderRadius:10, boxShadow:'0 25px 60px -12px rgba(0,0,0,0.6)',
    padding:0, overflow:'hidden', display:'flex', flexDirection:'column',
} as const;
const dateOptions = {year:'numeric', month:'long', day:'numeric'} as const;
const translate = (key:string, fallback:string) => window.i18n?.t(key) || fallback;

function ReleaseNotes({notes}: {notes:string}) {
    return <div className="changelog-content" style={{fontSize:14,lineHeight:1.8}}
        dangerouslySetInnerHTML={{__html:releaseNoteHtml(notes)}}/>;
}

function ChangelogBody({data}: {data:Changelog}) {
    if (data.history?.length) return <div style={{paddingRight:8}}>
        {data.history.map((release, index) => <div key={release.version} style={{
            marginBottom:24, paddingBottom:20, borderBottom:'1px solid var(--border-color)',
            ...(index === 0 && {background:'rgba(var(--accent-rgb),  0.02)', padding:16, borderRadius:8, border:'1px solid rgba(var(--accent-rgb),  0.15)'}),
        }}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8,marginBottom:12}}>
                <div style={{display:'flex',alignItems:'center'}}>
                    <h4 style={{margin:0,fontSize:15,fontWeight:700,color:'var(--text-main)'}}>{release.version === 'Unreleased'
                        ? translate('changelog_unreleased','Prochaine version') : 'Version ' + release.version}</h4>
                    {index === 0 && <span style={{background:'rgba(var(--accent-rgb),  0.1)',color:'var(--accent)',border:'1px solid rgba(var(--accent-rgb),  0.2)',fontSize:11,padding:'2px 8px',borderRadius:6,fontWeight:'bold',marginLeft:10}}>
                        {translate('changelog_latest','Dernière version')}
                    </span>}
                </div>
                <span style={{fontSize:12,color:'var(--text-muted)',fontWeight:500}}>
                    {release.date ? new Date(release.date).toLocaleDateString(undefined,dateOptions) : ''}
                </span>
            </div>
            <ReleaseNotes notes={release.notes}/>
        </div>)}
    </div>;
    if (data.notes) return <ReleaseNotes notes={data.notes}/>;
    return <p style={{color:'var(--text-muted)',textAlign:'center',padding:20}}>
        {translate('changelog_no_notes','Aucune note de version disponible.')}
    </p>;
}

export function ChangelogDialog({load = loadChangelog, loadLegacy = loadLegacyImage}: {load?:typeof loadChangelog; loadLegacy?:() => Promise<boolean>}) {
    const [request,setRequest] = useState<OpenRequest | null>(null);
    const [data,setData] = useState<Changelog | null>(null);
    const title = useRef<HTMLHeadingElement>(null);
    const open = request !== null;

    useLayoutEffect(() => {
        const receive = (event: Event) => {
            const {version} = (event as CustomEvent<{version?:string | null}>).detail;
            setData(null);
            setRequest(version === null ? null : {version, lang:window.i18n?.currentLang || 'en'});
        };
        document.addEventListener(changelogRequest,receive);
        return () => document.removeEventListener(changelogRequest,receive);
    }, []);

    useLayoutEffect(() => {
        if (!open) return;
        const opener = document.activeElement;
        title.current?.focus();
        return () => {
            if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
        };
    }, [open]);

    useEffect(() => {
        if (!request) return;
        let active = true;
        void load(request.version,request.lang).then(value => {
            if (active) setData(value);
        }, error => {
            if (!active) return;
            console.warn('[changelog] Échec du chargement',error);
            setData({});
        });
        return () => { active = false; };
    }, [request,load]);

    if (!open) return null;
    const close = () => setRequest(null);
    const closeLabel = translate('changelog_close','Fermer');
    return <div id="changelogModal" className="modal-overlay" style={{display:'flex',zIndex:10002}}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="changelogTitle" style={modalStyle}
            onKeyDown={event => {
                if (event.key === 'Escape') {
                    event.stopPropagation();
                    close();
                }
            }}>
            <div style={{padding:'24px 28px 16px',borderBottom:'1px solid var(--border-color)',background:'var(--bg-surface)',flexShrink:0}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',width:'100%'}}>
                    <div style={{display:'flex',alignItems:'center',gap:12}}>
                        <div className="changelog-badge" style={{width:40,height:40,borderRadius:8,background:'rgba(var(--accent-rgb), 0.14)',color:'var(--accent)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20}}><LineIcon name="sparkle" size={20}/></div>
                        <div>
                            <h3 ref={title} tabIndex={-1} id="changelogTitle" style={{margin:0,fontSize:17,fontWeight:700,letterSpacing:'-0.3px'}}>
                                {translate('changelog_title','Nouveautés')}
                            </h3>
                            <span id="changelogVersion" style={{fontSize:12,color:'var(--text-muted)'}}>
                                {data && `v${request.version || data.version || '?'}`}
                            </span>
                        </div>
                    </div>
                    <button type="button" className="changelog-dismiss" aria-label={closeLabel} onClick={close}>✕</button>
                </div>
            </div>
            <div id="changelogBody" aria-busy={!data} style={{padding:'24px 28px',overflowY:'auto',flex:1,fontSize:14,lineHeight:1.7,color:'var(--text-color)'}}>
                {data ? <><LegacyImageNotice load={loadLegacy}/><ChangelogBody data={data}/></> : <div style={{textAlign:'center',padding:20,color:'var(--text-muted)'}}>
                    <div className="loading-spinner" style={{margin:'0 auto 10px'}}/>
                </div>}
            </div>
            <div style={{padding:'14px 28px',borderTop:'1px solid var(--border-color)',background:'var(--bg-surface)',flexShrink:0,display:'flex',justifyContent:'flex-end'}}>
                <button type="button" className="btn btn-primary" onClick={close} style={{borderRadius:8,padding:'8px 24px',fontWeight:600,fontSize:13}}>
                    {closeLabel}
                </button>
            </div>
        </div>
    </div>;
}
