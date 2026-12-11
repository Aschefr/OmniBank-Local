import {LineIcon} from '../layout/LineIcon';
import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {sessionLock,type LockRequest} from './sessionLock';
import {useSessionIdleLock} from './useSessionIdleLock';
import {LockProfiles} from './LockProfiles';
import {errorMessage} from '../banking/vault';
import type {ShellActions} from '../layout/shellActions';

export function LockScreen({app}: Pick<ShellActions, 'app'>) {
    const {idleMinutes,lock,revision} = useSyncExternalStore(sessionLock.subscribe,sessionLock.snapshot);
    const onIdle = useCallback(() => app.showLockScreen(),[app]);
    useSessionIdleLock(lock ? 0 : idleMinutes*60000,onIdle);
    return <SessionLockForm key={revision} request={lock} t={key=>window.i18n?.t(key) ?? key}
        activate={(id,pin) => app.switchProfile(id,pin)} recover={(id,code,pin)=>app.recoverLockPin(id,code,pin)}/>;
}

interface Props {
    request:LockRequest | null;t(key:string):string;
    activate(id:string,pin:string | null):Promise<void>;
    recover(id:string,code:string,pin:string):Promise<void>;
}
export function SessionLockForm({request,t,activate,recover}:Props) {
    const [target,setTarget] = useState(request?.target);
    const [recovery,setRecovery] = useState(false);
    const [pin,setPin] = useState('');
    const [code,setCode] = useState('');
    const [newPin,setNewPin] = useState('');
    const [error,setError] = useState('');
    const [busy,setBusy] = useState(false);
    const pinInput = useRef<HTMLInputElement>(null);
    const codeInput = useRef<HTMLInputElement>(null);
    const profile = request?.profiles.find(item => item.id === target);
    useEffect(() => {if (recovery) codeInput.current?.focus(); else if (target) pinInput.current?.focus();},[target,recovery]);

    async function submit(id:string,credential:string | null) {
        if (busy) return;
        setError('');setBusy(true);
        try {await activate(id,credential);}
        catch (err) {setError(errorMessage(err) || t('profiles_pin_wrong'));}
        finally {setBusy(false);}
    }
    function choose(id:string) {
        if (busy) return;
        setError('');setPin('');setRecovery(false);setTarget(id);
        if (!request?.profiles.find(item => item.id === id)?.has_pin) void submit(id,null);
        else pinInput.current?.focus();
    }
    async function resetPin() {
        if (!target || !code.trim() || busy) return;
        setBusy(true);setError('');
        try {await recover(target,code,newPin.trim());}
        catch (err) {setError(errorMessage(err) || t('session_recovery_invalid'));}
        finally {setBusy(false);}
    }
    return <>
        <div id="appLockScreen" aria-busy={busy} style={{display: request ? 'flex' : 'none', position: 'fixed', top: '0', left: '0', width: '100vw', height: '100vh', background: 'var(--bg-base)', zIndex: '99999', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(10px)'}}>
        <div style={{textAlign: 'center', maxWidth: '440px', width: '100%', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '32px 24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', color: 'var(--text-main)'}}>
            <div id="lockScreenIcon" style={{fontSize: '42px', marginBottom: '12px'}}>{request?.picker ? <LineIcon name="users"/> : <LineIcon name="lock-simple"/>}</div>
            <h2 style={{fontSize: '24px', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 6px 0'}}>Sesterix</h2>
            <p id="lockScreenHint" style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 24px 0'}}>{t(request?.picker ? 'profiles_picker_hint' : 'session_lock_hint')}</p>
            <div id="lockScreenProfilesList" style={{display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', maxHeight: '300px', overflowY: 'auto', textAlign: 'left'}}>
                {request && <LockProfiles profiles={request.profiles} activeId={request.picker ? undefined : request.activeId}
                    activeLabel={t('profiles_active')} protectedLabel={t('profiles_protected')} openLabel={t('profiles_open_access')} select={choose}/>}
            </div>
            <div id="lockScreenPinForm" style={{display: profile?.has_pin && !recovery ? 'block' : 'none', marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '16px'}}>
                <p id="lockScreenSelectedProfileName" style={{fontWeight: '700', fontSize: '14px', marginBottom: '10px', color: 'var(--text-main)'}}>{t('session_unlock_profile').replace('{profile}',profile?.name || '')}</p>
                <input type="password" id="lockScreenPinInput" ref={pinInput} value={pin} onChange={e => setPin(e.currentTarget.value)} maxLength={10} placeholder={t('profiles_pin_enter')} style={{width: '100%', fontSize: '20px', letterSpacing: '6px', textAlign: 'center', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', marginBottom: '12px'}} onKeyDown={event => { if (event.key === 'Enter') target && void submit(target,pin.trim()); }} />
                <div style={{display: 'flex', gap: '10px'}}>
                    <button disabled={busy} className="btn btn-secondary" style={{flex: '1'}} onClick={() => {setTarget(undefined);setPin('');setError('');}}>{t('btn_back')}</button>
                    <button disabled={busy} className="btn btn-primary" style={{flex: '1'}} onClick={() => target && void submit(target,pin.trim())}>{t('session_unlock')}</button>
                </div>
                <button disabled={busy} type="button" style={{marginTop: '12px', background: 'none', border: 'none', color: 'var(--accent)', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline'}} onClick={() => {setError('');setCode('');setNewPin('');setRecovery(true);}}>{t('session_forgot_pin')}</button>
            </div>
            <div id="lockScreenRecoverForm" style={{display: recovery ? 'block' : 'none', marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '16px', textAlign: 'left'}}>
                <p style={{fontWeight: '700', fontSize: '14px', margin: '0 0 6px 0', color: 'var(--text-main)'}}>{t('session_reset_pin')}</p>
                <p style={{fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 12px 0'}}>{t('session_recovery_hint')}</p>
                <input type="text" id="lockScreenRecoveryCode" ref={codeInput} value={code} onChange={e => setCode(e.currentTarget.value)} autoComplete="off" spellCheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" style={{width: '100%', fontFamily: 'monospace', fontSize: '16px', textAlign: 'center', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', marginBottom: '10px'}} />
                <input type="password" id="lockScreenRecoverNewPin" value={newPin} onChange={e => setNewPin(e.currentTarget.value)} maxLength={10} placeholder={t('session_new_pin_hint')} style={{width: '100%', fontSize: '14px', textAlign: 'center', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', marginBottom: '12px'}} onKeyDown={event => { if (event.key === 'Enter') void resetPin(); }} />
                <div style={{display: 'flex', gap: '10px'}}>
                    <button disabled={busy} className="btn btn-secondary" style={{flex: '1'}} onClick={() => {setRecovery(false);setError('');setPin('');}}>{t('btn_back')}</button>
                    <button disabled={busy} className="btn btn-primary" style={{flex: '1'}} onClick={() => void resetPin()}>{t('session_reset')}</button>
                </div>
                <p style={{fontSize: '11px', color: 'var(--text-muted)', margin: '12px 0 0 0'}}>{t('session_recovery_command')} <code>python -m app.reset_pin</code> (Docker · <code>docker exec -it &lt;conteneur&gt; python -m app.reset_pin</code>).</p>
            </div>
            <div id="lockScreenError" role="alert" style={{display: error ? 'block' : 'none', color: 'var(--danger)', fontSize: '12px', background: 'color-mix(in srgb, var(--danger) 10%, transparent)', padding: '8px 12px', borderRadius: '6px', marginTop: '12px'}}>{error}</div>
        </div>
    </div>
    </>;
}
