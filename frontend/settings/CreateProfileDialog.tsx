import {useRef, useState, useSyncExternalStore, type FormEvent} from 'react';
import {ProfileAppearance} from './ProfileAppearance';
import {createProfile, profileCreation} from './profileCreation';

export function CreateProfileDialog() {
    const open = useSyncExternalStore(profileCreation.subscribe, profileCreation.get);
    return open && <CreateProfileForm
        t={key => window.i18n.t(key)} create={createProfile}
        preview={color => window.app?.applyProfileTheme?.(color)} dismiss={profileCreation.close} />;
}

export function CreateProfileForm({t, create, preview, dismiss}: {
    t(key: string): string;
    create: typeof createProfile;
    preview(color: string): void;
    dismiss(): void;
}) {
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const [enablePin, setEnablePin] = useState(false);
    const appearance = useRef({icon: '👤', color: '#6366f1'});
    function close() {
        if (!pending) dismiss();
    }
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending) return;
        const form = new FormData(event.currentTarget);
        const name = String(form.get('name') ?? '').trim();
        const pin = enablePin ? String(form.get('pin') ?? '').trim() : '';
        if (!name) { setError(t('msg_name_required')); return; }
        if (enablePin && pin.length < 4) { setError(t('profiles_create_pin_invalid')); return; }

        setPending(true);
        setError('');
        try {
            await create({
                name,
                ...appearance.current,
                currency: String(form.get('currency')),
                date_format: String(form.get('date_format')),
                pay_cycle_day: Number(form.get('pay_cycle_day') || 28),
                ...(pin ? {pin} : {}),
            });
        } catch (error) {
            setError(error instanceof Error ? error.message : t('msg_save_error'));
        } finally {
            setPending(false);
        }
    }
    return (
    <div id="createProfileModal" className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="createProfileModalTitle" style={{display: 'flex', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.15)', backdropFilter: 'none', zIndex: '10000', alignItems: 'center', justifyContent: 'center'}}>
        <form onSubmit={submit} onKeyDown={event => { if (event.key === 'Escape') close(); }} style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '16px', width: '480px', maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3), 0 0 0 1px var(--accent-border)', color: 'var(--text-main)'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                <h3 id="createProfileModalTitle" style={{margin: '0', fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)'}}>
                    <span id="createProfileModalIcon">➕</span>
                    <span id="createProfileModalTitleText" data-i18n="profiles_create_modal_title">{t('profiles_create_modal_title')}</span>
                </h3>
                <button type="button" disabled={pending} onClick={close} style={{background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '18px', cursor: 'pointer', padding: '4px'}}>✕</button>
            </div>
            <div id="createProfileModalIntro" style={{fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5', background: 'var(--accent-subtle)', border: '1px solid var(--accent-border)', padding: '10px 12px', borderRadius: '8px', marginBottom: '16px'}} data-i18n="profiles_modal_intro">{t('profiles_modal_intro')}</div>
            <div style={{marginBottom: '16px'}}>
                <label htmlFor="createProfileNameInput" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_name_label">{t('profiles_name_label')}</label>
                <input type="text" id="createProfileNameInput" name="name" autoFocus placeholder={t('profiles_create_name_hint')} style={{width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '14px', outline: 'none'}} />
            </div>
            <ProfileAppearance initialIcon="👤" initialColor="#6366f1" preview={preview}
                change={(icon, color) => { appearance.current = {icon, color}; }} />
            <div className="mpf-grid2" style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px'}}>
                <div>
                    <label htmlFor="createProfileCurrencySelect" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_currency_label">{t('profiles_currency_label')}</label>
                    <select id="createProfileCurrencySelect" name="currency" style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}}>
                        <option value="EUR">€ (EUR)</option>
                        <option value="USD">$ (USD)</option>
                        <option value="GBP">£ (GBP)</option>
                        <option value="CHF">CHF (Swiss Franc)</option>
                        <option value="CAD">$ (CAD)</option>
                    </select>
                </div>
                <div>
                    <label htmlFor="createProfileDateFormatSelect" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_date_format_label">{t('profiles_date_format_label')}</label>
                    <select id="createProfileDateFormatSelect" name="date_format" style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}}>
                        <option value="DD/MM/YYYY" data-i18n="date_fmt_ddmmyyyy">{t('date_fmt_ddmmyyyy')}</option>
                        <option value="YYYY-MM-DD" data-i18n="date_fmt_yyyymmdd">{t('date_fmt_yyyymmdd')}</option>
                        <option value="MM/DD/YYYY" data-i18n="date_fmt_mmddyyyy">{t('date_fmt_mmddyyyy')}</option>
                    </select>
                </div>
            </div>
            <div style={{marginBottom: '18px'}}>
                <label htmlFor="createProfilePayCycleDayInput" style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_pay_cycle_day_label">{t('profiles_pay_cycle_day_label')}</label>
                <input type="number" id="createProfilePayCycleDayInput" name="pay_cycle_day" min="1" max="31" defaultValue="28" style={{width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '13px'}} />
            </div>
            <div id="createProfilePinCreateSection" style={{marginBottom: '18px', borderTop: '1px solid var(--border-color)', paddingTop: '14px'}}>
                <label style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: 'var(--text-main)'}}>
                    <input type="checkbox" id="createProfileEnablePinCheck" style={{accentColor: 'var(--accent)'}} checked={enablePin} onChange={event => setEnablePin(event.currentTarget.checked)} />
                    <span data-i18n="profiles_enable_pin_label">{t('profiles_enable_pin_label')}</span>
                </label>
                <div id="createProfilePinInputGroup" style={{display: enablePin ? undefined : 'none', marginTop: '10px', paddingLeft: '24px'}}>
                    <input type="password" id="createProfilePinCreateInput" name="pin" autoComplete="new-password" maxLength={10} placeholder={t('profiles_create_pin_hint')} style={{width: '100%', fontSize: '16px', letterSpacing: '4px', textAlign: 'center', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
                    <span style={{display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px'}} data-i18n="profiles_pin_create_hint">{t('profiles_pin_create_hint')}</span>
                </div>
            </div>
            <div id="createProfileError" style={{display: error ? undefined : 'none', color: '#ef4444', fontSize: '12px', marginBottom: '12px', background: 'rgba(239,68,68,0.1)', padding: '8px 12px', borderRadius: '6px'}} role="alert">{error}</div>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
                <button className="btn btn-secondary" type="button" disabled={pending} onClick={close} data-i18n="btn_cancel">{t('btn_cancel')}</button>
                <button className="btn btn-primary" id="createProfileSubmitBtn" disabled={pending} data-i18n="profiles_btn_create">{t('profiles_btn_create')}</button>
            </div>
        </form>
    </div>
    );
}
