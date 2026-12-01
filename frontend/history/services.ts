import type { HistoryServices } from './HistoryPage';
import type { References } from './HistoryDetail';

export const historyServices: HistoryServices = {
    get lang() { return window.i18n.currentLang; },
    t: key => window.i18n.t(key),
    list: (offset, limit) => API.get(`/api/history?limit=${limit}&offset=${offset}`),
    async references() {
        const [accounts, budgets, recurrences] = await Promise.all([
            API.get<References['accounts']>('/api/accounts/').catch(() => []),
            API.get<References['budgets']>('/api/budgets/').catch(() => []),
            API.get<References['recurrences']>('/api/recurrences/?include_closed=true').catch(() => []),
        ]);
        return { accounts, budgets, recurrences };
    },
    report: () => showToast(window.i18n.t('history_load_error'), 'error'),
    async undo(actionId) {
        try {
            // 1. Vérification de sécurité des dépendances
            const check = await API.get<{safe: boolean; reason: string}>(`/api/history/${actionId}/check`);

            if (!check.safe) {
                // Construire le message de blocage
                const reasonMessages: Record<string,string> = {
                    "already_undone": window.i18n.t('history_check_already_undone') || "Cette action a déjà été annulée.",
                    "account_has_transactions": window.i18n.t('history_check_account_has_tx') || "Impossible : des opérations existent sur ce compte.",
                    "account_has_recurrences": window.i18n.t('history_check_account_has_rec') || "Impossible : des charges récurrentes existent sur ce compte.",
                    "budget_has_categories": window.i18n.t('history_check_budget_has_cats') || "Impossible : des catégories sont liées à cette enveloppe.",
                    "budget_has_allocations": window.i18n.t('history_check_budget_has_allocs') || "Impossible : des alimentations existent sur cette enveloppe.",
                    "budget_has_transactions": window.i18n.t('history_check_budget_has_tx') || "Impossible : des opérations sont assignées à cette enveloppe.",
                    "category_has_transactions": window.i18n.t('history_check_cat_has_tx') || "Impossible : des opérations utilisent cette catégorie.",
                    "category_has_budgets": window.i18n.t('history_check_cat_has_budgets') || "Impossible : des enveloppes de budget utilisent cette catégorie.",
                    "recurrence_has_reconciled": window.i18n.t('history_check_rec_has_reconciled') || "Impossible : des opérations réconciliées sont liées à ce modèle.",
                    "update_state_conflict": window.i18n.t('history_check_update_conflict') || "Impossible : une modification plus récente existe sur cette entité.",
                    "pk_conflict": window.i18n.t('history_check_pk_conflict') || "Impossible : l'entité existe déjà avec cet identifiant."
                };

                const msg = reasonMessages[check.reason] || (window.i18n.t('history_check_generic_block') || "Annulation impossible en raison de dépendances existantes.");
                await showInlineMessage(
                    window.i18n.t('history_check_blocked_title') || "⛔ Annulation bloquée",
                    msg
                );
                return;
            }

            // 2. Confirmation inline avant exécution
            const confirmed = await showInlineConfirm(
                window.i18n.t('history_confirm_undo_title') || "Confirmer l'annulation",
                window.i18n.t('history_confirm_undo_msg') || "Êtes-vous sûr de vouloir annuler cette action ? Cette opération est elle-même irréversible."
            );
            if (!confirmed) return;

            // 3. Exécution de l'annulation
            const res = await API.post<{ok: boolean; warning?: string; detail?: string}>(`/api/history/${actionId}/undo`);
            if (res.ok) {
                const successMsg = window.i18n.t('history_undo_success') || 'Action successfully undone.';
                showToast(successMsg, 'success');
                
                if (res.warning) {
                    const warningMsg = window.i18n.t(`history_undo_warning_cascade`) || 'Warning: cascade entities modified.';
                    setTimeout(() => showToast(warningMsg, 'info', 6000), 1000);
                }
                
                if (window.app && window.app.updateHeaderHistoryState) {
                    window.app.updateHeaderHistoryState();
                }
                if (window.app && window.app.refreshSidebar) {
                    window.app.refreshSidebar();
                }
                if (window.BankSyncView && typeof window.BankSyncView.loadPendingSync === 'function') {
                    window.BankSyncView.loadPendingSync().catch(() => {});
                }
                window.dispatchEvent(new CustomEvent('transactions_updated'));
                window.dispatchEvent(new CustomEvent('transactions:refresh'));
                window.dispatchEvent(new CustomEvent('recurrences:updated'));
                window.dispatchEvent(new CustomEvent('app:data-changed'));
                await window.app.mountedScreen?.refresh();
            } else {
                const failMsg = (window.i18n.t('history_undo_fail') || 'Failed to undo').replace('{error}', res.detail || '');
                showToast(failMsg, 'error');
            }
        } catch (e) {
            console.error("Échec de l’annulation", e);
            showToast("Failed to undo: " + (e instanceof Error ? e.message : String(e)), "error");
        }
    },

    async purge() {
        if (!confirm("Voulez-vous purger l'historique des actions de plus de 90 jours ?")) return;
        try {
            await API.delete('/api/history/purge?older_than_days=90');
            showToast("Historique purgé.", "success");
            if (window.app && window.app.updateHeaderHistoryState) {
                window.app.updateHeaderHistoryState();
            }
            await window.app.mountedScreen?.refresh();
        } catch (e) {
            console.error("Échec de la purge", e);
            showToast("Failed to purge", "error");
        }
    },

};
