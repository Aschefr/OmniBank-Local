import {controllerMethods} from '../controllerMethods';

export interface PendingOperation {
    connection_id?: number; is_mirror_transfer?: boolean; is_orphan_transfer_link?: boolean;
    csv_id?: string; matched_db_id?: number; account_id?: number; account_name?: string;
    date_operation?: string; description?: string; raw_description?: string; db_description?: string; category?: string | null;
    raw_amount?: number | string; amount?: number | string; type?: string;
    is_reconciled?: boolean; already_reconciled?: boolean; is_coming?: boolean;
    is_dismissed?: boolean; is_auto_dismissed?: boolean; _excluded?: boolean; _resolves_diff?: boolean;
    smart_suggested?: boolean; smart_source?: string; smart_confidence?: number; smart_is_manual?: boolean;
    smart_is_multi_category?: boolean; smart_is_fallback?: boolean;
}
export interface PendingAccount {
    connection_id?: number; connection_label?: string; account_id?: number; account_name?: string; name?: string; section_title?: string;
    bank_balance?: number | null; local_reconciled_balance?: number | null; transactions?: PendingOperation[];
}
export interface PendingData {
    _source?: string; connection_id?: number;
    conn_id?: number; discrepancies_by_tx_id?: Record<string,unknown>; accounts?: PendingAccount[]; matches_by_tx_id?: Record<string, PendingOperation>;
    total_matches?: number; total_confirmed_matches?: number; total_coming_matches?: number; total_discrepancies?: number; total_new?: number;
}
interface PendingHost {
    connections: unknown[];
    ghostTransactions: PendingOperation[];
    pendingAccounts: PendingAccount[];
    previewData?: PendingData | null;
    _lastPendingSyncData?: PendingData | null;
    _ghostBoxManualCollapse?: boolean;
    pendingMatches: Record<string,PendingOperation>;
    clearAllCaches(): Promise<void>;
}

export function signedAmount(tx: PendingOperation) {
    return tx.raw_amount !== undefined ? parseFloat(String(tx.raw_amount)) : parseFloat(String(tx.amount)) || 0;
}

function accountName(id: number | undefined, label: string | undefined, fallback: string) {
    return label || window.app?.accounts?.find(account => account.id === id)?.name
        || (id !== undefined && window.OverviewView?._accountsMap?.[id]?.name) || fallback;
}

function summaryRow(tx: PendingOperation, account: string, matched: boolean) {
    const amount = signedAmount(tx);
    return {date_operation:tx.date_operation, account_name:account, amount,
        description:(matched && tx.db_description) || tx.description || tx.raw_description || '—',
        type:tx.type || (amount >= 0 ? 'income' : 'expense')};
}

function newestFirst(a: PendingOperation, b: PendingOperation) {
    return String(b.date_operation || '').localeCompare(String(a.date_operation || ''));
}

