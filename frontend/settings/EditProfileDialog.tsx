import {profileColor} from './profileColor';
import {useState,useSyncExternalStore,type FormEvent} from 'react';
import {ProfileAppearance} from './ProfileAppearance';
import {ProfilePinActions} from './ProfilePinActions';
import {profileWorkspace} from './profileWorkspace';
import type {Profile} from './profiles';
import type {ShellActions} from '../layout/shellActions';
type Actions = Pick<ShellActions['settings'],'closeMasterProfileModal'|'submitMasterProfileModal'|'_showManagePinModal'|'downloadCurrentProfileBackup'>;
export function EditProfileDialog({settings}:{settings:Actions}) {
    const profile = useSyncExternalStore(profileWorkspace.subscribe,profileWorkspace.editing);
    return profile && <ProfileEditor key={profile.id} profile={profile} settings={settings}/>;
}
export function ProfileEditor({profile,settings}:{profile:Profile;settings:Actions}) {
    const [appearance,setAppearance] = useState({icon:profile.icon || '👤',color:profileColor(profile.color)});
    const [pending,setPending] = useState(false);
    const [error,setError] = useState('');
    const t = (key:string) => window.i18n.t(key);
    async function submit(event:FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        const name = String(data.get('name') || '').trim();
        if (!name) {setError(t('msg_name_required')); return;}
        setPending(true);
        try {
            await settings.submitMasterProfileModal(profile.id,{name,...appearance,currency:String(data.get('currency')),
                date_format:String(data.get('date_format')),pay_cycle_day:Number(data.get('pay_cycle_day')) || 28});
        } catch (cause) {setError(cause instanceof Error ? cause.message : t('msg_save_error'));}
        finally {setPending(false);}
    }
    return <div id="masterProfileModal" role="dialog" aria-modal="true" aria-labelledby="masterProfileModalTitleText" onKeyDown={event => { if (event.key === 'Escape' && !pending) settings.closeMasterProfileModal(); }} className="modal-overlay" style={{display: 'flex', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.15)', backdropFilter: 'none', zIndex: '10000', alignItems: 'center', justifyContent: 'center'}}>
        <form onSubmit={submit} style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '10px', width: '480px', maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3), 0 0 0 1px var(--accent-border)', color: 'var(--text-main)'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                <h3 id="masterProfileModalTitle" style={{margin: '0', fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)'}}>
                    <span id="masterProfileModalIcon">{profile.icon || '👤'}</span>
                    <span id="masterProfileModalTitleText" data-i18n="profiles_edit_modal_title">{t('profiles_edit_modal_title')}</span>
                </h3>
                <button type="button" disabled={pending} onClick={() => settings.closeMasterProfileModal()} style={{background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '18px', cursor: 'pointer', padding: '4px'}}>✕</button>
            </div>
            <div id="masterProfileModalIntro" style={{fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5', background: 'var(--accent-subtle)', border: '1px solid var(--accent-border)', padding: '10px 12px', borderRadius: '8px', marginBottom: '16px'}} data-i18n="profiles_modal_intro">{t('profiles_modal_intro')}</div>
            <div style={{marginBottom: '16px'}}>
                <label htmlFor="masterProfileNameInput" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_name_label">{t('profiles_name_label')}</label>
                <input type="text" id="masterProfileNameInput" autoFocus name="name" defaultValue={profile.name} placeholder={t('profiles_create_name_hint')} style={{width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '14px', outline: 'none'}} />
            </div>
            <div id="masterProfileAppearance"><ProfileAppearance fieldIds initialIcon={profile.icon || '👤'} initialColor={profileColor(profile.color)}
                change={(icon,color) => setAppearance({icon,color})} preview={color => window.app?.applyProfileTheme?.(color)}/></div>
            <div className="mpf-grid2" style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px'}}>
                <div>
                    <label htmlFor="masterProfileCurrencySelect" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_currency_label">{t('profiles_currency_label')}</label>
                    <select id="masterProfileCurrencySelect" name="currency" defaultValue={profile.currency || 'EUR'} style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}}>
                        <option value="EUR">€ (EUR)</option>
                        <option value="USD">$ (USD)</option>
                        <option value="GBP">£ (GBP)</option>
                        <option value="CHF">CHF (Swiss Franc)</option>
                        <option value="CAD">$ (CAD)</option>
                    </select>
                </div>
                <div>
                    <label htmlFor="masterProfileDateFormatSelect" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_date_format_label">{t('profiles_date_format_label')}</label>
                    <select id="masterProfileDateFormatSelect" name="date_format" defaultValue={profile.date_format || 'DD/MM/YYYY'} style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}}>
                        <option value="DD/MM/YYYY" data-i18n="date_fmt_ddmmyyyy">{t('date_fmt_ddmmyyyy')}</option>
                        <option value="YYYY-MM-DD" data-i18n="date_fmt_yyyymmdd">{t('date_fmt_yyyymmdd')}</option>
                        <option value="MM/DD/YYYY" data-i18n="date_fmt_mmddyyyy">{t('date_fmt_mmddyyyy')}</option>
                    </select>
                </div>
            </div>
            <div style={{marginBottom: '18px'}}>
                <label htmlFor="masterProfilePayCycleDayInput" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_pay_cycle_day_label">{t('profiles_pay_cycle_day_label')}</label>
                <input type="number" id="masterProfilePayCycleDayInput" min="1" max="31" name="pay_cycle_day" defaultValue={profile.pay_cycle_day || 28} style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}} />
            </div>
            <div id="masterProfileEditExtraSection" style={{borderTop: '1px solid var(--border-color)', paddingTop: '14px', marginBottom: '18px'}}>
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px'}}>
                    <div>
                        <div style={{fontSize: '12px', fontWeight: '600', color: 'var(--text-main)'}} data-i18n="profiles_pin_section_label">{t('profiles_pin_section_label')}</div>
                        <div id="masterProfilePinStatusText" style={{fontSize: '11px', color: 'var(--text-muted)'}}>{t(profile.has_pin?'profiles_pin_status_protected':'profiles_pin_status_none')}</div>
                    </div>
                    <div id="masterProfileInlinePinBtnGroup" style={{display:'flex',gap:8}}><ProfilePinActions hasPin={!!profile.has_pin} translate={t} manage={() => {
                        settings.closeMasterProfileModal(); settings._showManagePinModal(profile.id,!!profile.has_pin);
                    }}/>
                    </div>
                </div>
                <div style={{display: 'flex', justifyContent: 'flex-end'}}>
                    <button type="button" id="masterProfileQuickExportBackupBtn" className="btn btn-secondary" style={{fontSize: '12px', padding: '6px 12px'}} onClick={() => settings.downloadCurrentProfileBackup()} data-i18n="profiles_backup_quick_export">{t('profiles_backup_quick_export')}</button>
                </div>
            </div>
            <div id="masterProfileError" role="alert" style={{display: error ? 'block' : 'none', color: '#ef4444', fontSize: '12px', marginBottom: '12px', background: 'rgba(239,68,68,0.1)', padding: '8px 12px', borderRadius: '6px'}}>{error}</div>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
                <button type="button" disabled={pending} className="btn btn-secondary" onClick={() => settings.closeMasterProfileModal()} data-i18n="btn_cancel">{t('btn_cancel')}</button>
                <button className="btn btn-primary" id="masterProfileSubmitBtn" type="submit" disabled={pending} data-i18n="btn_confirm">{t('btn_confirm')}</button>
            </div>
        </form>
    </div>;
}
