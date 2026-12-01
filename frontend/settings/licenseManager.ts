export interface LicenseStatus {
    active: boolean;
    id?: string;
    org?: string;
    email?: string | null;
    kind?: string;
    org_mode_blocked?: boolean;
}
export const licenseManager = {
    _resolve: null as ((active: boolean) => void) | null,  // Promise resolve for modal flow
    CONTRACT_VERSION: '2.0',

    /**
     * Opens the license modal and returns a Promise that resolves
     * to true if license was activated, false if cancelled.
     */
    open() {
        return new Promise<boolean>(resolve => {
            this._resolve = resolve;
            const modal = document.getElementById('licenseModal');
            if (!modal) { resolve(false); return; }

            // Clear previous state
            document.querySelector<HTMLInputElement>('#licenseEmail')!.value = '';
            document.querySelector<HTMLInputElement>('#licenseKey')!.value = '';
            document.querySelector<HTMLInputElement>('#licenseAcceptContract')!.checked = false;
            const err = document.getElementById('licenseError');
            if (err) { err.style.display = 'none'; err.textContent = ''; }

            window.i18n.translateDOM(modal);
            modal.style.display = 'flex';
            setTimeout(() => document.querySelector<HTMLInputElement>('#licenseEmail')?.focus(), 100);
        });
    },

    close() {
        document.getElementById('licenseModal')!.style.display = 'none';
        if (this._resolve) {
            this._resolve(false);
            this._resolve = null;
        }
    },

    async activate() {
        const email = document.querySelector<HTMLInputElement>('#licenseEmail')?.value.trim();
        const key = document.querySelector<HTMLInputElement>('#licenseKey')?.value.trim();
        const err = document.getElementById('licenseError');

        if (!email || !key) {
            if (err) { err.textContent = window.i18n.t('license_invalid'); err.style.display = 'block'; }
            return;
        }

        if (!document.querySelector<HTMLInputElement>('#licenseAcceptContract')?.checked) {
            if (err) { err.textContent = window.i18n.t('license_contract_required'); err.style.display = 'block'; }
            return;
        }

        const btn = document.querySelector<HTMLButtonElement>('#licenseActivateBtn');
        if (btn) btn.disabled = true;

        try {
            const res = await API.post<{active: boolean}>('/api/license/activate', { email, key, contract_version: this.CONTRACT_VERSION });
            if (res.active) {
                document.getElementById('licenseModal')!.style.display = 'none';
                showToast(window.i18n.t('license_activated'), 'success');
                if (this._resolve) {
                    this._resolve(true);
                    this._resolve = null;
                }
            }
        } catch (e) {
            if (err) {
                err.textContent = window.i18n.t('license_invalid');
                err.style.display = 'block';
            }
        } finally {
            if (btn) btn.disabled = false;
        }
    },

    async showContract() {
        const modal = document.getElementById('licenseContractModal');
        const body = document.getElementById('licenseContractBody');
        if (!modal || !body) return;
        window.i18n.translateDOM(modal);
        modal.style.display = 'flex';
        try {
            const res = await fetch(`/static/legal/LICENSE_ORGANISATION.md?v=${this.CONTRACT_VERSION}`);
            if (!res.ok) throw new Error(String(res.status));
            body.innerHTML = DOMPurify.sanitize(marked.parse(await res.text()));
            body.scrollTop = 0;
        } catch (e) {
            body.textContent = window.i18n.t('license_contract_error');
        }
    },

    closeContract() {
        document.getElementById('licenseContractModal')!.style.display = 'none';
    },

    // Au démarrage : le mode Organisation a disparu sans que personne ne l'ait coupé, on dit pourquoi
    async notifyIfBlocked() {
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
