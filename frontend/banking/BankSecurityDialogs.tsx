import {containerRoot} from '../containerRoot';
import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';

export function BankSecurityDialogs({bank}: BankDialogProps) {
    return <>
        <div id="bankSyncCooldownHost" />
        <BankDialogFrame id="masterPasswordModal" level={10200} opacity={0.7}>
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '95%', maxWidth: '440px', padding: '24px', textAlign: 'center', boxShadow: '0 25px 50px rgba(0,0,0,0.5)'}}>
            <div style={{fontSize: '40px', marginBottom: '12px'}}>🔐</div>
            <h3 id="masterPwModalTitle" style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="bank_sync_vault_unlock_modal_title">
                {window.i18n ? window.i18n.t('bank_sync_vault_unlock_modal_title') : 'Déverrouillage du coffre'}
            </h3>
            <p id="masterPwModalMsg" style={{fontSize: '13px', color: 'var(--text-muted)', lineHeight: '1.4', margin: '0 0 16px 0'}} data-i18n="bank_sync_vault_unlock_modal_msg">
                {window.i18n ? window.i18n.t('bank_sync_vault_unlock_modal_msg') : 'Entrez votre mot de passe maître pour déverrouiller le coffre en mémoire :'}
            </p>
            <div id="masterPwModalNotice" style={{display: 'none', marginBottom: '14px', padding: '10px 14px', background: 'rgba(99, 102, 241, 0.12)', border: '1px solid rgba(99, 102, 241, 0.3)', borderRadius: '10px', fontSize: '12px', lineHeight: '1.45', color: 'var(--text-main)', textAlign: 'left'}}>
                <div style={{fontWeight: '700', color: 'var(--accent, #6366f1)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                    <span>🌐</span> <span id="masterPwModalNoticeTitle" data-i18n="bank_sync_vault_server_active_title">{window.i18n ? window.i18n.t('bank_sync_vault_server_active_title') || 'Coffre-fort actif sur le serveur' : 'Coffre-fort actif sur le serveur'}</span>
                </div>
                <div id="masterPwModalNoticeDesc" style={{color: 'var(--text-muted)'}} data-i18n="bank_sync_vault_server_active_desc">
                    {window.i18n ? window.i18n.t('bank_sync_vault_server_active_desc') || 'Votre coffre est déjà déverrouillé sur le serveur (les relevés automatiques fonctionnent). Veuillez vous authentifier sur cet appareil avec votre mot de passe maître pour autoriser les actions manuelles depuis ce poste.' : 'Votre coffre est déjà déverrouillé sur le serveur (les relevés automatiques fonctionnent). Veuillez vous authentifier sur cet appareil avec votre mot de passe maître pour autoriser les actions manuelles depuis ce poste.'}
                </div>
            </div>
            <div style={{marginBottom: '14px'}}>
                <input type="password" id="masterPwModalInput" className="input-styled" style={{width: '100%', textAlign: 'center', fontSize: '16px', padding: '10px'}} placeholder={window.i18n ? window.i18n.t('bank_sync_master_pw_modal_placeholder') : 'Mot de passe maître'} data-i18n-placeholder="bank_sync_master_pw_modal_placeholder" onKeyDown={event => { if (event.key==='Enter') bank._submitMasterPw(); }} autoComplete="current-password" />
            </div>
            <div style={{marginBottom: '18px', padding: '10px 14px', background: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', textAlign: 'left'}}>
                <label style={{display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', color: 'var(--text-main)', margin: '0'}}>
                    <input type="checkbox" id="masterPwRememberCheck" defaultChecked />
                    <span data-i18n="bank_vault_remember_label">{window.i18n ? window.i18n.t('bank_vault_remember_label') : 'Mémoriser sur cet appareil pendant :'}</span>
                </label>
                <select id="masterPwRememberDays" className="input-styled" style={{padding: '2px 6px', fontSize: '12px', borderRadius: '6px'}}>
                    <option value="3" data-i18n="bank_vault_remember_days_3">{window.i18n ? window.i18n.t('bank_vault_remember_days_3') : '3 jours'}</option>
                    <option value="7" selected data-i18n="bank_vault_remember_days_7">{window.i18n ? window.i18n.t('bank_vault_remember_days_7') : '7 jours'}</option>
                    <option value="14" data-i18n="bank_vault_remember_days_14">{window.i18n ? window.i18n.t('bank_vault_remember_days_14') : '14 jours'}</option>
                    <option value="30" data-i18n="bank_vault_remember_days_30">{window.i18n ? window.i18n.t('bank_vault_remember_days_30') : '30 jours'}</option>
                </select>
            </div>
            <div id="masterPwModalError" style={{display: 'none', color: '#ef4444', fontSize: '12px', marginBottom: '14px', background: 'rgba(239,68,68,0.1)', padding: '8px', borderRadius: '8px'}}></div>
            <div style={{display: 'flex', gap: '10px'}}>
                <button className="btn btn-secondary" style={{flex: '1'}} onClick={() => bank._cancelMasterPw()} data-i18n="bank_sync_btn_cancel">
                    {window.i18n.t('bank_sync_btn_cancel')}
                </button>
                <button className="btn btn-primary" style={{flex: '1', fontWeight: '700'}} onClick={() => bank._submitMasterPw()} data-i18n="bank_sync_master_pw_unlock_btn">
                    {window.i18n.t('bank_sync_master_pw_unlock_btn')}
                </button>
            </div>
            <div style={{marginTop: '14px', textAlign: 'center', borderTop: '1px dashed var(--border-color)', paddingTop: '10px'}}>
                <a href="javascript:void(0)" onClick={() => { bank._cancelMasterPw(); bank.resetVault(); }} style={{fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'underline', cursor: 'pointer'}}>
                    🔑 <span data-i18n="bank_sync_reset_vault_link">{window.i18n.t('bank_sync_reset_vault_link')}</span>
                </a>
            </div>
        </div>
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
        <div style={{background:'var(--bg-card)',border:'1px solid var(--border-color)',borderRadius:18,width:'95%',maxWidth:480,padding:26,textAlign:'center'}}>
            <div style={{fontSize:42,marginBottom:12}}>⏳</div>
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