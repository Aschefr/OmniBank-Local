import {api} from '../common/api';
import {settingsState} from './settingsState';
import { licenseManager } from './licenseManager';

interface LicenseSettingsHost { _deactivateLicense():Promise<void>; _enterLicenseKey():Promise<void>; updateSettings(values: {enable_org_mode: string}): Promise<void>; _refreshSharedModePanel(): void; _refreshLicenseStatus(): Promise<void>; _onOrgModeToggle(enabled: boolean): Promise<void> }
export const licenseSettings = {
    async _onOrgModeToggle(this: LicenseSettingsHost, enabled: boolean): Promise<void> {
        if (enabled) {
            const status = await licenseManager.getStatus();
            if (!status.active && !await licenseManager.open()) return;
        }
        await this.updateSettings({enable_org_mode: String(enabled)});
        await this._refreshLicenseStatus();
    },

    async _enterLicenseKey(this: LicenseSettingsHost): Promise<void> {
        if (await licenseManager.open()) await this._onOrgModeToggle(true);
    },

    async _refreshLicenseStatus(this: LicenseSettingsHost): Promise<void> {
        if (api.isAndroidApp()) {
            this._refreshSharedModePanel();
            return;
        }
        const status = await licenseManager.getStatus();
        settingsState.license(status);
        // Le panneau du mode partagé dépend aussi de la licence
        this._refreshSharedModePanel();
    },

    async _deactivateLicense(this: LicenseSettingsHost): Promise<void> {
        const status = await licenseManager.getStatus();
        const question = window.i18n.t(status.kind === 'legacy' ? 'license_confirm_deactivate_legacy' : 'license_confirm_deactivate');
        if (!await showInlineConfirm(window.i18n.t('license_btn_deactivate'),question)) return;
        await licenseManager.deactivate();
        await this.updateSettings({enable_org_mode: 'false'});
        await this._refreshLicenseStatus();
    },
};
