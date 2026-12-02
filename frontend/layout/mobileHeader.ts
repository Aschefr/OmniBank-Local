// Operation form on mobile: full-screen sheet, compact pickers, advanced fields folded,
// secondary actions (duplicate, skip, delete) in the header "⋯" menu.
export const mobileOpForm = {
    // Visible rows of the direct-pick lists on desktop (same values as index.html)
    _desktopListSizes: { op_from_account: 4, op_to_account: 4, op_category: 5 },

    isMobile() {
        return window.matchMedia('(max-width: 768px)').matches;
    },

    apply() {
        const modal = document.getElementById('operationModal');
        if (!modal) return;
        if (!this.isMobile()) {
            // Back on a wide screen (window resized, device emulation off): restore the direct-pick lists
            Object.entries(this._desktopListSizes).forEach(([id, size]) => {
                const sel = document.getElementById(id);
                if (sel && !sel.hasAttribute('size')) sel.setAttribute('size', String(size));
            });
            return;
        }
        // Account and category lists become native dropdowns
        // (the "no account" option is added by FormView.renderAccountsDropdowns)
        Object.keys(this._desktopListSizes).forEach(id => {
            const sel = document.getElementById(id);
            if (sel) sel.removeAttribute('size');
        });
        // Advanced block opens by itself when the operation already uses one of its fields
        const val = (id: string) => document.querySelector<HTMLInputElement | HTMLSelectElement>('#' + id)?.value;
        const checked = (id: string) => document.querySelector<HTMLInputElement>('#' + id)?.checked;
        const used = checked('op_is_recurrent') || checked('op_is_salary') || checked('op_keep_open') ||
            !!val('op_budget_id') || !!val('op_recon_date') || !!val('op_check_slip') || !!val('op_attachments');
        this.setAdvanced(used);
    },

    setAdvanced(open: boolean) {
        const modal = document.getElementById('operationModal');
        modal?.classList.toggle('op-m-adv-open', open);
        const btn = document.getElementById('op_m_adv_toggle');
        if (btn) btn.setAttribute('aria-expanded', String(open));
    },

    toggleAdvanced() {
        this.setAdvanced(!document.getElementById('operationModal')?.classList.contains('op-m-adv-open'));
    },


};

// Every open path (new, edit, duplicate, bank operation) ends by showing the modal
document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('operationModal');
    if (!modal) return;
    let wasOpen = false;
    new MutationObserver(() => {
        const open = modal.style.display === 'flex';
        if (open && !wasOpen) setTimeout(() => mobileOpForm.apply(), 0);
        wasOpen = open;
    }).observe(modal, { attributes: true, attributeFilter: ['style'] });
});
