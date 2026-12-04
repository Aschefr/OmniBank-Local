import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import en from '../../static/i18n/en.json';
import fr from '../../static/i18n/fr.json';
import {StartupState,startupState} from './startupState';

interface StartupApp {init():Promise<void>;showChangelog():void}
export function StartupPresentation({app,state=startupState}:{app:StartupApp;state?:StartupState}) {
    const {revealed,notesPending}=useSyncExternalStore(state.subscribe,state.snapshot);
    const [gone,setGone]=useState(false);
    const switching=useRef(Boolean(sessionStorage.getItem('omni_switching_profile')));
    const labels=localStorage.getItem('site_lang')==='en' ? en : fr;

    useEffect(()=>{
        const lifecycle=new AbortController();
        const begin=()=>{
            if(lifecycle.signal.aborted || state.started) return;
            state.started=true;
            void app.init();
        };
        if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',begin,{once:true,signal:lifecycle.signal});
        else queueMicrotask(begin);
        return ()=>lifecycle.abort();
    },[app,state]);
    useEffect(()=>{
        if(revealed) {
            sessionStorage.removeItem('omni_switching_profile');
            const fade=window.setTimeout(()=>setGone(true),300);
            return ()=>window.clearTimeout(fade);
        }
        const safety=window.setTimeout(state.reveal,5000);
        return ()=>window.clearTimeout(safety);
    },[revealed,state]);
    useEffect(()=>{
        if(!notesPending) return;
        const timer=window.setTimeout(()=>{state.consumeNotes();app.showChangelog();},1500);
        return ()=>window.clearTimeout(timer);
    },[notesPending,app,state]);

    const title=switching.current ? 'loader_switching_profile_title' : 'loader_initial_title';
    const sub=switching.current ? 'loader_switching_profile_sub' : 'loader_initial_sub';
    return <>
        <style>{'body > #appInitLoader{display:none!important}'}</style>
        <div id="appInitLoader" role="status" aria-live="polite" style={{display:gone?'none':'flex',opacity:revealed?0:1,
            position:'fixed',inset:0,background:'var(--bg-base, #0b1120)',zIndex:99999,flexDirection:'column',alignItems:'center',justifyContent:'center',transition:'opacity 0.3s ease'}}>
            <div aria-hidden="true" style={{fontSize:42,marginBottom:16,animation:'pulse 1.5s infinite ease-in-out'}}>💼</div>
            <div id="appInitLoaderTitle" style={{fontFamily:"'Inter',sans-serif",fontSize:18,fontWeight:700,color:'var(--text-main, #f8fafc)',marginBottom:8}}>{labels[title]}</div>
            <div id="appInitLoaderSub" style={{fontFamily:"'Inter',sans-serif",fontSize:13,color:'var(--text-muted, #94a3b8)',maxWidth:340,textAlign:'center'}}>{labels[sub]}</div>
            <div className="import-spinner" aria-hidden="true" style={{marginTop:22,width:34,height:34,borderWidth:3}}/>
        </div>
    </>;
}
