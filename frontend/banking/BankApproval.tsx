import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';

interface Props {
    app: boolean;
    message?: string;
    t(key: string): string;
    submit(): void;
    cancel(): void;
}

export function BankApproval({app, message, t, submit, cancel}: Props) {
    return (
        <div style={{background:'var(--bg-card)', border:'2px solid var(--accent)', borderRadius:'20px', width:'95%', maxWidth:'480px', padding:'28px', textAlign:'center', boxShadow:'0 25px 50px rgba(0,0,0,0.5)'}}>
            <div id="twoFAIcon" style={{fontSize:'48px', marginBottom:'16px'}}>{app ? '📱' : '🔑'}</div>
            <h3 id="twoFATitle" style={{margin:'0 0 10px 0', fontSize:'20px', fontWeight:'800', color:'var(--text-main)'}} >
                {t(app ? 'bank_sync_2fa_app_title' : 'bank_sync_2fa_otp_title')}
            </h3>
            <p id="twoFAMessage" style={{fontSize:'14px', color:'var(--text-muted)', lineHeight:'1.5', margin:'0 0 20px 0'}} >
                {message}
            </p>

            <div id="twoFAAutoDetectBanner" style={{display:app ? 'flex' : 'none', alignItems:'center', justifyContent:'center', gap:'8px', marginBottom:'20px', padding:'10px 14px', background:'rgba(99, 102, 241, 0.08)', border:'1px solid rgba(99, 102, 241, 0.25)', borderRadius:'12px', fontSize:'12.5px', color:'var(--accent)', fontWeight:'600'}}>
                <span className="spinner-small" style={{width:'14px', height:'14px', border:'2px solid var(--accent)', borderTopColor:'transparent', borderRadius:'50%', display:'inline-block', animation:'spin 0.8s linear infinite'}}></span>
                <span id="twoFAAutoDetectText" data-i18n="bank_sync_2fa_auto_detect">{t('bank_sync_2fa_auto_detect')}</span>
            </div>

            <div id="twoFAOtpInputContainer" style={{display:app ? 'none' : 'block', marginBottom:'20px'}}>
                <input type="text" id="twoFAOtpInput" aria-labelledby="twoFATitle" autoComplete="one-time-code" className="input-styled" style={{width:'100%', fontSize:'20px', letterSpacing:'6px', textAlign:'center', padding:'12px'}} placeholder="123456" />
            </div>

            <div style={{display:'flex', gap:'10px', justifyContent:'center'}}>
                <button className="btn btn-secondary" onClick={cancel} style={{flex:'1'}} data-i18n="bank_sync_cancel">
                    {t('bank_sync_cancel')}
                </button>
                <button id="twoFAConfirmBtn" className="btn btn-primary" onClick={submit} style={{flex:'1', fontWeight:'700'}} >
                    {t(app ? 'bank_sync_2fa_app_confirm_btn' : 'bank_sync_2fa_send_btn')}
                </button>
            </div>
        </div>
    );
}

export function mountBankApproval(host: HTMLElement, props: Props) {
    flushSync(() => containerRoot(host).render(<BankApproval {...props}/>));
}
