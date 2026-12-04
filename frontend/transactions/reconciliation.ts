interface ReconciliationTransaction {
    id: number; is_skipped?: boolean; reconciliation_date?: string | null; needs_review?: boolean; confidence_score?: number | null;
}
interface ToggleOptions {refreshView?: () => void | Promise<void>}
// Les cellules React utilisent cet état pour afficher les actions de rapprochement.
export const reconciliationStates = {
    state(tx: ReconciliationTransaction) {
        if (tx.is_skipped) return 'skipped';
        if (tx.reconciliation_date) {
            if (window.BankSyncView?.pendingDiscrepancies?.[tx.id]) return 'reconciled_discrepancy';
            return tx.needs_review ? 'reconciled_needs_review' : 'reconciled';
        }
        const match = window.BankSyncView?.pendingMatches?.[tx.id];
        if (match) return match.is_coming ? 'match_coming' : 'match_confirmed';
        return tx.needs_review ? 'needs_review' : 'unmatched';
    },
};

/**
 * Actions centralisées de rapprochement.
 * Factorise les 5 implémentations dupliquées de toggleReconciliation.
 */
export const reconciliationActions = {

    async toggle(id:number, {refreshView}:ToggleOptions = {}) {
        try {
            const res = await API.post<{action_id?: number}>(`/api/transactions/${id}/toggle_reconciliation`);

            // Toast undo
            if (typeof showUndoToast === 'function') {
                const msg = (window.i18n && window.i18n.t('toast_tx_updated')) || "Opération modifiée";
                showUndoToast(msg, res.action_id, refreshView || (() => {}));
            }

            // Rafraîchir le sas de synchronisation puis la vue
            try {
                if (window.BankSyncView && typeof window.BankSyncView.loadPendingSync === 'function') {
                    await window.BankSyncView.loadPendingSync();
                }
                const promises = [];
                if (window.app && typeof window.app.refreshSidebar === 'function') {
                    promises.push(window.app.refreshSidebar());
                }
                if (typeof refreshView === 'function') {
                    promises.push(refreshView());
                }
                await Promise.all(promises);
            } catch (e) {
                console.error('[ReconciliationActions] Erreur refresh arrière-plan:', e);
            }

            return res;
        } catch (e) {
            console.error('[ReconciliationActions] Erreur toggle:', e);
            const errMsg = (window.i18n && window.i18n.t('msg_save_error')) || 'Erreur lors de la modification';
            if (typeof showToast === 'function') {
                showToast(errMsg, 'error');
            }
            throw e;
        }
    }
};