export const pendingSummary = controllerMethods<PendingHost>()({
    getConfirmedMatchesList(pendingData?: PendingData | null) {
        const list: ReturnType<typeof summaryRow>[] = [];
        const seenIds = new Set();
        if (pendingData && pendingData.accounts) {
            pendingData.accounts.forEach(acc => {
                const accName = accountName(acc.account_id, acc.account_name || acc.name, 'Compte #' + acc.account_id);
                (acc.transactions || []).forEach(tx => {
                    if (tx.is_reconciled && !tx.already_reconciled && !tx.is_coming && tx.matched_db_id) {
                        if (seenIds.has(tx.matched_db_id)) return;
                        seenIds.add(tx.matched_db_id);
                        list.push(summaryRow(tx, accName, true));
                    }
                });
            });
        }
        if (list.length === 0 && pendingData && pendingData.matches_by_tx_id) {
            Object.entries(pendingData.matches_by_tx_id).forEach(([dbId, tx]) => {
                if (!tx.is_coming) {
                    if (seenIds.has(dbId)) return;
                    seenIds.add(dbId);
                    const accName = accountName(tx.account_id, tx.account_name, '—');
                    list.push(summaryRow(tx, accName, true));
                }
            });
        }
        list.sort(newestFirst);
        return list;
    },

    getGhostTransactionsList(pendingData?: PendingData | null) {
        const list: ReturnType<typeof summaryRow>[] = [];
        const seenKeys = new Set();
        if (this.ghostTransactions && this.ghostTransactions.length > 0) {
            this.ghostTransactions.forEach(g => {
                const k = g.csv_id || `${g.account_id}_${g.date_operation}_${g.raw_amount}_${g.description}`;
                if (seenKeys.has(k)) return;
                seenKeys.add(k);
                const accName = accountName(g.account_id, g.account_name, 'Compte #' + g.account_id);
                list.push(summaryRow(g, accName, false));
            });
        } else if (pendingData && pendingData.accounts) {
            pendingData.accounts.forEach(acc => {
                const accName = accountName(acc.account_id, acc.account_name || acc.name, 'Compte #' + acc.account_id);
                (acc.transactions || []).forEach(tx => {
                    if (!tx.is_reconciled && !tx.is_dismissed && !tx.is_auto_dismissed && !tx._excluded) {
                        const k = tx.csv_id || `${acc.account_id}_${tx.date_operation}_${tx.raw_amount}_${tx.description}`;
                        if (seenKeys.has(k)) return;
                        seenKeys.add(k);
                        list.push(summaryRow(tx, accName, false));
                    }
                });
            });
        }
        list.sort(newestFirst);
        return list;
    },

    renderOperationsTooltipHtml(title: string, items: PendingOperation[], maxItems = 15) {
        if (!items || items.length === 0) return '';
        let ttHtml = `<div class="overview-bulk-tooltip">`;
        ttHtml += `<div class="overview-tt-title">${title} (${items.length}) :</div>`;
        ttHtml += `<div class="overview-tt-list">`;
        for (const item of items.slice(0, maxItems)) {
            const rawAmt = signedAmount(item);
            const absAmt = Math.abs(rawAmt);
            let isIncome = false;
            if (item.type === 'income') isIncome = true;
            else if (item.type === 'expense') isIncome = false;
            else if (typeof item.raw_amount !== 'undefined') isIncome = parseFloat(String(item.raw_amount)) >= 0;
            else isIncome = (parseFloat(String(item.amount)) || 0) >= 0;

            const amtColor = isIncome ? '#10b981' : '#ef4444';
            const dateStr = typeof formatDate === 'function' && item.date_operation ? formatDate(item.date_operation) : (item.date_operation ? String(item.date_operation).substring(0, 10) : '—');
            const accName = item.account_name || '—';
            const desc = item.description || '—';
            const safeAcc = typeof escapeHtml === 'function' ? escapeHtml(accName) : accName;
            const safeDesc = typeof escapeHtml === 'function' ? escapeHtml(desc) : desc;
            const amtFmt = typeof formatCurrency === 'function' ? formatCurrency(absAmt) : `${absAmt.toFixed(2)} €`;

            ttHtml += `
                <div class="overview-tt-item">
                    <span class="overview-tt-date">${dateStr}</span>
                    <span class="overview-tt-acc" title="${safeAcc}">${safeAcc}</span>
                    <span class="overview-tt-desc" title="${safeDesc}">${safeDesc}</span>
                    <span class="overview-tt-amt" style="color: ${amtColor}">${amtFmt}</span>
                </div>
            `;
        }
        if (items.length > maxItems) {
            const moreLabel = window.i18n ? window.i18n.t('overview_more_unreconciled_ops') || 'autres opérations' : 'autres opérations';
            ttHtml += `<div class="overview-tt-more">+ ${items.length - maxItems} ${moreLabel}...</div>`;
        }
        ttHtml += `</div></div>`;
        return ttHtml;
    },

    renderPendingSyncBox(data: PendingData) {
        const box = document.getElementById('bankPendingSyncBox');
        if (!box) return;

        const totalMatches = data?.total_matches || 0;
        const totalConfirmedMatches = typeof data?.total_confirmed_matches === 'number'
            ? data.total_confirmed_matches
            : Object.values(data?.matches_by_tx_id || {}).filter(m => !m.is_coming).length;
        const totalComingMatches = typeof data?.total_coming_matches === 'number'
            ? data.total_coming_matches
            : Object.values(data?.matches_by_tx_id || {}).filter(m => m.is_coming).length;
        const totalNew = data?.total_new || 0;
        const totalDiscrepancies = data?.total_discrepancies || 0;
        const hasPendingAccounts = Boolean(data?.accounts && data.accounts.length > 0);
        const hasConnections = (this.connections && this.connections.length > 0) || hasPendingAccounts;

        if (!hasConnections || (totalMatches === 0 && totalNew === 0 && totalDiscrepancies === 0)) {
            box.style.display = 'none';
            box.innerHTML = '';
            return;
        }

        let matchesText = '';
        if (totalConfirmedMatches > 0 && totalComingMatches > 0) {
            const readyLbl = window.i18n ? window.i18n.t('bank_sync_ready_to_reconcile') || 'prête(s) à rapprocher' : 'prête(s) à rapprocher';
            const comingLbl = window.i18n ? window.i18n.t('bank_sync_coming_in_banner') || 'en attente en ligne' : 'en attente en ligne';
            matchesText = `<strong style="color: #10b981;">${totalConfirmedMatches}</strong> ${readyLbl} • <span style="color: #818cf8; font-weight: 600;">⏳ <strong>${totalComingMatches}</strong> ${comingLbl}</span>`;
        } else if (totalConfirmedMatches > 0) {
            const readyLbl = window.i18n ? window.i18n.t('bank_sync_ready_to_reconcile') || 'prête(s) à rapprocher' : 'prête(s) à rapprocher';
            matchesText = `<strong style="color: #10b981;">${totalConfirmedMatches}</strong> ${readyLbl}`;
        } else if (totalComingMatches > 0) {
            const comingLbl = window.i18n ? window.i18n.t('bank_sync_coming_in_banner') || 'en attente en ligne' : 'en attente en ligne';
            matchesText = `<span style="color: #818cf8; font-weight: 600;">⏳ <strong>${totalComingMatches}</strong> ${comingLbl}</span>`;
        }

        const confirmedList = this.getConfirmedMatchesList(data);
        const ghostList = this.getGhostTransactionsList(data);
        const confirmedTooltipTitle = window.i18n ? window.i18n.t('bank_btn_reconcile_confirmed_tooltip') || 'Opérations confirmées qui seront rapprochées' : 'Opérations confirmées qui seront rapprochées';
        const ghostTooltipTitle = window.i18n ? window.i18n.t('ghost_commit_all_tooltip') || 'Nouvelles opérations qui seront ajoutées' : 'Nouvelles opérations qui seront ajoutées';
        const confirmedTooltipHtml = this.renderOperationsTooltipHtml(confirmedTooltipTitle, confirmedList);
        const ghostsTooltipHtml = this.renderOperationsTooltipHtml(ghostTooltipTitle, ghostList);

        box.style.display = 'block';
        box.innerHTML = `
        <div style="background: rgba(99, 102, 241, 0.08); border: 1px solid rgba(99, 102, 241, 0.25); border-radius: 12px; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 10px;">
                <span style="font-size: 20px;">📥</span>
                <div>
                    <span style="font-size: 13px; font-weight: 700; color: var(--text-main); margin-right: 6px;">
                        ${window.i18n.t('bank_sync_pending_box_title') || 'Opérations en attente de synchronisation'} :
                    </span>
                    <span style="font-size: 12px; color: var(--text-muted);">
                        ${matchesText}
                        ${(matchesText && totalNew > 0) ? ' • ' : ''}
                        ${totalNew > 0 ? `<strong>${totalNew}</strong> nouvelle(s)` : ''}
                    </span>
                </div>
            </div>

            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                ${totalConfirmedMatches > 0 ? `
                <div class="overview-bulk-wrapper">
                    <button class="btn btn-primary" onclick="window.BankSyncView.reconcileAllPending()" style="font-size: 12px; padding: 5px 12px; border-radius: 6px; font-weight: 600; height: 28px; display: inline-flex; align-items: center; gap: 4px;">
                        <span>⚡</span> <span>${window.i18n ? window.i18n.t('bank_btn_reconcile_confirmed') || 'Rapprocher les opérations confirmées' : 'Rapprocher les opérations confirmées'} (${totalConfirmedMatches})</span>
                    </button>
                    ${confirmedTooltipHtml}
                </div>
                ` : ''}
                ${totalNew > 0 ? `
                <div class="overview-bulk-wrapper">
                    <button class="btn ${totalConfirmedMatches > 0 ? 'btn-secondary' : 'btn-primary'}" onclick="window.BankSyncView.commitAllGhosts()" style="font-size: 12px; padding: 5px 12px; border-radius: 6px; font-weight: 600; height: 28px; display: inline-flex; align-items: center; gap: 4px;">
                        <span>📥</span> <span>${window.i18n.t('ghost_commit_all') || 'Valider les nouvelles opérations'} (${totalNew})</span>
                    </button>
                    ${ghostsTooltipHtml}
                </div>
                ` : ''}
                ${data.accounts && data.accounts.length > 0 ? `
                <button class="btn btn-secondary" onclick="window.BankSyncView.openPendingReviewModal(this)" style="font-size: 12px; padding: 5px 12px; border-radius: 6px; font-weight: 600; height: 28px; display: inline-flex; align-items: center; gap: 4px;">
                    <span>📋</span> <span>${window.i18n.t('bank_sync_pending_review_btn') || 'Ouvrir la revue'}</span>
                </button>
                ` : ''}
                <button class="btn btn-secondary" onclick="window.BankSyncView.promptPurgeAllCaches()" style="font-size: 12px; padding: 4px 8px; border-radius: 6px; height: 28px; display: inline-flex; align-items: center; gap: 4px; opacity: 0.6; color: var(--text-muted);" title="${window.i18n ? window.i18n.t('bank_sync_purge_tooltip') || 'Vider le sas et supprimer toutes les suggestions en attente' : 'Vider le sas et supprimer toutes les suggestions en attente'}">
                    <span>🗑️</span> <span>${window.i18n ? window.i18n.t('bank_sync_purge_btn') || 'Vider le sas' : 'Vider le sas'}</span>
                </button>
            </div>
        </div>
        `;
    },

    async promptPurgeAllCaches() {
        const title = window.i18n ? window.i18n.t('title_confirmation') || 'Confirmation' : 'Confirmation';
        const msg = window.i18n ? window.i18n.t('bank_sync_purge_confirm') || 'Vider tout le sas de synchronisation ? Cette action est irréversible.' : 'Vider tout le sas de synchronisation ? Cette action est irréversible.';
        const ok = await showInlineConfirm(title, msg);
        if (ok) {
            await this.clearAllCaches();
        }
    },

    computeAccountBalanceSyncStatus(acc: PendingAccount, ghosts: PendingOperation[] = []) {
        const bankBal = (typeof acc.bank_balance === 'number') ? acc.bank_balance : null;
        const localBal = (typeof acc.local_reconciled_balance === 'number') ? acc.local_reconciled_balance : null;
        if (bankBal === null || localBal === null) {
            return { hasBalances: false as const };
        }

        const delta = Math.round((bankBal - localBal) * 100) / 100;
        if (Math.abs(delta) < 0.005) {
            return {
                hasBalances: true as const,
                delta: 0,
                isSynced: true,
                isResolvedBySync: false,
                isExplainedByComing: false,
                bankBal,
                localBal
            };
        }

        const accGhosts = (ghosts || []).filter(g => String(g.account_id) === String(acc.account_id));
        const allTxs = (acc.transactions && acc.transactions.length > 0)
            ? acc.transactions
            : accGhosts;

        let netSyncImpact = 0.0;
        let hasResolvingTx = false;
        let accComingCount = 0;
        let accComingAmount = 0.0;

        allTxs.forEach(tx => {
            const isIgnored = tx._excluded || tx.is_dismissed || tx.is_auto_dismissed || (tx.is_reconciled && tx.already_reconciled);
            if (!isIgnored) {
                const rawAmt = signedAmount(tx);
                if (tx.is_coming) {
                    accComingCount++;
                    accComingAmount += rawAmt;
                } else {
                    netSyncImpact += rawAmt;
                }
                if (tx._resolves_diff || Math.abs(rawAmt - delta) < 0.005) {
                    hasResolvingTx = true;
                    tx._resolves_diff = true;
                }
            }
        });

        // Si acc.transactions ne contenait pas certains fantômes présents dans ghosts, les incorporer
        if (acc.transactions && acc.transactions.length > 0 && accGhosts.length > 0) {
            const knownCsvIds = new Set(allTxs.map(t => t.csv_id).filter(Boolean));
            accGhosts.forEach(g => {
                if (g.csv_id && knownCsvIds.has(g.csv_id)) return;
                const rawAmt = signedAmount(g);
                if (g.is_coming) {
                    accComingCount++;
                    accComingAmount += rawAmt;
                } else {
                    netSyncImpact += rawAmt;
                }
                if (g._resolves_diff || Math.abs(rawAmt - delta) < 0.005) {
                    hasResolvingTx = true;
                    g._resolves_diff = true;
                }
            });
        }

        netSyncImpact = Math.round(netSyncImpact * 100) / 100;
        const isResolvedBySync = hasResolvingTx || Math.abs(netSyncImpact - delta) < 0.01;
        const isExplainedByComing = !isResolvedBySync && accComingCount > 0 && Math.abs(Math.abs(accComingAmount) - Math.abs(delta)) < 0.01;

        return {
            hasBalances: true as const,
            delta,
            isSynced: false,
            isResolvedBySync,
            isExplainedByComing,
            netSyncImpact,
            accComingCount,
            accComingAmount,
            bankBal,
            localBal
        };
    },

    _updateMobilePendingBadge(ghostCount: number, confirmedCount: number, hasDiscrepancy: boolean) {
        const btn = document.getElementById('btnMobilePendingSync');
        if (!btn) return;

        const totalItems = (ghostCount || 0) + (confirmedCount || 0);
        if (totalItems === 0 && !hasDiscrepancy) {
            btn.classList.remove('active');
            this._syncPendingMenuItem();
            return;
        }

        btn.classList.add('active');
        const lbl = document.getElementById('btnMobilePendingSyncLabel');
        const cnt = document.getElementById('btnMobilePendingSyncCount');

        if (totalItems > 0) {
            if (lbl) lbl.textContent = window.i18n ? window.i18n.t('bank_sync_pending_badge_short') || 'En attente' : 'En attente';
            if (cnt) {
                cnt.textContent = String(totalItems);
                cnt.style.display = 'inline-block';
            }
        } else if (hasDiscrepancy) {
            if (lbl) lbl.textContent = window.i18n ? window.i18n.t('bank_sync_balance_diff') || 'Écart' : 'Écart';
            if (cnt) {
                cnt.textContent = '!';
                cnt.style.display = 'inline-block';
            }
        }
        this._syncPendingMenuItem();
    },

    // Mobile "⋯" menu entry mirrors the header pending button (label + count)
    _syncPendingMenuItem() {
        const btn = document.getElementById('btnMobilePendingSync');
        const item = document.getElementById('btnTimelinePendingMenu');
        if (!btn || !item) return;
        const lbl = document.getElementById('btnMobilePendingSyncLabel');
        const cnt = document.getElementById('btnMobilePendingSyncCount');
        const count = cnt ? cnt.textContent.trim() : '';
        const hasPending = btn.classList.contains('active') && count !== '' && count !== '0';
        const badge = item.querySelector<HTMLElement>('.pending-menu-count')!;
        item.querySelector('.pending-menu-label')!.textContent = lbl ? lbl.textContent : '';
        badge.textContent = count;
        badge.hidden = !hasPending;
        const header = document.getElementById('timelineHeader');
        if (header) header.classList.toggle('has-pending', hasPending);
    },

    _renderSmartOriginIcon(g: PendingOperation) {
        if (!g || !g.smart_suggested) return '';
        const conf = typeof g.smart_confidence === 'number' ? Math.round(g.smart_confidence * 100) : 85;
        let icon = '💡';
        let tip = window.i18n ? window.i18n.t('smart_label_suggested') || 'Suggéré d’après votre historique' : 'Suggéré d’après votre historique';

        if (g.smart_source === 'ai') {
            icon = '✨';
            tip = (window.i18n && window.i18n.tp)
                ? window.i18n.tp('smart_review_badge_ai_tip', { confidence: conf })
                : `🤖 Nommé et classé par l'IA locale (${conf}%)`;
        } else if (g.smart_is_manual) {
            icon = '🛡️';
            tip = (window.i18n && window.i18n.t('smart_review_badge_manual_tip')) || '🏷️ Règle manuelle sanctuarisée';
        } else if (g.smart_source === 'rule') {
            icon = '🤖';
            tip = (window.i18n && window.i18n.t('smart_review_badge_learned_tip')) || '🤖 Règle auto-apprise';
        } else if (g.smart_source === 'history') {
            icon = '🕒';
            tip = (window.i18n && window.i18n.tp)
                ? window.i18n.tp('smart_review_badge_history_tip', { confidence: conf })
                : `🕒 Déduit de l'historique (${conf}%)`;
        } else if (g.smart_is_multi_category || g.smart_source === 'multi_category') {
            icon = '🔀';
            tip = (window.i18n && window.i18n.t('smart_review_badge_multi_tip')) || '🔀 Marchand multi-catégories';
        } else if (g.smart_is_fallback || g.smart_source === 'fallback') {
            icon = '🛡️';
            tip = (window.i18n && window.i18n.t('smart_review_badge_fallback_cat_tip')) || '🛡️ Catégorie filet de sécurité (Fourre-tout)';
        }

        const safeTip = (tip || '').replace(/"/g, '&quot;');
        return `<span class="smart-origin-icon" title="${safeTip}" style="cursor:help; font-size: 12px; margin-left: 2px;">${icon}</span>`;
    },

    renderGhostBox(container: HTMLElement | null, accountFilter: string | number | null = null) {
        let box = document.getElementById('ghostRowsBox');
        if (!box) {
            box = document.createElement('div');
            box.id = 'ghostRowsBox';
            if (container) {
                container.insertBefore(box, container.firstChild);
            }
        }

        let ghosts = this.ghostTransactions || [];
        if (accountFilter) {
            ghosts = ghosts.filter(g => String(g.account_id) === String(accountFilter));
        }

        const hasGhosts = ghosts.length > 0;
        const totalCount = ghosts.length;

        // ── 1. Cohérence des soldes & Guide par Delta ─────────────────────
        let rawRelevantAccounts = (this.pendingAccounts && this.pendingAccounts.length > 0)
            ? this.pendingAccounts
            : (this.previewData?.accounts || []);
        if (accountFilter) {
            rawRelevantAccounts = rawRelevantAccounts.filter(a => String(a.account_id) === String(accountFilter));
        }

        // Dédupliquer les comptes par account_id ou nom pour ne jamais afficher de barre en double
        const seenBarAccKeys = new Set();
        const relevantAccounts: PendingAccount[] = [];
        rawRelevantAccounts.forEach(acc => {
            const k = acc.account_id ? `id_${acc.account_id}` : `name_${(acc.account_name || acc.name || acc.section_title || '').trim().toLowerCase()}`;
            if (!seenBarAccKeys.has(k)) {
                seenBarAccKeys.add(k);
                relevantAccounts.push(acc);
            }
        });

        const accsWithBalance = relevantAccounts.filter(a =>
            typeof a.bank_balance === 'number' && typeof a.local_reconciled_balance === 'number'
        );
        const hasDiscrepancy = accsWithBalance.some(a => {
            const st = this.computeAccountBalanceSyncStatus(a, ghosts);
            return st.hasBalances && !st.isSynced && !st.isResolvedBySync && !st.isExplainedByComing;
        });
        const confirmedMatchCount = Object.values(this.pendingMatches || {}).filter(m => !m.is_coming).length;

        // Mise à jour du badge mobile d'en-tête (ouvre la revue détaillée sur demande)
        this._updateMobilePendingBadge(totalCount, confirmedMatchCount, hasDiscrepancy);

        // Masquer si aucune opération fantôme, aucun écart de solde ET aucun rapprochement confirmé
        if (!hasGhosts && !hasDiscrepancy && confirmedMatchCount === 0) {
            box.style.display = 'none';
            box.innerHTML = '';
            if (container) container.style.display = 'none';
            return;
        }

        box.style.display = 'block';
        if (container) container.style.display = 'block';

        // État replié/déplié : déplié si opérations fantômes ou rapprochements, replié si seulement écarts
        const defaultCollapsed = !hasGhosts && confirmedMatchCount === 0;
        const isCollapsed = (this._ghostBoxManualCollapse !== undefined)
            ? this._ghostBoxManualCollapse
            : defaultCollapsed;

        // Réinitialiser le flag de résolution delta sur les fantômes
        ghosts.forEach(g => { g._resolves_diff = false; });

        const balanceBarsHtml = relevantAccounts.map(acc => {
            const accName = acc.account_name || acc.name || '';
            const status = this.computeAccountBalanceSyncStatus(acc, ghosts);
            if (!status.hasBalances) return '';
            const { bankBal, localBal, delta } = status;

            let statusBadge = '';
            if (status.isSynced) {
                statusBadge = `<span class="badge" style="background: rgba(16, 185, 129, 0.1); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); font-weight: 600; padding: 0 10px; height: 26px; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 4px; box-sizing: border-box;" title="${(window.i18n ? window.i18n.t('bank_sync_balance_tooltip_synced') : 'Le solde de votre banque correspond au centime près à votre solde rapproché dans OmniBank.').replace(/"/g, '&quot;')}">✓ ${window.i18n ? window.i18n.t('bank_sync_balance_synced') : 'Soldes conformes'}</span>`;
            } else if (status.isResolvedBySync) {
                const deltaTip = (window.i18n ? window.i18n.t('bank_sync_delta_resolved_by_sync_tip') || "L'écart sera automatiquement comblé lors de l'enregistrement de vos opérations sélectionnées." : "L'écart sera automatiquement comblé lors de l'enregistrement de vos opérations sélectionnées.").replace(/"/g, '&quot;');
                statusBadge = `<span class="badge" style="background: rgba(99, 102, 241, 0.12); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.35); font-weight: 600; padding: 0 10px; height: 26px; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 5px; box-sizing: border-box; cursor: pointer;" onclick="window.BankSyncView.openPendingReviewModal ? window.BankSyncView.openPendingReviewModal(this, ${acc.account_id}) : null" title="${deltaTip}">💡 ${window.i18n ? window.i18n.t('bank_sync_balance_will_sync') || 'Conforme après validation' : 'Conforme après validation'}</span>`;
            } else if (status.isExplainedByComing) {
                const comingTip = (window.i18n && typeof window.i18n.tp === 'function' ? window.i18n.tp('bank_sync_delta_explained_by_coming', { count: status.accComingCount ?? 0 }) : `L'écart de ${(delta > 0 ? '+' : '') + delta.toFixed(2)} € correspond aux ${status.accComingCount} opération(s) en attente.`).replace(/"/g, '&quot;');
                statusBadge = `<span class="badge" style="background: rgba(245, 158, 11, 0.12); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 600; padding: 0 10px; height: 26px; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 5px; box-sizing: border-box;" title="${comingTip}">⏳ ${window.i18n ? window.i18n.t('bank_sync_balance_explained_coming') || 'Expliqué par opérations en attente' : 'Expliqué par opérations en attente'}</span>`;
            } else {
                const diffFormatted = (delta > 0 ? '+' : '') + delta.toFixed(2) + ' €';
                statusBadge = `
                    <button type="button" class="badge" onclick="window.BankSyncView.openBalanceAdjustModal(${acc.account_id}, ${window.jsArg(accName)}, ${bankBal}, ${localBal}, ${delta})" style="background: rgba(239, 68, 68, 0.12); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.35); font-weight: 700; padding: 0 10px; height: 26px; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; transition: all 0.15s ease; box-sizing: border-box;" title="${(window.i18n ? window.i18n.t('bank_sync_balance_adjust_tooltip') : 'Cliquer pour ajuster le solde et combler l\'écart').replace(/"/g, '&quot;')}">
                        <span>⚠️ ${window.i18n ? window.i18n.t('bank_sync_balance_diff') : 'Écart'} : ${diffFormatted}</span>
                        <span style="background: rgba(239, 68, 68, 0.2); padding: 2px 6px; border-radius: 4px; font-size: 12px;">${window.i18n ? window.i18n.t('bank_sync_balance_adjust_btn') || '⚡ Ajuster' : '⚡ Ajuster'}</span>
                    </button>
                `;
            }

            const accObj = (window.app?.accounts || []).find(x => x.id === acc.account_id);
            const accColor = accObj?.color || '#3366ff';
            const accPrefix = accName ? `<span style="display:inline-flex; align-items:center; gap:6px;"><span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:${accColor}; flex-shrink:0;"></span><strong style="color:var(--text-main); font-weight:700;">${window.escapeHtml ? window.escapeHtml(accName) : accName} :</strong></span> ` : '';

            return `
            <div class="ghost-balance-bar" style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 8px; padding: 6px 12px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 12px;">
                <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                    ${accPrefix}
                    <span>🏦 ${window.i18n ? window.i18n.t('bank_sync_balance_bank') : 'Solde banque'} : <strong style="color: var(--text-main);">${bankBal.toFixed(2)} €</strong></span>
                    <span style="color: var(--text-muted); opacity: 0.5;">•</span>
                    <span>💻 ${window.i18n ? window.i18n.t('bank_sync_balance_local') : 'Solde rapproché'} : <strong style="color: var(--text-main);">${localBal.toFixed(2)} €</strong></span>
                </div>
                <div>${statusBadge}</div>
            </div>
            `;
        }).filter(Boolean).join('');

        const rowsHtml = ghosts.map(g => {
            const rawAmt = signedAmount(g);
            const absAmt = Math.abs(parseFloat(String(g.amount)) || rawAmt || 0);
            const isPositive = rawAmt >= 0;
            const amtFormatted = (isPositive ? '+ ' : '- ') + absAmt.toFixed(2) + ' €';
            const amtColor = isPositive ? 'var(--accent-success, #10b981)' : 'var(--text-main, #f87171)';
            const dateStr = g.date_operation ? String(g.date_operation).substring(0, 10) : '';
            const isSuggested = g.smart_suggested;
            const suggestedTip = (window.i18n ? window.i18n.t('smart_label_suggested') || 'Suggéré d’après votre historique' : 'Suggéré d’après votre historique').replace(/"/g, '&quot;');

            const comingBadge = g.is_coming
                ? `<span class="badge coming-badge" style="background: rgba(99, 102, 241, 0.15); color: #6366f1; font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px; white-space: nowrap;" title="${(window.i18n ? window.i18n.t('bank_sync_coming_tooltip') : 'Opération non encore imputée par la banque').replace(/"/g, '&quot;')}">⏳ ${window.i18n ? window.i18n.t('bank_sync_coming_badge') : 'À venir'}</span>`
                : '';

            const resolvesBadge = g._resolves_diff
                ? `<span class="badge resolves-badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.35); font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px; white-space: nowrap;" title="${(window.i18n ? window.i18n.t('bank_sync_resolves_diff_tooltip') : 'La validation de cette opération permettra d\'aligner le solde OmniBank sur celui de la banque.').replace(/"/g, '&quot;')}">🎯 ${window.i18n ? window.i18n.t('bank_sync_resolves_diff') : 'Résout l\'écart'}</span>`
                : '';

            const rowStyle = g._resolves_diff
                ? 'background: rgba(16, 185, 129, 0.05); border-left: 3px solid #10b981; transition: background 0.15s ease;'
                : 'background: rgba(245, 158, 11, 0.04); border-left: 3px dashed #f59e0b; transition: background 0.15s ease;'

            const showRaw = g.raw_description && g.raw_description !== g.description;
            const rawSubHtml = showRaw ? `<div style="font-size: 12px; color: var(--text-muted); font-style: italic; margin-top: 2px; font-weight: normal; opacity: 0.85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">🏦 ${window.escapeHtml(g.raw_description ?? '')}</div>` : '';

            const gAccObj = (window.app?.accounts || []).find(x => x.id === g.account_id || x.name === g.account_name);
            const gAccColor = gAccObj?.color || '#3366ff';
            const gAccBadge = g.account_name ? `<span class="account-badge" style="border-color:${gAccColor}40; background:${gAccColor}18; color:${gAccColor}; max-width: 100%; display: inline-flex; align-items: center; gap: 5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${window.escapeHtml ? window.escapeHtml(g.account_name) : g.account_name}"><span class="acc-badge-dot" style="background:${gAccColor}; flex-shrink: 0;"></span><span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${window.escapeHtml ? window.escapeHtml(g.account_name) : g.account_name}</span></span>` : '';

            return `
            <tr id="ghostRow_${g.csv_id}" class="ghost-row" style="${rowStyle}">
                <td class="ghost-col-status" style="padding: 8px 10px; font-size: 12px;">
                    <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
                        <span class="badge ghost-badge" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px; white-space: nowrap;">👻 ${window.i18n ? window.i18n.t('ghost_badge') || 'En ligne' : 'En ligne'}</span>
                        ${comingBadge}
                        ${resolvesBadge}
                    </div>
                </td>
                <td class="ghost-col-date" style="padding: 8px 10px; font-size: 12px; white-space: nowrap; color: var(--text-muted);">${dateStr}</td>
                <td class="ghost-col-desc" style="padding: 8px 10px; font-size: 12px; font-weight: 600; color: var(--text-main); overflow: hidden;">
                    <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                        <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600;" title="${window.escapeHtml(g.description ?? '')}">
                            ${window.escapeHtml(g.description ?? '')}
                        </span>
                        ${this._renderSmartOriginIcon(g)}
                    </div>
                    ${rawSubHtml}
                </td>
                <td class="ghost-col-account" style="padding: 8px 10px; font-size: 12px; overflow: hidden;">${gAccBadge}</td>
                <td class="ghost-col-category" style="padding: 8px 10px; font-size: 12px; overflow: hidden;">
                    ${g.category ? `<span style="background: rgba(99, 102, 241, 0.12); color: var(--accent, #6366f1); padding: 2px 6px; border-radius: 4px; font-size: 12px; font-weight: 600; max-width: 100%; display: inline-block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${window.escapeHtml ? window.escapeHtml(g.category) : g.category}">🏷️ ${window.escapeHtml ? window.escapeHtml(g.category) : g.category}</span>` : `<span style="color: var(--text-muted); font-size: 12px; font-style: italic;">Sans catégorie</span>`}
                </td>
                <td class="ghost-col-amount" style="padding: 8px 10px; font-size: 12px; font-weight: 700; text-align: right; color: ${amtColor}; white-space: nowrap;">${amtFormatted}</td>
                <td class="ghost-col-actions" style="padding: 8px 10px; text-align: right; white-space: nowrap;">
                    <div style="display: inline-flex; gap: 4px; align-items: center; justify-content: flex-end;">
                        <button class="btn btn-primary" onclick="window.BankSyncView.validateGhostRow('${g.csv_id}')" title="${window.i18n ? window.i18n.t('ghost_validate_single') || 'Valider' : 'Valider'}" style="font-size: 12px; padding: 0 8px; border-radius: 6px; height: 26px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 3px; white-space: nowrap;">
                            ✔ ${window.i18n ? window.i18n.t('ghost_validate_single') || 'Valider' : 'Valider'}
                        </button>
                        <button class="btn-action-icon" onclick="window.BankSyncView.openLinkGhostModal('${g.csv_id}')" title="${window.i18n ? window.i18n.t('ghost_link_single') || 'Lier à une opération existante' : 'Lier à une opération existante'}">
                            🔗
                        </button>
                        <button class="btn-action-icon" onclick="window.BankSyncView.editGhostRow('${g.csv_id}')" title="${window.i18n ? window.i18n.t('ghost_edit_single') || 'Modifier' : 'Modifier'}">
                            ✏️
                        </button>
                        <button class="btn-action-del" onclick="window.BankSyncView.dismissGhostRow('${g.csv_id}')" title="${window.i18n ? window.i18n.t('ghost_dismiss_single') || 'Ignorer' : 'Ignorer'}">
                            ✕
                        </button>
                    </div>
                </td>
            </tr>
            `;
        }).join('');

        const cardsHtml = ghosts.map(g => {
            const rawAmt = signedAmount(g);
            const absAmt = Math.abs(parseFloat(String(g.amount)) || rawAmt || 0);
            const isPositive = rawAmt >= 0;
            const amtFormatted = (isPositive ? '+ ' : '- ') + absAmt.toFixed(2) + ' €';
            const amtColor = isPositive ? 'var(--accent-success, #10b981)' : 'var(--text-main, #f87171)';
            const dateStr = g.date_operation ? String(g.date_operation).substring(0, 10) : '';
            const isSuggested = g.smart_suggested;
            const suggestedTip = (window.i18n ? window.i18n.t('smart_label_suggested') || 'Suggéré d’après votre historique' : 'Suggéré d’après votre historique').replace(/"/g, '&quot;');

            const comingBadge = g.is_coming
                ? `<span class="badge coming-badge" style="background: rgba(99, 102, 241, 0.15); color: #6366f1; font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin-left: 4px;" title="${(window.i18n ? window.i18n.t('bank_sync_coming_tooltip') : 'Opération non encore imputée par la banque').replace(/"/g, '&quot;')}">⏳ ${window.i18n ? window.i18n.t('bank_sync_coming_badge') : 'À venir'}</span>`
                : '';

            const resolvesBadge = g._resolves_diff
                ? `<span class="badge resolves-badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.35); font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin-left: 4px;" title="${(window.i18n ? window.i18n.t('bank_sync_resolves_diff_tooltip') : 'La validation de cette opération permettra d\'aligner le solde OmniBank sur celui de la banque.').replace(/"/g, '&quot;')}">🎯 ${window.i18n ? window.i18n.t('bank_sync_resolves_diff') : 'Résout l\'écart'}</span>`
                : '';

            const cardBorder = g._resolves_diff
                ? 'border-left: 3px solid #10b981; box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.3);'
                : 'border-left: 3px dashed #f59e0b;';

            const showRaw = g.raw_description && g.raw_description !== g.description;
            const rawSubHtml = showRaw ? `<div style="font-size: 12px; color: var(--text-muted); font-style: italic; margin-top: 2px; font-weight: normal; opacity: 0.85;">🏦 ${window.escapeHtml(g.raw_description ?? '')}</div>` : '';

            const gAccObj = (window.app?.accounts || []).find(x => x.id === g.account_id || x.name === g.account_name);
            const gAccColor = gAccObj?.color || '#3366ff';
            const gAccBadge = g.account_name ? `<span class="account-badge" style="border-color:${gAccColor}40; background:${gAccColor}18; color:${gAccColor};"><span class="acc-badge-dot" style="background:${gAccColor};"></span>${window.escapeHtml ? window.escapeHtml(g.account_name) : g.account_name}</span>` : '';

            return `
            <div id="ghostCard_${g.csv_id}" class="ghost-mobile-card" style="background: var(--bg-surface); border: 1px solid var(--border-color); ${cardBorder} border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; box-shadow: var(--shadow-sm);">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span class="badge ghost-badge" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px;">👻 ${window.i18n ? window.i18n.t('ghost_badge') || 'En ligne' : 'En ligne'}</span>${comingBadge}${resolvesBadge}
                        <span style="font-size: 12px; color: var(--text-muted);">${dateStr}</span>
                    </div>
                    <span style="font-size: 13px; font-weight: 800; color: ${amtColor};">${amtFormatted}</span>
                </div>
                <div style="font-size: 13px; font-weight: 600; color: var(--text-main); line-height: 1.3;">
                    <div style="display: flex; align-items: center; gap: 4px;">
                        <span>${window.escapeHtml(g.description ?? '')}</span>
                        ${this._renderSmartOriginIcon(g)}
                    </div>
                    ${rawSubHtml}
                </div>
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px;">
                    ${gAccBadge}
                    ${g.category ? `<span style="background: rgba(99, 102, 241, 0.12); color: var(--accent, #6366f1); padding: 1px 6px; border-radius: 4px; font-size: 12px; font-weight: 600;">🏷️ ${window.escapeHtml ? window.escapeHtml(g.category) : g.category}</span>` : `<span style="color: var(--text-muted); font-size: 12px; font-style: italic;">Sans catégorie</span>`}
                </div>
                <div style="display: flex; gap: 6px; align-items: center; margin-top: 4px; padding-top: 6px; border-top: 1px dashed var(--border-color);">
                    <button class="btn btn-primary" onclick="window.BankSyncView.validateGhostRow('${g.csv_id}')" style="flex: 1; font-size: 12px; padding: 6px 8px; border-radius: 6px; font-weight: 700; height: 32px; display: inline-flex; align-items: center; justify-content: center; gap: 4px;">
                        ✔ ${window.i18n ? window.i18n.t('ghost_validate_single') || 'Valider' : 'Valider'}
                    </button>
                    <button class="btn btn-secondary" onclick="window.BankSyncView.openLinkGhostModal('${g.csv_id}')" style="font-size: 12px; padding: 6px 10px; border-radius: 6px; height: 32px; display: inline-flex; align-items: center; justify-content: center; gap: 4px;" title="${window.i18n ? window.i18n.t('ghost_link_single') || 'Lier' : 'Lier'}">
                        🔗 ${window.i18n ? window.i18n.t('ghost_link_single_short') || 'Lier' : 'Lier'}
                    </button>
                    <button class="btn btn-secondary" onclick="window.BankSyncView.editGhostRow('${g.csv_id}')" style="font-size: 12px; padding: 6px 10px; border-radius: 6px; height: 32px; display: inline-flex; align-items: center; justify-content: center; gap: 4px;" title="${window.i18n ? window.i18n.t('ghost_edit_single') || 'Modifier' : 'Modifier'}">
                        ✏️
                    </button>
                    <button class="btn btn-secondary" onclick="window.BankSyncView.dismissGhostRow('${g.csv_id}')" style="font-size: 12px; padding: 6px 10px; border-radius: 6px; height: 32px; color: var(--text-muted); display: inline-flex; align-items: center; justify-content: center;" title="${window.i18n ? window.i18n.t('ghost_dismiss_single') || 'Ignorer' : 'Ignorer'}">
                        ✕
                    </button>
                </div>
            </div>
            `;
        }).join('');

        // ── Résumé pour l'en-tête replié ─────────────────────────────
        let summaryParts = [];
        if (confirmedMatchCount > 0) {
            const readyLbl = window.i18n ? window.i18n.t('bank_sync_ready_to_reconcile') || 'prête(s) à rapprocher' : 'prête(s) à rapprocher';
            summaryParts.push(`<strong style="color: #10b981;">${confirmedMatchCount}</strong> ${readyLbl}`);
        }
        if (hasGhosts) {
            summaryParts.push(`<strong>${totalCount}</strong> nouvelle(s)`);
        }
        if (hasDiscrepancy) {
            let totalDiff = 0;
            accsWithBalance.forEach(a => {
                const d = a.bank_balance! - a.local_reconciled_balance!;
                if (Math.abs(d) >= 0.005) totalDiff += d;
            });
            totalDiff = Math.round(totalDiff * 100) / 100;
            const diffFmt = (totalDiff > 0 ? '+' : '') + totalDiff.toFixed(2) + ' €';
            summaryParts.push(`⚠️ ${window.i18n ? window.i18n.t('bank_sync_balance_diff') || 'Écart' : 'Écart'} : ${diffFmt}`);
        }
        const summaryText = summaryParts.join(' • ');

        const chevron = isCollapsed ? '▶' : '▼';
        const containerBg = hasGhosts
            ? 'background: rgba(245, 158, 11, 0.06);'
            : 'background: rgba(99, 102, 241, 0.06);';
        const containerBorder = hasGhosts
            ? 'border: 1px dashed rgba(245, 158, 11, 0.35);'
            : 'border: 1px solid rgba(99, 102, 241, 0.25);';
        const headerIcon = hasGhosts ? '👻' : '📥';
        const headerTitle = hasGhosts
            ? (window.i18n ? window.i18n.t('ghost_box_title') || 'Opérations en ligne non enregistrées' : 'Opérations en ligne non enregistrées')
            : (window.i18n ? window.i18n.t('bank_sync_pending_box_title') || 'Synchronisation bancaire' : 'Synchronisation bancaire');

        const confirmedList = this.getConfirmedMatchesList(this._lastPendingSyncData);
        const ghostList = ghosts || this.getGhostTransactionsList(this._lastPendingSyncData);
        const confirmedTooltipTitle = window.i18n ? window.i18n.t('bank_btn_reconcile_confirmed_tooltip') || 'Opérations confirmées qui seront rapprochées' : 'Opérations confirmées qui seront rapprochées';
        const ghostTooltipTitle = window.i18n ? window.i18n.t('ghost_commit_all_tooltip') || 'Nouvelles opérations qui seront ajoutées' : 'Nouvelles opérations qui seront ajoutées';
        const confirmedTooltipHtml = this.renderOperationsTooltipHtml(confirmedTooltipTitle, confirmedList);
        const ghostsTooltipHtml = this.renderOperationsTooltipHtml(ghostTooltipTitle, ghostList);

        box.innerHTML = `
        <div class="ghost-rows-container" style="${containerBg} ${containerBorder} border-radius: 12px; padding: 12px 14px; margin-bottom: 4px;">
            <div onclick="window.BankSyncView.toggleGhostBox()" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; cursor: pointer; user-select: none;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span style="font-size: 14px; color: var(--text-muted); display: inline-block;">${chevron}</span>
                    <span style="font-size: 18px;">${headerIcon}</span>
                    <span style="font-size: 13px; font-weight: 700; color: var(--text-main);">
                        ${headerTitle}
                    </span>
                    ${hasGhosts ? `
                    <span class="badge" style="background: rgba(245, 158, 11, 0.2); color: #f59e0b; font-weight: 700; font-size: 12px; padding: 2px 8px; border-radius: 10px;">
                        ${totalCount}
                    </span>` : ''}
                    ${isCollapsed && summaryText ? `
                    <span style="font-size: 12px; color: var(--text-muted); margin-left: 4px;">
                        ${summaryText}
                    </span>` : ''}
                </div>
                <div class="ghost-box-header-btn-wrap" style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;" onclick="event.stopPropagation();">
                    ${confirmedMatchCount > 0 ? `
                    <div class="overview-bulk-wrapper">
                        <button class="btn btn-primary" onclick="window.BankSyncView.reconcileAllPending()" style="font-size: 12px; padding: 5px 12px; border-radius: 6px; font-weight: 700; height: 30px; display: inline-flex; align-items: center; gap: 4px;">
                            <span>⚡</span> <span>${window.i18n ? window.i18n.t('bank_btn_reconcile_confirmed') || 'Rapprocher' : 'Rapprocher'} (${confirmedMatchCount})</span>
                        </button>
                        ${confirmedTooltipHtml}
                    </div>` : ''}
                    ${hasGhosts ? `
                    <div class="overview-bulk-wrapper">
                        <button class="btn ${confirmedMatchCount > 0 ? 'btn-secondary' : 'btn-primary'} ghost-box-header-btn" onclick="window.BankSyncView.commitAllGhosts()" style="font-size: 12px; padding: 5px 14px; border-radius: 6px; font-weight: 600; height: 30px; display: inline-flex; align-items: center; gap: 6px;">
                            <span>📥</span> <span>${window.i18n ? window.i18n.t('ghost_commit_all') || 'Valider les nouvelles opérations' : 'Valider les nouvelles opérations'} (${totalCount})</span>
                        </button>
                        ${ghostsTooltipHtml}
                    </div>` : ''}
                    <button class="btn btn-secondary" onclick="window.BankSyncView.openPendingReviewModal(this)" style="font-size: 12px; padding: 5px 12px; border-radius: 6px; font-weight: 600; height: 30px; display: inline-flex; align-items: center; gap: 4px;" title="${window.i18n ? window.i18n.t('bank_sync_pending_review_tooltip') || 'Ouvrir la vue détaillée de revue et rapprochement' : 'Ouvrir la vue détaillée de revue et rapprochement'}">
                        <span>📋</span> <span>${window.i18n ? window.i18n.t('bank_sync_pending_review_btn') || 'Ouvrir la revue' : 'Ouvrir la revue'}</span>
                    </button>
                </div>
            </div>
            <div id="ghostBoxContent" style="${isCollapsed ? 'display: none;' : 'margin-top: 10px; max-height: min(45vh, 400px); overflow-y: auto; overflow-x: hidden; padding-right: 4px;'}">
                ${balanceBarsHtml}
                ${!hasGhosts && confirmedMatchCount > 0 ? `
                <div style="padding: 10px 14px; background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 8px; font-size: 12.5px; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span>✨</span>
                        <span><strong>${confirmedMatchCount}</strong> opération(s) rapprochée(s) avec succès. Cliquez sur <strong>Rapprocher (${confirmedMatchCount})</strong> ci-dessus pour finaliser la validation.</span>
                    </div>
                </div>
                ` : ''}
                ${hasGhosts ? `
            <!-- Vue Tableau Desktop -->
            <div class="ghost-desktop-table-wrapper">
                <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                    <thead>
                        <tr style="border-bottom: 1px solid rgba(245, 158, 11, 0.2); text-align: left; color: var(--text-muted); font-size: 12px;">
                            <th class="ghost-col-status" style="padding: 6px 10px; width: 140px;">${(window.i18n && window.i18n.t('th_status')) || 'Statut'}</th>
                            <th class="ghost-col-date" style="padding: 6px 10px; width: 95px;">${(window.i18n && window.i18n.t('th_date')) || 'Date'}</th>
                            <th class="ghost-col-desc" style="padding: 6px 10px;">${(window.i18n && window.i18n.t('col_description')) || 'Description'}</th>
                            <th class="ghost-col-account" style="padding: 6px 10px; width: 130px;">${(window.i18n && window.i18n.t('th_account')) || 'Compte'}</th>
                            <th class="ghost-col-category" style="padding: 6px 10px; width: 130px;">${(window.i18n && window.i18n.t('col_category')) || 'Catégorie'}</th>
                            <th class="ghost-col-amount" style="padding: 6px 10px; width: 100px; text-align: right;">${(window.i18n && window.i18n.t('col_amount')) || 'Montant'}</th>
                            <th class="ghost-col-actions" style="padding: 6px 10px; width: 165px; text-align: right;">${(window.i18n && window.i18n.t('th_actions')) || 'Actions'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>
            </div>
            <!-- Vue Cartes Mobile -->
            <div class="ghost-mobile-cards-wrapper">
                ${cardsHtml}
            </div>
                ` : ''}
            </div>
        </div>
        `;
    },

    toggleGhostBox() {
        const content = document.getElementById('ghostBoxContent');
        const isCurrentlyCollapsed = content ? content.style.display === 'none' : true;
        this._ghostBoxManualCollapse = !isCurrentlyCollapsed;
        const box = document.getElementById('ghostRowsBox');
        if (box && box.parentElement) {
            this.renderGhostBox(box.parentElement);
        }
    },
});
