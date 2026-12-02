import type {ShellActions} from '../layout/shellActions';

export function LicenseDialogs({license}: Pick<ShellActions, 'license'>) {
    return <>
        <div id="licenseContractModal" className="modal-overlay" style={{display: 'none', zIndex: '10003'}}>
        <div className="modal license-contract-modal">
            <div className="license-contract-head">
                <h3 data-i18n="license_contract_title">Contrat de licence</h3>
                <button className="btn btn-secondary" onClick={() => license.closeContract()} data-i18n="btn_close">Fermer</button>
            </div>
            <p className="license-hint" data-i18n="license_contract_lang_note">Le texte français fait foi.</p>
            <div id="licenseContractBody" className="license-contract-body"></div>
        </div>
    </div>
    <div id="licenseModal" className="modal-overlay" style={{display: 'none'}}>
        <div className="modal license-modal">
            <div className="license-modal-icon">🔑</div>
            <h2 data-i18n="license_title">Licence Mode Organisation</h2>
            <p className="license-modal-desc" data-i18n="license_desc">Le mode organisation nécessite une licence.</p>
            <div className="license-modal-form">
                <div className="license-field">
                    <label data-i18n="license_email">Adresse e-mail</label>
                    <input type="email" id="licenseEmail" className="wizard-input" data-i18n-placeholder="license_ph_email" placeholder="votre@email.com" />
                </div>
                <div className="license-field">
                    <label data-i18n="license_key">Clé de licence</label>
                    <input type="text" id="licenseKey" className="wizard-input" data-i18n-placeholder="license_ph_key" placeholder="Collez ici la clé reçue par e-mail" style={{fontFamily: 'monospace', letterSpacing: '1px'}} />
                </div>
                <p className="license-hint" data-i18n="license_off_sale">Le Mode Organisation est momentanément hors de la vente, pour une durée indéterminée. Si vous disposez déjà d'une licence, vous pouvez saisir votre clé.</p>
                <div className="license-accept">
                    <label>
                        <input type="checkbox" id="licenseAcceptContract" />
                        <span data-i18n="license_accept_contract">J'ai lu et j'accepte le contrat de licence</span>
                    </label>
                    <button type="button" className="license-contract-link" onClick={() => license.showContract()} data-i18n="license_btn_contract">Lire le contrat</button>
                </div>
                <div id="licenseError" style={{display: 'none', color: 'var(--danger)', fontSize: '12px', fontWeight: '500', marginTop: '4px'}}></div>
            </div>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px'}}>
                <button className="btn btn-secondary" onClick={() => license.close()} data-i18n="btn_cancel">Annuler</button>
                <button className="btn btn-primary" id="licenseActivateBtn" onClick={() => license.activate()} data-i18n="license_btn_activate">Activer la licence</button>
            </div>
        </div>
    </div>
    </>;
}
