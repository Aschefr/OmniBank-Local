import {api} from '../common/api';
export interface LicenseStatus {
    active: boolean;
    id?: string;
    org?: string;
    email?: string | null;
    kind?: string;
    org_mode_blocked?: boolean;
}
let resolveLicense: ((active: boolean) => void) | undefined;
let contractOpen = false;
const listeners = new Set<() => void>();

function notify() {
    listeners.forEach(listener => listener());
}

export const licenseManager = {
    CONTRACT_VERSION: '2.0',
    isOpen: () => Boolean(resolveLicense),
    isContractOpen: () => contractOpen,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    },

    open() {
        if (api.isAndroidApp()) return Promise.resolve(false);
        resolveLicense?.(false);
        return new Promise<boolean>(resolve => {
            resolveLicense = resolve;
            notify();
        });
    },

    close(active = false) {
        const resolve = resolveLicense;
        resolveLicense = undefined;
        contractOpen = false;
        notify();
        resolve?.(active);
    },

    async activate(email: string, key: string) {
        const result = await API.post<{active: boolean}>('/api/license/activate', {
            email, key, contract_version: this.CONTRACT_VERSION,
        });
        return result.active;
    },

    showContract() {
        if (api.isAndroidApp()) return;
        contractOpen = true;
        notify();
    },

    closeContract() {
        contractOpen = false;
        notify();
    },

    async contract() {
        const response = await fetch(`/static/legal/LICENSE_ORGANISATION.md?v=${this.CONTRACT_VERSION}`);
        if (!response.ok) throw new Error(String(response.status));
        return DOMPurify.sanitize(marked.parse(await response.text()));
    },

    // Au démarrage : le mode Organisation a disparu sans que personne ne l'ait coupé, on dit pourquoi
    async notifyIfBlocked() {
        if (api.isAndroidApp()) return;
        const status = await this.getStatus();
        if (status.org_mode_blocked) showToast(window.i18n.t('license_blocked_toast'), 'warning', 10000);
    },

    async getStatus(): Promise<LicenseStatus> {
        try {
            return await API.get<LicenseStatus>('/api/license/status');
        } catch (e) {
            return { active: false, email: null };
        }
    },

    async deactivate() {
        try {
            await API.post('/api/license/deactivate');
            showToast(window.i18n.t('license_deactivated'), 'success');
        } catch (e) {
            console.error(e);
        }
    }
};
