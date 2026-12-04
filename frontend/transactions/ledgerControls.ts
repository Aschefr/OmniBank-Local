import {controllerMethods} from '../controllerMethods';
import {transactionColumnSettings} from './columnPreferences';
import type {LedgerTransaction} from './TransactionRow';

export function ledgerControls(prefix: 'timeline' | 'history') {
    return controllerMethods<{transactions: LedgerTransaction[]}>()({
        getColSettings() {
            return transactionColumnSettings(window.app.config || {}, ProfileStorage.get(prefix + '_cols'));
        },

        applyColSettings() {
            window.app.mountedScreen?.updateColumns?.(this.getColSettings());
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
