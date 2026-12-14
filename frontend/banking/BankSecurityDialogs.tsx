import {LineIcon} from '../layout/LineIcon';
import {createRef,useEffect,useImperativeHandle,useRef,useState,type FormEvent} from 'react';
import {useBankDialogFocus} from './useBankDialogFocus';
import {containerRoot} from '../containerRoot';
import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';
import {helloDisable,helloErrorCode,helloStatus,helloUnlock,type HelloStatus} from './windowsHello';

interface VaultPrompt {title:string;message:string;serverUnlocked:boolean}
export const bankVaultPrompt=createRef<(prompt:VaultPrompt|null)=>void>();

export function BankSecurityDialogs({bank}: BankDialogProps) {
    const [prompt,setPrompt]=useState<VaultPrompt|null>(null);
    const [error,setError]=useState('');
    const [busy,setBusy]=useState(false);
    const [remember,setRemember]=useState(true);
    const [days,setDays]=useState(7);
    const [hello,setHello]=useState<HelloStatus>({supported:false,enabled:false});
    const [useHello,setUseHello]=useState(false);
    const pending=useRef<symbol|undefined>(undefined);
    const field=useRef<HTMLInputElement>(null);
    function cancel() {
        bank._cancelMasterPw();
    }
    const cancelButton=useBankDialogFocus(cancel,!!prompt);
    useEffect(()=>field.current?.focus(),[prompt]);
    useEffect(()=>{
        if (!prompt) return;
        let current=true;
        setUseHello(false);
        helloStatus().then(status=>{if (current) setHello(status);});
        return ()=>{current=false;};
    },[prompt]);
    async function forgetHello(message='') {
        await helloDisable();
        setHello(status=>({...status,enabled:false}));
        setError(message);
    }
    useImperativeHandle(bankVaultPrompt,()=>next=>{
        pending.current=undefined;
        setError('');
        setBusy(false);
        setPrompt(next);
    },[]);
    async function submit(event:FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending.current) return;
        const fields=new FormData(event.currentTarget);
        const password=String(fields.get('password') ?? '');
        if (!password) {
            setError(window.i18n.t('bank_sync_master_pw_required'));
            return;
        }
        const request=Symbol();
        pending.current=request;
        setBusy(true);
        setError('');
        try {
            await bank._submitMasterPw(password,remember,days,useHello && hello.supported && !hello.enabled);
        } catch (err) {
            if (pending.current===request) setError(err instanceof Error ? err.message : String(err));
        } finally {
            if (pending.current===request) {
                pending.current=undefined;
                setBusy(false);
            }
        }
    }
    // Windows Hello rend le mot de passe maître rangé, qui suit ensuite le déverrouillage habituel.
    async function unlockWithHello() {
        if (pending.current) return;
        const request=Symbol();
        pending.current=request;
        setBusy(true);
        setError('');
        try {
            let password:string;
            try {
                password=await helloUnlock();
            } catch (err) {
                const code=helloErrorCode(err);
                if (pending.current!==request) return;
                if (code==='missing') await forgetHello(window.i18n.t('bank_vault_hello_outdated'));
                else setError(window.i18n.t(code==='cancelled' ? 'bank_vault_hello_cancelled' : 'bank_vault_hello_failed'));
                return;
            }
            try {
                await bank._submitMasterPw(password,remember,days);
            } catch (err) {
                if (pending.current!==request) return;
                // Mot de passe rangé refusé : le coffre a été réinitialisé ailleurs avec un autre mot de passe.
                if (err !== null && typeof err === 'object' && 'status' in err && err.status===401) await forgetHello(window.i18n.t('bank_vault_hello_outdated'));
                else setError(err instanceof Error ? err.message : String(err));
            }
        } finally {
            if (pending.current===request) {
                pending.current=undefined;
                setBusy(false);
            }
        }
    }
    return <>
        <div id="bankSyncCooldownHost" />
        <BankDialogFrame id="masterPasswordModal" level={10200} opacity={0.7} open={!!prompt} labelledBy="masterPwModalTitle">
            {prompt && <form onSubmit={submit} style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', width: '95%', maxWidth: '440px', padding: '24px', textAlign: 'center', boxShadow: '0 25px 50px rgba(0,0,0,0.5)'}}>
            <div style={{fontSize: '40px', marginBottom: '12px'}}><LineIcon name="lock-simple"/></div>
            <h3 id="masterPwModalTitle" style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '700', color: 'var(--text-main)'}}>
                {prompt.title}
            </h3>
            <p id="masterPwModalMsg" style={{fontSize: '13px', color: 'var(--text-muted)', lineHeight: '1.4', margin: '0 0 16px 0'}}>
                {prompt.message}
            </p>
            <div id="masterPwModalNotice" style={{display: prompt.serverUnlocked ? 'block' : 'none', marginBottom: '14px', padding: '10px 14px', background: 'rgba(var(--accent-rgb),  0.12)', border: '1px solid rgba(var(--accent-rgb),  0.3)', borderRadius: '10px', fontSize: '12px', lineHeight: '1.45', color: 'var(--text-main)', textAlign: 'left'}}>
                <div style={{fontWeight: '700', color: 'var(--accent, var(--accent))', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                    <span><LineIcon name="globe"/></span> <span id="masterPwModalNoticeTitle" data-i18n="bank_sync_vault_server_active_title">{window.i18n ? window.i18n.t('bank_sync_vault_server_active_title') || 'Coffre-fort actif sur le serveur' : 'Coffre-fort actif sur le serveur'}</span>
                </div>
                <div id="masterPwModalNoticeDesc" style={{color: 'var(--text-muted)'}} data-i18n="bank_sync_vault_server_active_desc">
                    {window.i18n ? window.i18n.t('bank_sync_vault_server_active_desc') || 'Votre coffre est déjà déverrouillé sur le serveur (les relevés automatiques fonctionnent). Veuillez vous authentifier sur cet appareil avec votre mot de passe maître pour autoriser les actions manuelles depuis ce poste.' : 'Votre coffre est déjà déverrouillé sur le serveur (les relevés automatiques fonctionnent). Veuillez vous authentifier sur cet appareil avec votre mot de passe maître pour autoriser les actions manuelles depuis ce poste.'}
                </div>
            </div>
            {hello.enabled && <div style={{marginBottom: '14px'}}>
                <button type="button" id="masterPwHelloBtn" className="btn btn-primary" style={{width: '100%', fontWeight: '700', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px'}} disabled={busy} onClick={unlockWithHello}>
                    <LineIcon name="shield-check"/> <span>{window.i18n.t('bank_vault_hello_unlock_btn')}</span>
                </button>
                <div style={{fontSize: '12px', color: 'var(--text-muted)', marginTop: '10px'}}>{window.i18n.t('bank_vault_hello_or_password')}</div>
            </div>}
            <div style={{marginBottom: '14px'}}>
                <input ref={field} name="password" type="password" id="masterPwModalInput" className="input-styled" style={{width: '100%', textAlign: 'center', fontSize: '16px', padding: '10px'}} placeholder={window.i18n ? window.i18n.t('bank_sync_master_pw_modal_placeholder') : 'Mot de passe maître'} data-i18n-placeholder="bank_sync_master_pw_modal_placeholder" autoComplete="current-password" />
            </div>
            <div style={{marginBottom: '18px', padding: '10px 14px', background: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', textAlign: 'left'}}>
                <label style={{display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', color: 'var(--text-main)', margin: '0'}}>
                    <input type="checkbox" id="masterPwRememberCheck" name="remember" checked={remember} onChange={event=>setRemember(event.currentTarget.checked)} />
                    <span data-i18n="bank_vault_remember_label">{window.i18n ? window.i18n.t('bank_vault_remember_label') : 'Mémoriser sur cet appareil pendant :'}</span>
                </label>
                <select id="masterPwRememberDays" name="days" value={days} onChange={event=>setDays(Number(event.currentTarget.value))} className="input-styled" style={{padding: '2px 6px', fontSize: '12px', borderRadius: '6px'}}>
                    <option value="3" data-i18n="bank_vault_remember_days_3">{window.i18n ? window.i18n.t('bank_vault_remember_days_3') : '3 jours'}</option>
                    <option value="7" data-i18n="bank_vault_remember_days_7">{window.i18n ? window.i18n.t('bank_vault_remember_days_7') : '7 jours'}</option>
                    <option value="14" data-i18n="bank_vault_remember_days_14">{window.i18n ? window.i18n.t('bank_vault_remember_days_14') : '14 jours'}</option>
                    <option value="30" data-i18n="bank_vault_remember_days_30">{window.i18n ? window.i18n.t('bank_vault_remember_days_30') : '30 jours'}</option>
                </select>
            </div>
            {hello.supported && !hello.enabled && <label id="masterPwHelloOption" style={{marginBottom: '18px', padding: '10px 14px', background: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '10px', display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontSize: '12px', color: 'var(--text-main)', textAlign: 'left'}}>
                <input type="checkbox" name="useHello" checked={useHello} onChange={event=>setUseHello(event.currentTarget.checked)} style={{marginTop: '2px'}} />
                <span><span style={{fontWeight: '600'}}>{window.i18n.t('bank_vault_hello_enable_label')}</span><br/>
                    <span style={{color: 'var(--text-muted)'}}>{window.i18n.t('bank_vault_hello_enable_hint')}</span></span>
            </label>}
            <div id="masterPwModalError" role="alert" style={{display: error ? 'block' : 'none', color: 'var(--danger)', fontSize: '12px', marginBottom: '14px', background: 'color-mix(in srgb, var(--danger) 10%, transparent)', padding: '8px', borderRadius: '8px'}}>{error}</div>
            <div style={{display: 'flex', gap: '10px'}}>
                <button className="btn btn-secondary" style={{flex: '1'}} ref={cancelButton} type="button" onClick={cancel} data-i18n="bank_sync_btn_cancel">
                    {window.i18n.t('bank_sync_btn_cancel')}
                </button>
                <button className="btn btn-primary" style={{flex: '1', fontWeight: '700'}} type="submit" disabled={busy} data-i18n="bank_sync_master_pw_unlock_btn">
                    {window.i18n.t('bank_sync_master_pw_unlock_btn')}
                </button>
            </div>
            <div style={{marginTop: '14px', textAlign: 'center', borderTop: '1px dashed var(--border-color)', paddingTop: '10px'}}>
                <button type="button" onClick={() => { bank._cancelMasterPw(); bank.resetVault(); }} style={{fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'underline', cursor: 'pointer', background:'none', border:0}}>
                    <LineIcon name="key"/> <span data-i18n="bank_sync_reset_vault_link">{window.i18n.t('bank_sync_reset_vault_link')}</span>
                </button>
                {hello.enabled && <button type="button" id="masterPwHelloDisable" disabled={busy} onClick={() => void forgetHello()} style={{display: 'block', margin: '8px auto 0', fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'underline', cursor: 'pointer', background:'none', border:0}}>
                    {window.i18n.t('bank_vault_hello_disable_link')}
                </button>}
            </div>
        </form>}
        </BankDialogFrame>
    </>;
}


export function BankSyncCooldown({operationCount, elapsedSeconds, remainingMinutes, reopen, force, close, t}: {
    operationCount: number | null;
    elapsedSeconds: number;
    remainingMinutes: number;
    reopen(): void;
    force(): void;
    close(): void;
    t(key: string): string;
}) {
    const time = new Intl.RelativeTimeFormat(document.documentElement.lang || undefined);
    const elapsed = elapsedSeconds >= 60
        ? time.format(-Math.floor(elapsedSeconds / 60), 'minute')
        : time.format(-elapsedSeconds, 'second');
    return <BankDialogFrame id="bankSyncCooldownModal" level={10150} opacity={0.7} open labelledBy="bankSyncCooldownTitle">
        <div style={{background:'var(--bg-card)',border:'1px solid var(--border-color)',borderRadius:10,width:'95%',maxWidth:480,padding:26,textAlign:'center'}}>
            <div style={{fontSize:42,marginBottom:12}}><LineIcon name="hourglass"/></div>
            <h3 id="bankSyncCooldownTitle">{t('bank_sync_cooldown_title')}</h3>
            <p id="cooldownModalMsg">{t('bank_sync_cooldown_msg')}<br/><strong>{elapsed} · {time.format(remainingMinutes, 'minute')}</strong></p>
            <div style={{display:'flex',flexDirection:'column',gap:10}}>
                {operationCount !== null && <button type="button" id="btnReopenCachedPreview" className="btn btn-primary" onClick={reopen}>
                    {t('bank_sync_reopen_cached_btn')} ({operationCount})
                </button>}
                <button type="button" className="btn btn-secondary" onClick={force}>{t('bank_sync_force_sync_btn')}</button>
                <button type="button" autoFocus className="btn btn-secondary" onClick={close}>{t('bank_sync_close_btn')}</button>
            </div>
        </div>
    </BankDialogFrame>;
}

export function showBankSyncCooldown(host: HTMLElement, props: Parameters<typeof BankSyncCooldown>[0]) {
    containerRoot(host).render(<BankSyncCooldown {...props}/>);
}
