import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';

export function BankProgressDialogs({bank}: BankDialogProps) {
    return <>
        <BankDialogFrame id="twoFAModal" level={10100} opacity={0.75} blur={6}/>
        <BankDialogFrame id="syncProgressModal" level={10050} opacity={0.7}>
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '95%', maxWidth: '500px', padding: '28px', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.4)'}}>
            <div style={{fontSize: '40px', marginBottom: '14px', display: 'inline-block', animation: 'spin-reverse 2s linear infinite'}}>🔄</div>
            <h3 id="syncProgressTitle" style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="bank_sync_progress_title">
                {window.i18n.t('bank_sync_progress_title')}
            </h3>
            <p id="syncProgressMsg" style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 20px 0'}} data-i18n="bank_sync_progress_msg">
                {window.i18n.t('bank_sync_progress_msg')}
            </p>
            <div style={{width: '100%', height: '8px', background: 'var(--bg-base)', borderRadius: '4px', overflow: 'hidden', marginBottom: '20px'}}>
                <div id="syncProgressBar" style={{width: '25%', height: '100%', background: 'linear-gradient(90deg, #6366f1, #8b5cf6)', transition: 'width 0.3s ease'}}></div>
            </div>
            <button className="btn btn-secondary" onClick={() => bank.abortSync()} style={{fontSize: '12px'}} data-i18n="bank_sync_btn_cancel">
                {window.i18n.t('bank_sync_btn_cancel')}
            </button>
        </div>
        </BankDialogFrame>
    </>;
}
