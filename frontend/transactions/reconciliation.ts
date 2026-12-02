interface ReconciliationTransaction {
    id: number; is_skipped?: boolean; reconciliation_date?: string | null; needs_review?: boolean; confidence_score?: number | null;
}
interface ToggleOptions {refreshView?: () => void | Promise<void>; row?: HTMLElement; rowSelector?: string; animateFade?: boolean}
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

    /**
     * Bascule le rapprochement d'une opération et rafraîchit les vues.
     *
     * @param {number} id - L'ID de la transaction
     * @param {Object} [options] - Options
     * @param {Function} [options.refreshView] - Callback de rafraîchissement spécifique à la vue
     * @param {HTMLElement} [options.row] - Élément de ligne pour feedback visuel optimiste
     * @param {string} [options.rowSelector] - Sélecteur CSS alternatif pour trouver la ligne
     * @param {boolean} [options.animateFade] - Si true, animation de fondu sur la ligne
     * @returns {Promise<Object>} Résultat de l'API
     */
    async toggle(id: number, options: ToggleOptions = {}) {
        const { refreshView, row, rowSelector, animateFade } = options;

        // Résolution de l'élément de ligne pour UI optimiste
        let rowEl = row || (rowSelector ? document.querySelector<HTMLElement>(rowSelector) : null);

        const btn = rowEl?.querySelector<HTMLButtonElement>('.btn-reconcile, .btn-unreconcile, .recon-btn');
        // Feedback visuel optimiste
        if (rowEl) {
            if (animateFade) {
                rowEl.style.transition = 'opacity 0.2s, transform 0.2s';
                rowEl.style.opacity = '0.15';
                rowEl.style.transform = 'translateX(-10px)';
                rowEl.style.pointerEvents = 'none';
            } else {
                rowEl.style.opacity = '0.5';
            }
            
            if (btn) btn.disabled = true;
        }

        try {
            const res = await API.post<{action_id?: number}>(`/api/transactions/${id}/toggle_reconciliation`);

            // Restaurer l'opacité de la ligne
            if (rowEl && !animateFade) {
                rowEl.style.opacity = '';
                
                if (btn) btn.disabled = false;
            }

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
            // Restaurer l'UI en cas d'erreur
            if (rowEl) {
                rowEl.style.opacity = '1';
                rowEl.style.transform = '';
                rowEl.style.pointerEvents = '';
                
                if (btn) btn.disabled = false;
            }
            console.error('[ReconciliationActions] Erreur toggle:', e);
            const errMsg = (window.i18n && window.i18n.t('msg_save_error')) || 'Erreur lors de la modification';
            if (typeof showToast === 'function') {
                showToast(errMsg, 'error');
            }
            throw e;
        }
    }
};
