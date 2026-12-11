import {IconText} from '../layout/IconText';
import {createRef, useImperativeHandle, useRef, useState} from 'react';
import {BankDialogFrame} from './BankDialogFrame';

interface Props {
    app: boolean;
    message?: string;
    t(key: string): string;
    submit(value: string | null): Promise<boolean> | boolean | void;
    cancel(): void;
}

export function BankApproval({app, message, t, submit, cancel}: Props) {
    const input = useRef<HTMLInputElement>(null);
    const submitting = useRef(false);
    const [busy, setBusy] = useState(false);
    return (
        <form onSubmit={async event => {
            event.preventDefault();
            if (submitting.current) return;
            submitting.current = true;
            setBusy(true);
            let keepWaiting = false;
            try {
                const accepted = await submit(app ? null : input.current?.value.trim() ?? '');
                keepWaiting = app && accepted === true;
                if (accepted && input.current) input.current.value = '';
            } finally {
                if (!keepWaiting) {
                    submitting.current = false;
                    setBusy(false);
                }
            }
        }} style={{background:'var(--bg-card)', border:'2px solid var(--accent)', borderRadius:'10px', width:'95%', maxWidth:'480px', padding:'28px', textAlign:'center', boxShadow:'0 25px 50px rgba(0,0,0,0.5)'}}>
            <div id="twoFAIcon" style={{fontSize:'48px', marginBottom:'16px'}}><IconText text={app ? '📱' : '🔑'}/></div>
            <h3 id="twoFATitle" style={{margin:'0 0 10px 0', fontSize:'20px', fontWeight:'800', color:'var(--text-main)'}} >
                {t(app ? 'bank_sync_2fa_app_title' : 'bank_sync_2fa_otp_title')}
            </h3>
            <p id="twoFAMessage" style={{fontSize:'14px', color:'var(--text-muted)', lineHeight:'1.5', margin:'0 0 20px 0'}} >
                {message}
            </p>

            <div id="twoFAAutoDetectBanner" style={{display:app ? 'flex' : 'none', alignItems:'center', justifyContent:'center', gap:'8px', marginBottom:'20px', padding:'10px 14px', background:'rgba(var(--accent-rgb),  0.08)', border:'1px solid rgba(var(--accent-rgb),  0.25)', borderRadius:'8px', fontSize:'12.5px', color:'var(--accent)', fontWeight:'600'}}>
                <span className="spinner-small" style={{width:'14px', height:'14px', border:'2px solid var(--accent)', borderTopColor:'transparent', borderRadius:'50%', display:'inline-block', animation:'spin 0.8s linear infinite'}}></span>
                <span id="twoFAAutoDetectText" data-i18n="bank_sync_2fa_auto_detect">{t('bank_sync_2fa_auto_detect')}</span>
            </div>

            <div id="twoFAOtpInputContainer" style={{display:app ? 'none' : 'block', marginBottom:'20px'}}>
                <input autoFocus={!app} ref={input} type="text" id="twoFAOtpInput" aria-labelledby="twoFATitle" autoComplete="one-time-code" className="input-styled" style={{width:'100%', fontSize:'20px', letterSpacing:'6px', textAlign:'center', padding:'12px'}} placeholder="123456" />
            </div>

            <div style={{display:'flex', gap:'10px', justifyContent:'center'}}>
                <button type="button" className="btn btn-secondary" onClick={() => { if (input.current) input.current.value = ""; cancel(); }} style={{flex:'1'}} data-i18n="bank_sync_cancel">
                    {t('bank_sync_cancel')}
                </button>
                <button autoFocus={app} id="twoFAConfirmBtn" type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy} style={{flex:'1', fontWeight:'700'}} >
                    {t(app ? 'bank_sync_2fa_app_confirm_btn' : 'bank_sync_2fa_send_btn')}
                </button>
            </div>
        </form>
    );
}

export const bankApproval = createRef<{show(props:Props):void; hide():void}>();

export function BankApprovalHost() {
    const [challenge,setChallenge] = useState<{id:number; props:Props} | null>(null);
    useImperativeHandle(bankApproval, () => ({
        show(props) { setChallenge(previous => ({id:(previous?.id ?? 0) + 1, props})); },
        hide() { setChallenge(null); },
    }), []);
    return <BankDialogFrame id="twoFAModal" level={10100} opacity={0.75} blur={6} open={!!challenge} labelledBy="twoFATitle">
        {challenge && <BankApproval key={challenge.id} {...challenge.props}/>}
    </BankDialogFrame>;
}
