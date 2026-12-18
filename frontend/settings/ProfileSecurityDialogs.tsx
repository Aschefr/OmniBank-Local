import {IconText} from '../layout/IconText';
import {ShortPinHint} from '../common/ShortPinHint';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {errorMessage} from '../banking/vault';
import {profileSecurity,type SecurityDialog} from './profileSecurity';
import type {profileSettings} from './profiles';

interface Props {
    settings:Pick<typeof profileSettings,'submitSavePin'|'submitRemovePin'|'submitDeleteProfile'>;
    t(key:string):string;
}
export function ProfileSecurityDialogs(props:Props) {
    const dialog = useSyncExternalStore(profileSecurity.subscribe,profileSecurity.get);
    return dialog && <SecurityForm key={dialog.kind+dialog.id} {...props} dialog={dialog}/>;
}
function SecurityForm({dialog,settings,t}:Props & {dialog:SecurityDialog}) {
    const [current,setCurrent] = useState('');
    const [next,setNext] = useState('');
    const [error,setError] = useState('');
    const [pending,setPending] = useState(false);
    const initial = useRef<HTMLInputElement | HTMLButtonElement | null>(null);
    useEffect(() => {
        const opener = document.activeElement;
        initial.current?.focus();
        return () => {if (opener instanceof HTMLElement && opener.isConnected) opener.focus();};
    },[]);
    const close = () => profileSecurity.show(null);
    async function submit(remove = false) {
        if (pending) return;
        if (dialog.kind === 'pin') {
            if (dialog.hasPin && !current.trim()) {setError(t('profiles_pin_current_needed'));return;}
            if (!remove && next.trim().length < 4) {setError(t('profiles_create_pin_invalid'));return;}
        }
        setPending(true);
        setError('');
        try {
            if (dialog.kind === 'delete') await settings.submitDeleteProfile(dialog.id);
            else if (remove) await settings.submitRemovePin(dialog.id,current.trim());
            else await settings.submitSavePin(dialog.id,current.trim(),next.trim());
            if (profileSecurity.get() === dialog) close();
        } catch (cause) {
            setError(errorMessage(cause) || t('title_error'));
        } finally {setPending(false);}
    }
    const deleting = dialog.kind === 'delete';
    const inputStyle = {width:'100%',fontSize:18,letterSpacing:4,textAlign:'center' as const,padding:8,borderRadius:8};
    const title = t(deleting ? 'profiles_delete' : dialog.hasPin ? 'profiles_pin_modify' : 'profiles_pin_configure');
    return <div id={deleting ? 'masterProfileDeleteModal' : 'masterProfilePinConfigModal'} role="dialog" aria-modal="true" aria-labelledby="profileSecurityTitle"
        className="modal-overlay" style={{display:'flex',background:'rgba(0,0,0,.4)',backdropFilter:'blur(4px)',zIndex:10005}}
        onKeyDown={event => {if (event.key === 'Escape' && !pending) {event.stopPropagation(); close();}}}>
        <form onSubmit={event => {event.preventDefault();void submit();}} style={{background:'var(--bg-surface)',border:'1px solid var(--border-color)',borderRadius:10,width:deleting?400:380,maxWidth:'94vw',padding:24,color:'var(--text-main)'}}>
            <h3 id="profileSecurityTitle"><IconText text={deleting ? '⚠️' : '🔒'}/> {title}</h3>
            {deleting ? <p id="masterProfileDeleteSub">{t('profiles_delete_with_name').replace('{name}',dialog.name)}</p> : <>
                {dialog.hasPin && <label style={{display:'block',marginBottom:14}}>{t('profiles_pin_current')}
                    <input ref={node => {initial.current=node;}} style={inputStyle} id="masterProfileCurrentPinInput" type="password" maxLength={10} value={current} onChange={event => setCurrent(event.currentTarget.value)}/></label>}
                <label style={{display:'block',marginBottom:14}}>{t('profiles_pin_new')}
                    <input ref={!dialog.hasPin ? node => {initial.current=node;} : undefined} style={inputStyle} id="masterProfileNewPinInput" type="password" maxLength={10} value={next} onChange={event => setNext(event.currentTarget.value)}/>
                    <ShortPinHint pin={next} t={t} id="masterProfileShortPinHint"/></label>
                <div style={{fontSize:12,background:'var(--bg-base)',padding:10,borderRadius:8}}>{t('pin_info_html').split(/(<strong>.*?<\/strong>|<br\s*\/?>)/gi).map((part,i) =>
                    part.startsWith('<strong>') ? <strong key={i}>{part.slice(8,-9)}</strong> : part.startsWith('<br') ? <br key={i}/> : part)}</div>
            </>}
            {error && <p role="alert" id="masterProfilePinConfigError" style={{color:'var(--danger)'}}>{error}</p>}
            <div style={{display:'flex',justifyContent:'flex-end',gap:10,marginTop:20}}>
                {!deleting && dialog.hasPin && <button id="masterProfileRemovePinBtn" className="btn btn-danger" disabled={pending} type="button" onClick={() => void submit(true)}>{t('profiles_pin_remove')}</button>}
                <button ref={deleting ? node => {initial.current=node;} : undefined} disabled={pending} type="button" className="btn btn-secondary" onClick={close}>{t('btn_cancel')}</button>
                <button disabled={pending} type="submit" className={deleting?'btn btn-danger':'btn btn-primary'}>{t(deleting?'btn_delete':'btn_save')}</button>
            </div>
        </form>
    </div>;
}
