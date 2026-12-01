import {controllerMethods} from '../controllerMethods';
import {transactionColumnSettings} from './TransactionColumns';
import type {LedgerTransaction} from './TransactionRow';

export function ledgerControls(prefix: 'timeline' | 'history') {
    return controllerMethods<{transactions: LedgerTransaction[]}>()({
        getColSettings() {
            return transactionColumnSettings(window.app.config || {}, ProfileStorage.get(prefix + '_cols'));
        },

        applyColSettings() {
            window.app.mountedScreen?.updateColumns?.(this.getColSettings());
        },

        _stickyObserver: null as ResizeObserver | null,
        _initStickyObserver() {
            if (window.innerWidth <= 1024) {
                if (this._stickyObserver) {
                    this._stickyObserver.disconnect();
                    this._stickyObserver = null;
                }
                return;
            }
            const header = document.getElementById(prefix + 'Header');
            const table = document.querySelector<HTMLElement>('.data-table');
            if (!header || !table) return;

            const update = () => {
                // Lire le `top` CSS réel (négatif) pour compenser correctement (desktop: -32px, mobile: -12px)
                const topOffset = parseFloat(getComputedStyle(header).top) || 0;
                const offset = header.offsetHeight + topOffset;
                table.style.setProperty('--sticky-top', Math.max(0, Math.floor(offset) - 2) + 'px');
            };
            update();

            if (this._stickyObserver) this._stickyObserver.disconnect();
            this._stickyObserver = new ResizeObserver(update);
            this._stickyObserver.observe(header);
        },

        edit(id:number) {
            const tx = this.transactions.find(t => t.id === id);
            if (tx && window.FormView) {
                window.FormView.openEdit(tx);
            }
        },

        duplicate(id:number) {
            const tx = this.transactions.find(t => t.id === id);
            if (tx && window.FormView) {
                window.FormView.openDuplicate(tx);
            }
        },

        async _openAttachment(attachments:string) {
            // Plusieurs fichiers : le trombone ouvre le premier, la fiche de l'opération les liste tous
            await API.openFile(attachments.split(',')[0]);
        },

    });
}
