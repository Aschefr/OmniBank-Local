// Mobile Journal / Historique header: secondary actions behind "⋯", filters behind "Filtres".
// Desktop ignores these classes (mobile.css only).
export const mobileHeader = {
    toggleActions(btn: HTMLElement) {
        const header = btn.closest('.view-header-sticky-container');
        if (!header) return;
        const open = !header.classList.contains('mobile-actions-open');
        header.classList.toggle('mobile-actions-open', open);
        btn.setAttribute('aria-expanded', String(open));
        if (open) {
            const close = (e: MouseEvent) => {
                if (!(e.target instanceof Element)) return;
                if (btn.contains(e.target)) return;
                header.classList.remove('mobile-actions-open');
                btn.setAttribute('aria-expanded', 'false');
                document.removeEventListener('click', close, true);
            };
            setTimeout(() => document.addEventListener('click', close, true), 0);
        }
    },

    toggleFilters(btn: HTMLElement) {
        const bar = btn.closest('.view-filter-bar');
        if (!bar) return;
        const open = !bar.classList.contains('mobile-filters-open');
        bar.classList.toggle('mobile-filters-open', open);
        btn.setAttribute('aria-expanded', String(open));
    },

    // Counts the filters that differ from their default value and shows it on the button
    bindFilterCount(barId: string) {
        const bar = document.getElementById(barId);
        if (!bar) return;
        const update = () => {
            let n = 0;
            bar.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.view-filter-group select, .view-filter-toggles input[type="checkbox"]').forEach(el => {
                if (el.closest('[style*="display: none"], [style*="display:none"]')) return;
                if (el instanceof HTMLInputElement) { if (el.checked) n++; return; }
                const def = el.options[0] ? el.options[0].value : '';
                if (el.value !== def) n++;
            });
            bar.querySelectorAll('.view-filter-group .multi-select[id]').forEach(ms => {
                if (ms.querySelector('.ms-item:not(.ms-all) input:checked')) n++;
            });
            const badge = bar.querySelector<HTMLElement>('.mobile-filters-count');
            if (badge) { badge.textContent = String(n); badge.hidden = n === 0; }
        };
        bar.addEventListener('change', update);
        bar.addEventListener('click', () => setTimeout(update, 0));
        // Saved filters are restored without a change event
        setTimeout(update, 1500);
        update();
    }
};

// Mobile operation cards: tapping the card opens the edit form (row actions are hidden)
document.addEventListener('click', (e) => {
    if (!window.matchMedia('(max-width: 768px)').matches) return;
    if (!(e.target instanceof Element)) return;
    const row = e.target.closest('.timeline-table.mobile-card-table tbody tr[data-id]');
    if (!row || e.target.closest('button, a, input, select, label, [onclick]')) return;
    const editBtn = row.querySelector<HTMLButtonElement>('.btn-action-edit');
    if (editBtn) editBtn.click();
});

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
