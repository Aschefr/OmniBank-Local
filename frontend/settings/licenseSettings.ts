import {renderLicense} from './OrganizationPanels';
import { licenseManager } from './licenseManager';

interface LicenseSettingsHost { _deactivateLicense():Promise<void>; _enterLicenseKey():Promise<void>; save(): void; _refreshSharedModePanel(): void; _refreshLicenseStatus(): Promise<void>; _onOrgModeToggle(): Promise<void> }
export const licenseSettings = {
    async _onOrgModeToggle(this: LicenseSettingsHost): Promise<void> {
        const chk = document.querySelector<HTMLInputElement>('#conf_enable_org_mode');
        if (!chk) return;

        if (chk.checked) {
            const status = await licenseManager.getStatus();
            if (!status.active) {
                const activated = await licenseManager.open();
                if (!activated) {
                    chk.checked = false;
                    return;
                }
            }
        }
        this.save();
        this._refreshLicenseStatus();
    },

    async _enterLicenseKey(this: LicenseSettingsHost): Promise<void> {
        const activated = await licenseManager.open();
        if (!activated) return;
        const chk = document.querySelector<HTMLInputElement>('#conf_enable_org_mode');
        if (chk) chk.checked = true;
        this._onOrgModeToggle();
    },

    async _refreshLicenseStatus(this: LicenseSettingsHost): Promise<void> {
        const el = document.getElementById('configLicenseStatus');
        if (!el) return;
        const status = await licenseManager.getStatus();
        if (!el.isConnected) return;
        renderLicense(el,{status, activate:() => this._enterLicenseKey(), deactivate:() => this._deactivateLicense()});
        // Le panneau du mode partagé dépend aussi de la licence
        this._refreshSharedModePanel();
    },

    async _deactivateLicense(this: LicenseSettingsHost): Promise<void> {
        const status = await licenseManager.getStatus();
        const question = window.i18n.t(status.kind === 'legacy' ? 'license_confirm_deactivate_legacy' : 'license_confirm_deactivate');
        if (!confirm(question)) return;
        await licenseManager.deactivate();
        const chk = document.querySelector<HTMLInputElement>('#conf_enable_org_mode');
        if (chk) chk.checked = false;
        this.save();
        this._refreshLicenseStatus();
    },
};
