interface ReconciliationTransaction {
    id: number; is_skipped?: boolean; reconciliation_date?: string | null; needs_review?: boolean; confidence_score?: number | null;
}
interface ToggleOptions {refreshView?: () => void | Promise<void>; row?: HTMLElement; rowSelector?: string; animateFade?: boolean}
// static/js/reconciliation_states.js — Moteur centralisé de résolution des états de rapprochement
// Factorise la logique dupliquée entre timeline.js, all_operations.js, overview.js et bank_sync.js

/**
 * Résout l'état visuel d'une opération en fonction de son contexte de rapprochement bancaire.
 *
 * @param {Object} tx - La transaction (doit contenir au minimum : id, reconciliation_date, is_skipped)
 * @param {Object} [options] - Options de contexte
 * @param {string} [options.view] - Vue appelante : 'timeline' | 'all_operations' | 'overview'
 * @param {Function} [options.formatDate] - Fonction de formatage de date
 * @returns {{ html: string, state: string }} - HTML du badge/bouton + identifiant d'état
 */
export const reconciliationStates = {

    /**
     * États possibles retournés dans `state` :
     * - 'skipped'           : Opération ignorée (is_skipped)
     * - 'reconciled'        : Rapprochée, conforme (pas de discordance)
     * - 'reconciled_discrepancy' : Rapprochée, mais en attente en ligne (discordance)
     * - 'match_coming'      : Non rapprochée, matchée avec opération à venir
     * - 'match_confirmed'   : Non rapprochée, matchée avec opération confirmée
     * - 'unmatched'         : Non rapprochée, aucun match bancaire
     */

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

    resolve(tx: ReconciliationTransaction, options: {view?: string; formatDate?: (date: string) => string} = {}) {
        const view = options.view || 'timeline';
        const formatDate = options.formatDate || window.formatDate || (d => d);
        const i18n = window.i18n;

        const state = this.state(tx);

        // ── 1. Ignorée (skip) ──
        if (state === 'skipped') {
            return {
                state: 'skipped',
                html: `<span class="recon-badge recon-skipped">${i18n.t('rec_status_skipped') || '⏭️ Ignorée'}</span>`
            };
        }

        // ── 2. Rapprochée ──
        if (state.startsWith('reconciled')) {
            const dateStr = formatDate(tx.reconciliation_date ?? '');

            // 2a. Rapprochée avec discordance d'état (en attente en ligne)
            if (state === 'reconciled_discrepancy') {
                const badgeTip = (i18n.t('bank_badge_discrepancy_tooltip') || "Discordance d'état : cette opération est rapprochée dans OmniBank, mais apparaît encore dans les opérations en attente (non imputées) de votre banque en ligne.").replace(/"/g, '&quot;');
                const badgeLbl = i18n.t('bank_badge_discrepancy') || 'En attente en ligne';
                const toggleFn = this._getToggleFn(tx.id, view);

                return {
                    state: 'reconciled_discrepancy',
                    html: `<div class="recon-cell-stack">
                        <span class="recon-date-link" onclick="${toggleFn}" title="${i18n.t('tooltip_cancel_reconciliation') || 'Cliquer pour annuler le rapprochement'}">${dateStr}</span>
                        <span class="recon-badge recon-discrepancy" title="${badgeTip}">⏳ <span>${badgeLbl}</span></span>
                    </div>`
                };
            }

            // 2b. Rapprochée avec incertitude en attente de confirmation (needs_review)
            if (state === 'reconciled_needs_review') {
                const conf = Math.round(tx.confidence_score || 0);
                const reviewTip = (i18n.t('autopilot_review_reconciled_tip') || 'Rapprochement automatique incertain (confiance : {conf}%). Cliquer pour vérifier.').replace('{conf}', String(conf)).replace(/"/g, '&quot;');
                const reviewBadgeText = i18n.t('autopilot_review_reconciled_badge') || 'À confirmer';
                const toggleFn = this._getToggleFn(tx.id, view);

                if (view === 'overview') {
                    return {
                        state: 'reconciled_needs_review',
                        html: `<div class="recon-cell-stack">
                            <span class="recon-date-link" onclick="${toggleFn}" title="${i18n.t('tooltip_cancel_reconciliation') || 'Cliquer pour annuler le rapprochement'}">${dateStr}</span>
                            <button class="overview-review-action-btn" onclick="window.handleReviewClick(${tx.id}, event)" title="${reviewTip}"><span>⚠️</span> <span>${reviewBadgeText} (${conf}%)</span></button>
                        </div>`
                    };
                }
                return {
                    state: 'reconciled_needs_review',
                    html: `<div class="recon-cell-stack" style="display: inline-flex; flex-direction: column; align-items: center; gap: 3px;">
                        <span class="recon-date-link" onclick="${toggleFn}" title="${i18n.t('tooltip_cancel_reconciliation') || 'Cliquer pour annuler le rapprochement'}"><span style="color:#f59e0b; font-weight:700; margin-right:4px; font-size:11px;">⚠️</span>${dateStr}</span>
                        <button class="recon-btn recon-btn-review" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 700; font-size: 10px; padding: 2px 6px; border-radius: 4px;" onclick="window.handleReviewClick(${tx.id}, event)" title="${reviewTip}">⚠️ <span>${reviewBadgeText} (${conf}%)</span></button>
                    </div>`
                };
            }

            // 2c. Rapprochée, conforme
            const toggleFn = this._getToggleFn(tx.id, view);
            return {
                state: 'reconciled',
                html: `<span class="recon-date-link" onclick="${toggleFn}" title="${i18n.t('tooltip_cancel_reconciliation') || 'Cliquer pour annuler le rapprochement'}"><span style="color:#10b981; font-weight:700; margin-right:4px; font-size:11px;">✔</span>${dateStr}</span>`
            };
        }

        // ── 3. Non rapprochée, match bancaire détecté ──
        if (state.startsWith('match_')) {
            // 3a. Match avec opération à venir (non encore imputée)
            if (state === 'match_coming') {
                const comingTip = (i18n.t('bank_sync_coming_tooltip') || 'Opération détectée dans les opérations à venir de votre banque. Elle sera rapprochée dès son débit effectif.').replace(/"/g, '&quot;');
                const comingBadge = i18n.t('bank_sync_coming_badge') || 'À venir';

                if (view === 'overview') {
                    return {
                        state: 'match_coming',
                        html: `<button class="overview-coming-action-btn" onclick="window.BankSyncView.reconcileFast(${tx.id})" title="${comingTip}"><span>⏳</span> <span>${comingBadge}</span></button>`
                    };
                }
                return {
                    state: 'match_coming',
                    html: `<button class="recon-btn recon-btn-coming" onclick="window.BankSyncView.reconcileFast(${tx.id})" title="${comingTip}">⏳ <span>${comingBadge}</span></button>`
                };
            }

            // 3b. Match avec opération confirmée (imputée en banque)
            const onlineTip = (i18n.t('bank_badge_found_online_tooltip') || 'Opération trouvée sur votre relevé bancaire. Cliquez pour rapprocher en 1 clic !').replace(/"/g, '&quot;');
            const onlineBadge = i18n.t('bank_badge_found_online') || 'Trouvé en banque';

            if (view === 'overview') {
                return {
                    state: 'match_confirmed',
                    html: `<button class="overview-matched-action-btn" onclick="window.BankSyncView.reconcileFast(${tx.id})" title="${onlineTip}"><span>⚡</span> <span>${onlineBadge}</span></button>`
                };
            }
            return {
                state: 'match_confirmed',
                html: `<button class="recon-btn recon-btn-matched" onclick="window.BankSyncView.reconcileFast(${tx.id})" title="${onlineTip}">⚡ <span>${onlineBadge}</span></button>`
            };
        }

        // ── 3.5. Non rapprochée, en attente de vérification Auto-Pilote (needs_review) ──
        if (state === 'needs_review') {
            const conf = Math.round(tx.confidence_score || 0);
            const reviewTip = (i18n.t('autopilot_review_btn_tooltip') || `Opération en attente de vérification Auto-Pilote (confiance: ${conf}%). Cliquer pour vérifier ou lier.`).replace(/"/g, '&quot;');
            const reviewBadgeText = i18n.t('autopilot_review_action_btn') || 'À vérifier';

            if (view === 'overview') {
                return {
                    state: 'needs_review',
                    html: `<button class="overview-review-action-btn" onclick="window.handleReviewClick(${tx.id}, event)" title="${reviewTip}"><span>🔍</span> <span>${reviewBadgeText}</span></button>`
                };
            }
            return {
                state: 'needs_review',
                html: `<button class="recon-btn recon-btn-review" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 700;" onclick="window.handleReviewClick(${tx.id}, event)" title="${reviewTip}">🔍 <span>${reviewBadgeText}</span></button>`
            };
        }

        // ── 4. Non rapprochée, aucun match ──
        const reconLabel = i18n.t('btn_reconcile') || '✓ Rapprocher';
        const toggleFn = this._getToggleFn(tx.id, view);

        if (view === 'overview') {
            return {
                state: 'unmatched',
                html: `<button class="overview-recon-action-btn" onclick="${toggleFn}" title="${reconLabel}">${reconLabel}</button>`
            };
        }
        return {
            state: 'unmatched',
            html: `<button class="recon-btn recon-btn-unmatched" onclick="${toggleFn}" title="${reconLabel}">${reconLabel}</button>`
        };
    },

    /**
     * Retourne l'appel onclick approprié pour toggleReconciliation selon la vue.
     * @private
     */
    _getToggleFn(txId: number, view: string) {
        switch (view) {
            case 'timeline': return `window.TimelineView.toggleReconciliation(${txId})`;
            case 'all_operations': return `window.AllOperationsView.toggleReconciliation(${txId})`;
            case 'overview': return `window.OverviewView.toggleReconciliation(${txId})`;
            default: return `window.TimelineView.toggleReconciliation(${txId})`;
        }
    }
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
