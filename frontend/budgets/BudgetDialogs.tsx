import {useEffect,useRef,useState,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {BudgetIcon} from './BudgetIcon';
import {CommittedInput} from '../CommittedInput';
import {t,tp} from './labels';
import type {Envelope} from './render';

function mountDialog(content:(close:()=>void)=>ReactNode) {
    const host=document.createElement('div');
    document.body.appendChild(host);
    const root=createRoot(host);
    const close=()=>{
        if (!host.isConnected) return;
        root.unmount();
        host.remove();
    };
    flushSync(()=>root.render(content(close)));
    return close;
}

function Frame({id,title,className,close,children}:{id:string;title:string;className:string;close():void;children:ReactNode}) {
    const button=useRef<HTMLButtonElement>(null);
    useEffect(()=>{
        const previous=document.activeElement;
        button.current?.focus();
        const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape') close();};
        document.addEventListener('keydown',onKey);
        return ()=>{
            document.removeEventListener('keydown',onKey);
            if(previous instanceof HTMLElement && previous.isConnected) previous.focus();
        };
    },[close]);
    return <div id={id+'Modal'} className="bv-modal-overlay" style={{display:'flex'}} onClick={e=>{if(e.target===e.currentTarget) close();}}>
        <div className={'bv-modal-panel '+className} role="dialog" aria-modal="true" aria-labelledby={id+'Title'}>
            <div className="bv-modal-header"><h3 id={id+'Title'}>{title}</h3>
                <button ref={button} type="button" className="bv-icon-btn" data-close="" aria-label={t('btn_close')} onClick={close}><BudgetIcon name="close" size={18}/></button></div>
            {children}
        </div></div>;
}

type Group=[string,string,Envelope[]];
type Confirm=(ids:number[],button:HTMLButtonElement,close:()=>void)=>void;
export function BulkDialog({groups,close,confirm}:{groups:Group[];close():void;confirm:Confirm}) {
    const [selected,setSelected]=useState<string[]>([]);
    const ids=groups.filter(([key])=>selected.includes(key)).flatMap(([, ,items])=>items.map(item=>item.id));
    const all=useRef<HTMLInputElement>(null);
    useEffect(()=>{if(all.current) all.current.indeterminate=selected.length>0 && selected.length<groups.length;},[selected,groups]);
    return <Frame id="bvBulk" title={t('bv_bulk_title')} className="bv-bulk" close={close}>
        {groups.length ? <><p className="bv-bulk-hint">{t('bv_bulk_hint')}</p><div className="bv-bulk-list">
            <label className="bv-bulk-row bv-bulk-all"><input id="bvBulkAll" type="checkbox" ref={all} checked={selected.length===groups.length}
                onChange={e=>setSelected(e.target.checked ? groups.map(([key])=>key) : [])}/>
                <span className="bv-bulk-text"><strong>{t('bv_bulk_all')}</strong></span>
                <span className="bv-fold-count">{groups.reduce((sum,[,,items])=>sum+items.length,0)}</span></label>
            {groups.map(([key,label,items])=><label key={key} className="bv-bulk-row">
                <input type="checkbox" data-group={key} checked={selected.includes(key)} onChange={e=>setSelected(e.target.checked ? [...selected,key] : selected.filter(item=>item!==key))}/>
                <span className="bv-bulk-text"><strong>{label}</strong><span>{items.slice(0,3).map(item=>item.name).join(', ')}{items.length>3 && ' +'+(items.length-3)}</span></span>
                <span className="bv-fold-count">{items.length}</span></label>)}</div>
            <p id="bvBulkWarn" className="bv-bulk-warn" hidden={!selected.includes('savings')}><BudgetIcon name="alert" size={14}/><span>{t('bv_bulk_savings_warn')}</span></p></> :
            <p className="bv-bulk-hint">{t('budget_no_active')}</p>}
        <div className="bv-modal-footer"><button type="button" className="btn btn-secondary" data-close="" onClick={close}>{t('budget_btn_cancel')}</button>
            {!!groups.length && <button type="button" id="bvBulkConfirm" className="btn btn-danger" disabled={!ids.length} onClick={e=>confirm(ids,e.currentTarget,close)}>
                {ids.length ? tp(ids.length===1 ? 'bv_bulk_btn_one' : 'bv_bulk_btn_many',{count:ids.length}) : t('bv_bulk_btn_none')}</button>}</div></Frame>;
}
let closeBulk:(()=>void)|undefined;
export function openBulkDialog(groups:Group[],confirm:Confirm) {
    closeBulk?.();
    closeBulk=mountDialog(close=><BulkDialog groups={groups} confirm={confirm} close={close}/>);
}

interface Names {items:{key:string;label:string}[];labels:Record<string,string>}
interface Preferences {
    org:boolean;envs:Envelope[];pinned:number[];periods:Record<string,string>;sidebarTotals:boolean;excludeFixed:boolean;
    names():Names;pin(id:number):void;save(key:string,checked:boolean):void;rename(key:string,value:string):void;
}
export function PreferencesDialog({prefs,close}:{prefs:Preferences;close():void}) {
    const [names,setNames]=useState(prefs.names);
    useEffect(()=>{
        const refresh=()=>setNames(prefs.names());
        document.addEventListener('budget-sidebar-items-changed',refresh);
        return ()=>document.removeEventListener('budget-sidebar-items-changed',refresh);
    },[prefs]);
    return <Frame id="bvPrefs" title={t('bv_prefs_title')} className="bv-prefs" close={close}>
        <section className="bv-pref-group"><h4>{t('bv_prefs_sidebar')}</h4><p className="bv-pref-hint">{t('bv_prefs_pin_hint')}</p>
            <div className="bv-pref-envs">{prefs.envs.length ? prefs.envs.map(b=><label key={b.id} className="bv-pref-env">
                <input type="checkbox" defaultChecked={prefs.pinned.includes(b.id)} onChange={()=>prefs.pin(b.id)}/>
                <span className="bv-pref-env-name">{b.name}</span><span className="bv-pref-env-period">{prefs.periods[b.period || 'monthly']}</span></label>) :
                <p className="bv-pref-hint">{t('bv_prefs_no_env')}</p>}</div>
            <label className="bv-switch bv-pref-switch"><input type="checkbox" defaultChecked={prefs.sidebarTotals} onChange={e=>prefs.save('budget_sidebar_totals',e.target.checked)}/>
                <span>{t('bv_prefs_show_totals')}</span></label></section>
        <section className="bv-pref-group" id="bvPrefsNames"><h4>{t('bv_prefs_names')}</h4>
            <p className="bv-pref-hint">{t(names.items.length ? 'bv_prefs_names_hint' : 'bv_prefs_names_empty')}</p>
            {!!names.items.length && <div className="bv-pref-names">{names.items.map(item=><label key={item.key} className="bv-pref-name">
                <span className="bv-pref-name-default">{item.label}</span>
                <CommittedInput type="text" className="inline-input" maxLength={40} value={names.labels[item.key] || ''} placeholder={item.label}
                    aria-label={tp('bv_prefs_name_for',{name:item.label})} data-label-key={item.key} onCommit={value=>{prefs.rename(item.key,value);}}/></label>)}</div>}</section>
        {!prefs.org && <section className="bv-pref-group"><h4>{t('bv_prefs_totals')}</h4>
            <label className="bv-switch bv-pref-switch"><input type="checkbox" defaultChecked={prefs.excludeFixed} onChange={e=>prefs.save('budget_totals_exclude_fixed',e.target.checked)}/>
                <span>{t('bv_prefs_exclude_fixed')}</span></label><p className="bv-pref-hint">{t('bv_prefs_exclude_fixed_hint')}</p></section>}
        <div className="bv-modal-footer"><button type="button" className="btn btn-secondary" data-close="" onClick={close}>{t('btn_close')}</button></div></Frame>;
}
let closePrefs:(()=>void)|undefined;
export function openPreferences(prefs:Preferences) {
    closePrefs?.();
    closePrefs=mountDialog(close=><PreferencesDialog close={close} prefs={prefs}/>);
}
