import {useEffect, useState, useSyncExternalStore, type FormEvent} from 'react';
import type {ShellActions} from '../layout/shellActions';

export function LicenseDialogs({license}: Pick<ShellActions, 'license'>) {
    const open = useSyncExternalStore(license.subscribe, license.isOpen);
    return open && <LicenseForm license={license} />;
}

function LicenseForm({license}: Pick<ShellActions, 'license'>) {
    const t = (key: string) => window.i18n.t(key);
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const contractOpen = useSyncExternalStore(license.subscribe, license.isContractOpen);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        const email = String(data.get('email') ?? '').trim();
        const key = String(data.get('key') ?? '').trim();
        if (!email || !key) { setError(t('license_invalid')); return; }
        if (!data.has('accepted')) { setError(t('license_contract_required')); return; }
        setPending(true);
        setError('');
        try {
            if (!await license.activate(email, key)) throw new Error();
            showToast(t('license_activated'), 'success');
            license.close(true);
        } catch {
            setError(t('license_invalid'));
        } finally {
            setPending(false);
        }
    }

    return <>

    <div id="licenseModal" inert={contractOpen} className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="licenseTitle" style={{display: 'flex'}}>
        <form className="modal license-modal" onSubmit={submit}>
            <div className="modal-header">
                <div className="modal-header-info">
                    <h2 id="licenseTitle" className="modal-header-title">{t('license_title')}</h2>
                    <p className="modal-header-desc">{t('license_desc')}</p>
                </div>
                <button type="button" className="modal-close-btn" disabled={pending} onClick={() => license.close()} aria-label={t('btn_close')}>✕</button>
            </div>
            <div className="license-modal-form">
                <div className="license-field">
                    <label htmlFor="licenseEmail" data-i18n="license_email">{t('license_email')}</label>
                    <input type="email" id="licenseEmail" name="email" autoFocus className="wizard-input" data-i18n-placeholder="license_ph_email" placeholder={t('license_ph_email')} />
                </div>
                <div className="license-field">
                    <label htmlFor="licenseKey" data-i18n="license_key">{t('license_key')}</label>
                    <input type="text" id="licenseKey" name="key" className="wizard-input" data-i18n-placeholder="license_ph_key" placeholder={t('license_ph_key')} style={{fontFamily: 'monospace', letterSpacing: '1px'}} />
                </div>
                <p className="license-hint" data-i18n="license_off_sale">{t('license_off_sale')}</p>
                <div className="license-accept">
                    <label>
                        <input type="checkbox" id="licenseAcceptContract" name="accepted" />
                        <span data-i18n="license_accept_contract">{t('license_accept_contract')}</span>
                    </label>
                    <button type="button" className="license-contract-link" onClick={() => license.showContract()} data-i18n="license_btn_contract">{t('license_btn_contract')}</button>
                </div>
                <div id="licenseError" role="alert" style={{display: error ? undefined : 'none', color: 'var(--danger)', fontSize: '12px', fontWeight: '500', marginTop: '4px'}}>{error}</div>
            </div>
            <div className="modal-footer-pinned">
                <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => license.close()}>{t('btn_cancel')}</button>
                <button className="btn btn-primary" id="licenseActivateBtn" disabled={pending}>{t('license_btn_activate')}</button>
            </div>
        </form>
    </div>
        {contractOpen && <LicenseContract license={license} />}
    </>;
}

function LicenseContract({license}: Pick<ShellActions, 'license'>) {
    const [contract, setContract] = useState<{html?: string; error?: string}>({});
    const t = (key: string) => window.i18n.t(key);
    useEffect(() => {
        let active = true;
        license.contract().then(html => { if (active) setContract({html}); }).catch(() => {
            if (active) setContract({error: window.i18n.t('license_contract_error')});
        });
        return () => { active = false; };
    }, [license]);

    return <div id="licenseContractModal" className="modal-overlay" role="dialog" aria-modal="true"
        aria-labelledby="licenseContractTitle" style={{display: 'flex', zIndex: '10003'}}>
        <div className="modal license-contract-modal">
            <div className="modal-header">
                <div className="modal-header-info"><h3 id="licenseContractTitle" className="modal-header-title">{t('license_contract_title')}</h3></div>
                <button type="button" className="modal-close-btn" onClick={() => license.closeContract()} aria-label={t('btn_close')}>✕</button>
            </div>
            <p className="license-hint">{t('license_contract_lang_note')}</p>
            {contract.html !== undefined
                ? <div id="licenseContractBody" className="license-contract-body" dangerouslySetInnerHTML={{__html: contract.html}} />
                : <div id="licenseContractBody" className="license-contract-body">{contract.error}</div>}
        </div>
    </div>;
}
