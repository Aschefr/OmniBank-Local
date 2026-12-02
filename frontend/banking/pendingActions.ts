import {accountMapping} from '../accounts/accountMapping';
import {mountBalanceHeader} from './BalanceHeader';
import {controllerMethods} from '../controllerMethods';
import {errorMessage} from './vault';
import {signedAmount, type PendingAccount, type PendingData, type PendingOperation} from './pendingSummary';
import type {Connection} from './BankSyncScreen';

interface Target extends PendingOperation {
    id: number; amount: number; description: string; reconciliation_date?: string;
    from_account_id?: number; to_account_id?: number;
}
type Field = 'desc' | 'amount' | 'cat';
type Source = 'db' | 'online';
interface PendingHost {
    connections: Connection[]; ghostTransactions: PendingOperation[]; pendingAccounts: PendingAccount[];
    pendingMatches: Record<string,PendingOperation>; pendingDiscrepancies: Record<string,unknown>; totalDiscrepancies: number;
    _ghostCategoryCache: Record<string,PendingOperation>; _ghostCategorizing: boolean;
    _ghostBoxManualCollapse?: boolean; _inFlightPendingSyncPromise?: Promise<PendingData | null> | null;
    _lastPendingSyncData?: PendingData | null; _lastPendingSyncTime?: number; _isOpeningPendingReview?: boolean;
    _linkFromReviewContext?: {accountIndex: number; csvId: string} | null;
    activeConnId: number | null; previewData: PendingData | null; COOLDOWN_MS: number;
    addForceMatch(connId: number, csvId: string, dbId: number): void;
    ensureModalsExist(): void; isAIEnabled(): boolean;
    renderPendingSyncBox(data: PendingData): void; renderGhostBox(host: HTMLElement | null): void;
    showToast(message: string, type: string): void;
    getCachedPreview(id:number): {data: PendingData; timestamp:number} | null;
    saveCachedPreview(id:number, data: PendingData): void;
    openReviewModal(id:number, data:PendingData, accountId?:number | null, options?:object):Promise<void>;
    renderReviewTable(): void; triggerBackgroundSyncNow(): Promise<boolean>;
}

function fadeGhostRows(csvId: string) {
    const rowEls = [
        document.getElementById(`ovGhostRow_${csvId}`),
        document.getElementById(`ghostRow_${csvId}`),
        document.getElementById(`ghostCard_${csvId}`)
    ].filter((el): el is HTMLElement => el !== null);

    rowEls.forEach(el => {
        el.style.transition = 'opacity 0.2s, transform 0.2s';
        el.style.opacity = '0.15';
        el.style.transform = 'translateX(-10px)';
        el.style.pointerEvents = 'none';
    });
    return () => rowEls.forEach(el => {
        el.style.opacity = '1';
        el.style.transform = '';
        el.style.pointerEvents = '';
    });
}

export const pendingActions = controllerMethods<PendingHost>()({

    async loadPendingSync(force = false): Promise<PendingData | null> {
        if (!force && this._lastPendingSyncData && this._lastPendingSyncTime && (Date.now() - this._lastPendingSyncTime < 10000)) {
            const box = document.getElementById('bankPendingSyncBox');
            if (box && (!box.innerHTML || box.style.display === 'none')) {
                this.renderPendingSyncBox(this._lastPendingSyncData);
            }
            return this._lastPendingSyncData;
        }
        if (this._inFlightPendingSyncPromise) {
            return this._inFlightPendingSyncPromise;
        }

        this._inFlightPendingSyncPromise = (async () => {
            try {
                const data = await API.get<PendingData>('/api/bank-sync/pending');
                this.pendingMatches = data?.matches_by_tx_id || {};
                this.pendingDiscrepancies = data?.discrepancies_by_tx_id || {};
                this.totalDiscrepancies = data?.total_discrepancies || 0;

                // Dédupliquer les comptes défensivement
                const seenAccKeys = new Set();
                const uniquePendingAccs: PendingAccount[] = [];
                (data?.accounts || []).forEach(acc => {
                    const k = acc.account_id ? `id_${acc.account_id}` : `name_${(acc.account_name || acc.name || '').trim().toLowerCase()}`;
                    if (!seenAccKeys.has(k)) {
                        seenAccKeys.add(k);
                        uniquePendingAccs.push(acc);
                    }
                });
                this.pendingAccounts = uniquePendingAccs;

                // Extraire toutes les opérations fantômes (non encore rapprochées)
                this.ghostTransactions = [];
                this._ghostCategoryCache = this._ghostCategoryCache || {};
                const seenGhostKeys = new Set();
                if (this.pendingAccounts && this.pendingAccounts.length > 0) {
                    this.pendingAccounts.forEach(acc => {
                        const connId = acc.connection_id || 0;
                        const connLabel = acc.connection_label || '';
                        const accId = acc.account_id;
                        const accName = acc.account_name || acc.name || `Compte #${accId}`;
                        (acc.transactions || []).forEach(tx => {
                            if (!tx.is_reconciled && !tx.is_dismissed && !tx.is_auto_dismissed && !tx._excluded) {
                                const ghostKey = tx.csv_id || `${accId}_${tx.date_operation}_${tx.raw_amount}_${tx.description}`;
                                if (seenGhostKeys.has(ghostKey)) return;
                                seenGhostKeys.add(ghostKey);

                                const key = tx.raw_description || tx.description || '';
                                const cached = this._ghostCategoryCache[key];
                                const ghost = {
                                    ...tx,
                                    account_id: tx.account_id || accId,
                                    account_name: accName,
                                    connection_id: connId,
                                    connection_label: connLabel
                                };
                                if (cached) {
                                    if (cached.description) ghost.description = cached.description;
                                    if (cached.category && !ghost.category) ghost.category = cached.category;
                                    if (cached.smart_suggested) ghost.smart_suggested = true;
                                    if (cached.smart_source) ghost.smart_source = cached.smart_source;
                                }
                                this.ghostTransactions.push(ghost);
                            }
                        });
                    });
                }

                // Auto-catégorisation Smart Labels (local/instantané) et IA en tâche de fond (non bloquante)
                if (this.ghostTransactions.some(g => !g.category && g.description)) {
                    this.autoCategorizeGhosts().catch(e => console.warn('[BankSync] Erreur auto-catégorisation en arrière-plan:', e));
                }

                this._ghostBoxManualCollapse = undefined;
                this.renderPendingSyncBox(data);
                this._lastPendingSyncData = data;
                this._lastPendingSyncTime = Date.now();
                return data;
            } catch (e) {
                console.warn('[BankSync] Erreur chargement pending sync:', e);
                return null;
            } finally {
                this._inFlightPendingSyncPromise = null;
            }
        })();

        return this._inFlightPendingSyncPromise;
    },

    async autoCategorizeGhosts() {
        if (this._ghostCategorizing) return;
        const toCat = this.ghostTransactions.filter(g => !g.category && g.description);
        if (!toCat.length) return;
        this._ghostCategorizing = true;
        this._ghostCategoryCache = this._ghostCategoryCache || {};

        try {
            // 1. Résolution Smart Label locale instantanée (Règles & Historique)
            const rawLabels = Array.from(new Set(toCat.map(g => g.raw_description || g.description)));
            try {
                const smartRes = await API.post<{results: Record<string,{description: string; source: string; category?: string}>}>('/api/smart-labels/resolve-batch', { labels: rawLabels });
                if (smartRes && smartRes.results) {
                    this.ghostTransactions.forEach(g => {
                        const raw = g.raw_description || g.description || '';
                        const r = smartRes.results[raw];
                        if (r && (r.source === 'rule' || r.source === 'history')) {
                            g.description = r.description;
                            g.smart_suggested = true;
                            g.smart_source = r.source;
                            if (!g.category && r.category) {
                                g.category = r.category;
                            }
                            this._ghostCategoryCache[raw] = {
                                description: g.description,
                                category: g.category,
                                smart_suggested: true,
                                smart_source: r.source
                            };
                        }
                    });
                }
            } catch (errSmart) {
                console.warn('[BankSync] Erreur Smart Label batch:', errSmart);
            }

            // 2. Fallback IA pour les opérations restantes sans catégorie (si activée)
            if (this.isAIEnabled()) {
                const stillUncat = this.ghostTransactions.filter(g => !g.category && g.description);
                if (stillUncat.length > 0) {
                    const descriptions = Array.from(new Set(stillUncat.map(g => g.description)));
                    const res = await API.post<{categories: Record<string,string>}>('/api/ai/categorize_batch', { descriptions });
                    if (res && res.categories) {
                        this.ghostTransactions.forEach(g => {
                            if (!g.category && res.categories[g.description ?? '']) {
                                g.category = res.categories[g.description ?? ''];
                                const raw = g.raw_description || g.description || '';
                                this._ghostCategoryCache[raw] = {
                                    description: g.description,
                                    category: g.category,
                                    smart_suggested: true,
                                    smart_source: 'ai'
                                };
                            }
                        });
                    }
                }
            }

            // Re-render ghost box in current view
            const box = document.getElementById('ghostRowsBox');
            if (box && box.parentElement) {
                this.renderGhostBox(box.parentElement);
            }
            // Re-render unreconciled table in Vue d'ensemble if present
            if (window.OverviewView && typeof window.OverviewView._renderUnreconciled === 'function' && window.OverviewView._transactions) {
                window.OverviewView._renderUnreconciled(window.OverviewView._transactions);
            }
        } catch(e) {
            console.warn('[BankSync] Erreur auto-catégorisation des fantômes:', e);
        } finally {
            this._ghostCategorizing = false;
        }
    },

    async refreshActiveViews(highlightTxId: number | null = null) {
        await this.loadPendingSync(true);
        if (window.app && typeof window.app.refreshActiveView === 'function') {
            await window.app.refreshActiveView({ highlightTxId });
        }
        if (window.app && typeof window.app.refreshSidebar === 'function') {
            await window.app.refreshSidebar();
        }
        window.dispatchEvent(new CustomEvent('budgets:refresh'));
        window.dispatchEvent(new CustomEvent('bank_sync_completed'));
        window.dispatchEvent(new CustomEvent('transactions_updated'));
    },

    async validateGhostRow(csvId: string) {
        const ghost = this.ghostTransactions.find(g => g.csv_id === csvId);
        if (!ghost) return;

        const restoreRows = fadeGhostRows(csvId);

        try {
            const res = await API.post<{result?: {created_ids?: number[]; transactions?: {id: number}[]}}>('/api/bank-sync/commit-ghost', {
                connection_id: (typeof ghost.connection_id !== 'undefined' && ghost.connection_id !== null) ? ghost.connection_id : 0,
                transaction: ghost,
                user_name: window.app?.currentUser || null,
                lang: window.i18n?.currentLang || 'fr'
            });
            const createdTxId = res?.result?.created_ids?.[0] || res?.result?.transactions?.[0]?.id;
            if (createdTxId) {
                if (window.TimelineView) window.TimelineView._pendingHighlightTxId = createdTxId;
                if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = createdTxId;
                if (window.OverviewView) window.OverviewView._pendingHighlightTxId = createdTxId;
            }
            this.ghostTransactions = this.ghostTransactions.filter(g => g.csv_id !== csvId);
            this.showToast(window.i18n ? window.i18n.t('ghost_validated') || 'Opération validée' : 'Opération validée', 'success');
            await this.refreshActiveViews(createdTxId);
        } catch (err) {
            restoreRows();
            this.showToast('Erreur validation : ' + (errorMessage(err)), 'error');
        }
    },

    async dismissGhostRow(csvId: string) {
        const restoreRows = fadeGhostRows(csvId);

        try {
            await API.post(`/api/bank-sync/dismiss-ghost/${encodeURIComponent(csvId)}`);
            this.ghostTransactions = this.ghostTransactions.filter(g => g.csv_id !== csvId);
            this.showToast(window.i18n ? window.i18n.t('ghost_dismissed') || 'Opération ignorée' : 'Opération ignorée', 'info');
            await this.refreshActiveViews();
        } catch (err) {
            restoreRows();
            this.showToast('Erreur : ' + (errorMessage(err)), 'error');
        }
    },

    editGhostRow(csvId: string) {
        const ghost = this.ghostTransactions.find(g => g.csv_id === csvId);
        if (!ghost) return;
        if (window.FormView && typeof window.FormView.openGhost === 'function') {
            window.FormView.openGhost(ghost);
        }
    },

    async commitAllGhosts() {
        const count = this.ghostTransactions.length;
        if (count === 0) {
            this.showToast('Aucune nouvelle opération à valider.', 'info');
            return;
        }
        const confirmMsg = (window.i18n ? window.i18n.t('ghost_commit_all_confirm') || 'Valider {count} nouvelle(s) opération(s) d\'un seul coup ?' : 'Valider {count} nouvelle(s) opération(s) d\'un seul coup ?').replace('{count}', String(count));
        if (typeof showInlineConfirm === 'function') {
            const ok = await showInlineConfirm(window.i18n ? window.i18n.t('title_confirmation') || 'Confirmation' : 'Confirmation', confirmMsg);
            if (!ok) return;
        }
        try {
            const res = await API.post<{created_ids?: number[]; committed_count?: number}>('/api/bank-sync/commit-all-ghosts', {
                user_name: window.app?.currentUser || null,
                lang: window.i18n?.currentLang || 'fr'
            });
            const committed = res?.committed_count || count;
            const firstCreatedId = res?.created_ids?.[0];
            if (firstCreatedId) {
                if (window.TimelineView) window.TimelineView._pendingHighlightTxId = firstCreatedId;
                if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = firstCreatedId;
                if (window.OverviewView) window.OverviewView._pendingHighlightTxId = firstCreatedId;
            }
            const toastMsg = (window.i18n ? window.i18n.t('ghost_committed_success') || '{count} opération(s) validée(s) avec succès' : '{count} opération(s) validée(s) avec succès').replace('{count}', String(committed));
            this.showToast(toastMsg, 'success');
            this.ghostTransactions = [];
            await this.refreshActiveViews(firstCreatedId);
        } catch (err) {
            this.showToast('Erreur validation en lot : ' + (errorMessage(err)), 'error');
        }
    },

    async _firstStatementNeeded(connId: number | null) {
        const conns = await API.get<Connection[]>('/api/bank-sync/connections').catch(() => []);
        const mapped = (conns || []).filter(c => c.is_active
            && (!connId || connId === -1 || c.id === connId)
            && Object.keys(accountMapping(c.account_mapping)).length > 0);
        // Une tentative toute récente sans résultat : cliquer de nouveau ne doit pas rappeler la banque en boucle
        const recent = (c: Connection) => c.last_sync_at && Date.now() - new Date(c.last_sync_at).getTime() < this.COOLDOWN_MS;
        return mapped.length > 0 && !mapped.some(recent);
    },

    async openLastStatementModal(connId: number | null = null) {
        if (this._isOpeningPendingReview) return;
        this._isOpeningPendingReview = true;
        try {
            this.ensureModalsExist();
            const url = (connId && connId !== -1)
                ? `/api/bank-sync/last-statement?conn_id=${connId}`
                : '/api/bank-sync/last-statement';
            const statementData = await API.get<PendingData>(url);
            let pendingData = null;
            try {
                pendingData = await API.get<PendingData>('/api/bank-sync/pending');
            } catch (_) {}

            const hasStmt = statementData && statementData.accounts && statementData.accounts.length > 0;
            const hasPend = pendingData && pendingData.accounts && pendingData.accounts.length > 0;

            if (!hasStmt && !hasPend) {
                // Aucune copie à montrer : le seul cas où consulter justifie un vrai relevé
                if (await this._firstStatementNeeded(connId)) {
                    this.showToast(window.i18n.t('bank_sync_first_statement'), 'info');
                    await this.triggerBackgroundSyncNow();
                    return;
                }
                this.showToast(window.i18n ? window.i18n.t('bank_sync_no_statement_available') || 'Aucun relevé récent enregistré.' : 'Aucun relevé récent enregistré.', 'info');
                return;
            }

            const targetConnId = connId || statementData?.conn_id || (pendingData?.accounts?.[0]?.connection_id) || 1;
            await this.openReviewModal(targetConnId, pendingData || { accounts: [] }, null, {
                initialMode: 'statement',
                statementData: statementData
            });
        } catch (e) {
            console.error('[BankSync] Erreur ouverture dernier relevé:', e);
            this.showToast('Erreur ouverture dernier relevé : ' + (errorMessage(e) || e), 'error');
        } finally {
            this._isOpeningPendingReview = false;
        }
    },

    async openPendingReviewModal(triggerEl: HTMLElement | null = null, targetAccountId: number | null = null, preferredConnId: number | null = null) {
        if (this._isOpeningPendingReview) return;
        this._isOpeningPendingReview = true;

        let btn = triggerEl;
        if (!btn && typeof event !== 'undefined' && event) {
            btn = (event.currentTarget instanceof HTMLElement ? event.currentTarget : (event.target instanceof HTMLElement ? event.target.closest('button') : null));
        }
        if (!btn) {
            btn = document.getElementById('btnMobilePendingSync');
        }

        let origContent = null;
        if (btn) {
            btn.classList.add('loading');
            btn.style.pointerEvents = 'none';
            btn.style.opacity = '0.85';
            origContent = btn.innerHTML;
            btn.innerHTML = `
                <span class="btn-spinner" style="display:inline-block; width:13px; height:13px; border:2px solid currentColor; border-top-color:transparent; border-radius:50%; animation:spin 0.8s linear infinite; vertical-align: middle;"></span>
                <span>${window.i18n ? window.i18n.t('loading') || 'Chargement...' : 'Chargement...'}</span>
            `;
        }

        try {
            this.ensureModalsExist();
            let data = null;
            try {
                data = await API.get<PendingData>('/api/bank-sync/pending');
            } catch (_) {}

            let statementData = null;
            try {
                const stmtUrl = (preferredConnId && preferredConnId !== -1)
                    ? `/api/bank-sync/last-statement?conn_id=${preferredConnId}`
                    : '/api/bank-sync/last-statement';
                statementData = await API.get<PendingData>(stmtUrl);
            } catch (_) {}

            const hasPendingTxs = (data?.accounts || []).some(acc =>
                (acc.transactions || []).some(tx => !tx._excluded && !tx.is_dismissed && !tx.is_auto_dismissed && (!tx.is_reconciled || !tx.already_reconciled || tx.is_coming))
            );
            const hasStatementTxs = (statementData?.accounts || []).some(acc => (acc.transactions || []).length > 0);

            if (hasPendingTxs || hasStatementTxs) {
                const firstConnId = preferredConnId || (data?.accounts?.[0]?.connection_id != null ? data.accounts[0].connection_id : (statementData?.conn_id != null ? statementData.conn_id : (this.connections?.[0]?.id || 1)));
                const isCsv = firstConnId === -1;
                await this.openReviewModal(firstConnId, {
                    _source: isCsv ? 'csv_import' : 'bank_sync',
                    connection_id: firstConnId,
                    accounts: data?.accounts || []
                }, targetAccountId, {
                    initialMode: hasPendingTxs ? 'pending' : 'statement',
                    statementData: statementData
                });
                return;
            }

            // Fallback : vérifier le cache local des connexions actives
            if (this.connections && this.connections.length > 0) {
                for (const conn of this.connections) {
                    const cached = this.getCachedPreview(conn.id);
                    if (cached && cached.data && cached.data.accounts && cached.data.accounts.length > 0) {
                        await this.openReviewModal(conn.id, cached.data, targetAccountId);
                        return;
                    }
                }
            }

            this.showToast(window.i18n ? window.i18n.t('bank_sync_no_statement_available') || 'Aucun relevé récent enregistré.' : 'Aucun relevé récent enregistré.', 'info');
        } catch (e) {
            console.error('[BankSync] Erreur ouverture des opérations en attente:', e);
            this.showToast('Erreur ouverture des opérations en attente : ' + (errorMessage(e) || e), 'error');
        } finally {
            if (btn && origContent !== null) {
                btn.classList.remove('loading');
                btn.style.pointerEvents = '';
                btn.style.opacity = '';
                btn.innerHTML = origContent;
            }
            this._isOpeningPendingReview = false;
        }
    },

    // ── RAPPROCHEMENT EN 1 CLIC (Depuis Dashboard ou Historique) ─────
    async reconcileFast(txId: number) {
        try {
            const ovRow = document.getElementById(`ovRow_${txId}`);
            if (ovRow) {
                ovRow.style.transition = 'opacity 0.2s, transform 0.2s';
                ovRow.style.opacity = '0.15';
                ovRow.style.transform = 'translateX(-10px)';
                ovRow.style.pointerEvents = 'none';
            }

            const res = await API.post(`/api/bank-sync/reconcile-fast/${txId}`);
            this.showToast(window.i18n ? window.i18n.t('bank_sync_reconciled_success') || 'Opération rapprochée avec succès !' : 'Opération rapprochée avec succès !', 'success');

            // Retirer de pendingMatches localement
            if (this.pendingMatches && this.pendingMatches[txId]) {
                delete this.pendingMatches[txId];
            }

            if (window.TimelineView) window.TimelineView._pendingHighlightTxId = txId;
            if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = txId;
            if (window.OverviewView) window.OverviewView._pendingHighlightTxId = txId;

            await this.refreshActiveViews();
        } catch (err) {
            const ovRow = document.getElementById(`ovRow_${txId}`);
            if (ovRow) {
                ovRow.style.opacity = '1';
                ovRow.style.transform = '';
                ovRow.style.pointerEvents = '';
            }
            this.showToast('Erreur rapprochement : ' + (errorMessage(err)), 'error');
        }
    },

    async reconcileAllPending() {
        try {
            const res = await API.post<{reconciled_count: number}>('/api/bank-sync/reconcile-all-pending');
            const count = res?.reconciled_count || 0;
            this.showToast(`${count} opération(s) rapprochée(s) avec succès !`, 'success');
            this.pendingMatches = {};

            await this.refreshActiveViews();
        } catch (err) {
            this.showToast('Erreur : ' + (errorMessage(err)), 'error');
        }
    },

    // ── AJUSTEMENT DU SOLDE EN 1 CLIC (Gestion des écarts sans opération) ──
    _adjustTargetAccountId: null as number | null,
    _adjustDelta: 0,
    _adjustBankBalance: 0,
    _adjustLocalBalance: 0,

    openBalanceAdjustModal(accountId: number, accountName: string, bankBalance: number, localBalance: number, delta: number) {
        this.ensureModalsExist();
        this._adjustTargetAccountId = accountId;
        this._adjustDelta = delta;
        this._adjustBankBalance = bankBalance;
        this._adjustLocalBalance = localBalance;

        const modal = document.getElementById('balanceAdjustModal');
        if (!modal) return;

        // Traduire dynamiquement le DOM de la modale selon la langue courante
        if (window.i18n && typeof window.i18n.translateDOM === 'function') {
            window.i18n.translateDOM(modal);
        }

        const diffFormatted = (delta > 0 ? '+' : '') + delta.toFixed(2) + ' €';
        const isPositive = delta >= 0;

        const headerEl = document.getElementById('balanceAdjustModalHeader');
        if (headerEl) {
            const diffLabel = window.i18n ? window.i18n.t('bank_sync_balance_diff', 'Écart') : 'Écart';
            const bankLabel = window.i18n ? window.i18n.t('modal_adjust_header_bank_bal', 'Solde banque') : 'Solde banque';
            const localLabel = window.i18n ? window.i18n.t('modal_adjust_header_local_bal', 'Solde rapproché actuel') : 'Solde rapproché actuel';

            mountBalanceHeader(headerEl, {accountName, diffLabel, bankLabel, localLabel, diffFormatted, bankBalance, localBalance});
        }

        const btnInit = document.getElementById('btnAdjustInitialBalance');
        if (btnInit) {
            const initBtnPattern = window.i18n ? window.i18n.t('modal_adjust_opt_initial_btn', '🎯 Ajuster le solde initial ({diff})') : '🎯 Ajuster le solde initial ({diff})';
            btnInit.textContent = initBtnPattern.includes('{diff}') ? initBtnPattern.replace('{diff}', diffFormatted) : `${initBtnPattern} (${diffFormatted})`;
        }

        const btnTx = document.getElementById('btnAdjustCreateTx');
        if (btnTx) {
            const txBtnPattern = window.i18n ? window.i18n.t('modal_adjust_opt_tx_btn', '📝 Créer l\'opération rapprochée ({diff})') : '📝 Créer l\'opération rapprochée ({diff})';
            btnTx.textContent = txBtnPattern.includes('{diff}') ? txBtnPattern.replace('{diff}', diffFormatted) : `${txBtnPattern} (${diffFormatted})`;
        }

        const descInput = document.querySelector<HTMLInputElement>('#balanceAdjustTxDesc');
        if (descInput) {
            const defaultInterest = window.i18n ? window.i18n.t('modal_adjust_tx_default_interest', 'Intérêts annuels') : 'Intérêts annuels';
            const defaultFee = window.i18n ? window.i18n.t('modal_adjust_tx_default_fee', 'Régularisation bancaire') : 'Régularisation bancaire';
            descInput.value = isPositive ? defaultInterest : defaultFee;
        }

        const catSelect = document.querySelector<HTMLSelectElement>('#balanceAdjustTxCategory');
        if (catSelect) {
            const rawCategories = window.app?.categoriesList || [];
            const catNames = rawCategories.length > 0
                ? rawCategories.map(c => typeof c === 'string' ? c : c?.name).filter(Boolean)
                : ['Intérêts', 'Épargne', 'Frais bancaires', 'Autre'];
            catSelect.innerHTML = catNames.map(cat => `<option value="${window.escapeHtml ? window.escapeHtml(cat) : cat}">${window.escapeHtml ? window.escapeHtml(cat) : cat}</option>`).join('');
            if (isPositive && catNames.includes('Intérêts')) {
                catSelect.value = 'Intérêts';
            } else if (isPositive && catNames.includes('Épargne')) {
                catSelect.value = 'Épargne';
            } else if (!isPositive && catNames.includes('Frais bancaires')) {
                catSelect.value = 'Frais bancaires';
            }
        }

        modal.style.display = 'flex';
    },

    closeBalanceAdjustModal() {
        const modal = document.getElementById('balanceAdjustModal');
        if (modal) modal.style.display = 'none';
        this._adjustTargetAccountId = null;
    },

    async submitBalanceAdjustment(mode: string) {
        if (!this._adjustTargetAccountId) return;
        const accId = this._adjustTargetAccountId;
        const delta = this._adjustDelta;

        const payload = {
            mode: mode,
            delta: delta,
            transaction_date: new Date().toISOString().split('T')[0],
            transaction_description: document.querySelector<HTMLInputElement>('#balanceAdjustTxDesc')?.value || (delta >= 0 ? 'Intérêts annuels' : 'Régularisation bancaire'),
            transaction_category: document.querySelector<HTMLSelectElement>('#balanceAdjustTxCategory')?.value || (delta >= 0 ? 'Intérêts' : 'Frais bancaires')
        };

        try {
            const res = await API.post<{action_id?: number}>(`/api/accounts/${accId}/reconcile-balance-delta`, payload);
            this.closeBalanceAdjustModal();
            const successMsg = window.i18n ? window.i18n.t('toast_balance_adjusted_success') || 'Solde du compte ajusté avec succès !' : 'Solde du compte ajusté avec succès !';
            if (typeof showUndoToast === 'function' && res.action_id) {
                showUndoToast(successMsg, res.action_id, () => this.refreshActiveViews());
            } else {
                this.showToast(successMsg, 'success');
            }
            await this.refreshActiveViews();
        } catch (err) {
            console.error('[BankSync] Erreur ajustement solde:', err);
            this.showToast('Erreur lors de l\'ajustement du solde : ' + (errorMessage(err)), 'error');
        }
    },


    // ── LIAISON MANUELLE GHOST -> TRANSACTION DB ─────────────────────
    _linkGhostCurrentGhost: null as PendingOperation | null,
    _linkGhostSelectedTarget: null as Target | null,
    _linkGhostFieldSources: { desc: 'db', amount: 'online', cat: 'db' } as Record<Field, Source>,
    _linkGhostDebounceTimer: undefined as number | undefined,

    async openLinkGhostModal(csvId: string) {
        this.ensureModalsExist();
        const ghost = this.ghostTransactions.find(g => g.csv_id === csvId);
        if (!ghost) return;

        this._linkGhostCurrentGhost = ghost;
        this._linkGhostSelectedTarget = null;
        this._linkGhostFieldSources = { desc: 'db', amount: 'online', cat: 'db' };

        const modal = document.getElementById('linkGhostModal');
        if (!modal) return;

        if (window.i18n && typeof window.i18n.translateDOM === 'function') {
            window.i18n.translateDOM(modal);
        }

        // Peupler la liste des catégories filtrée par type d'opération
        const catSelect = document.querySelector<HTMLSelectElement>('#linkFinalCategory');
        if (catSelect) {
            let catNames: string[] = [];
            try {
                if (!window.app?.categoriesList || !window.app.categoriesList.length) {
                    window.app = window.app || {};
                    window.app.categoriesList = await API.get('/api/categories/');
                }
                const rawAmt = signedAmount(ghost);
                const isDebit = rawAmt < 0;
                const allowedTypes = isDebit ? ['expense_var', 'expense_fixed'] : ['income'];
                const filteredCats = (window.app?.categoriesList || []).filter(c => !c.is_closed && allowedTypes.includes(c.type));
                catNames = filteredCats.map(c => c.name);
            } catch (_) {}
            if (!catNames.length) {
                catNames = (Number(ghost.raw_amount || 0) < 0) ? ['Alimentation', 'Loisirs', 'Transport', 'Logement', 'Autre'] : ['Salaire', 'Autre'];
            }
            catNames = Array.from(new Set(catNames)).sort((a, b) => a.localeCompare(b));
            catSelect.innerHTML = `<option value="">-- ${window.i18n ? window.i18n.t('no_category') || 'Sans catégorie' : 'Sans catégorie'} --</option>` + catNames.map(cat => `<option value="${window.escapeHtml ? window.escapeHtml(cat) : cat}">${window.escapeHtml ? window.escapeHtml(cat) : cat}</option>`).join('');
        }

        // Rendu du résumé de l'opération fantôme source
        const summaryEl = document.getElementById('linkGhostSourceSummary');
        if (summaryEl) {
            const rawAmt = signedAmount(ghost);
            const isPositive = rawAmt >= 0;
            const absAmt = Math.abs(parseFloat(String(ghost.amount)) || rawAmt || 0);
            const amtFmt = (isPositive ? '+ ' : '- ') + absAmt.toFixed(2) + ' €';
            const amtColor = isPositive ? 'var(--accent-success, #10b981)' : 'var(--text-main, #f87171)';
            const dateStr = ghost.date_operation ? String(ghost.date_operation).substring(0, 10) : '';

            summaryEl.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px; margin-bottom: 6px;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span class="badge ghost-badge" style="background: rgba(245, 158, 11, 0.2); color: #f59e0b; font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px;">👻 ${window.i18n ? window.i18n.t('ghost_badge') || 'En ligne' : 'En ligne'}</span>
                        <span style="font-weight: 700; font-size: 13px; color: var(--text-main);">${window.escapeHtml ? window.escapeHtml(ghost.description ?? '') : ghost.description}</span>
                    </div>
                    <span style="font-weight: 800; font-size: 14px; color: ${amtColor};">${amtFmt}</span>
                </div>
                <div style="display: flex; gap: 12px; font-size: 12px; color: var(--text-muted); flex-wrap: wrap;">
                    <span>📅 ${dateStr}</span>
                    <span>•</span>
                    <span>💳 ${window.escapeHtml ? window.escapeHtml(ghost.account_name || '') : (ghost.account_name || '')}</span>
                    ${ghost.raw_description && ghost.raw_description !== ghost.description ? `<span>•</span><span style="font-style: italic;">🏦 ${window.escapeHtml ? window.escapeHtml(ghost.raw_description) : ghost.raw_description}</span>` : ''}
                </div>
            `;
        }

        // Réinitialiser le panneau de résolution et le bouton
        const resPanel = document.getElementById('linkGhostResolutionPanel');
        if (resPanel) resPanel.style.display = 'none';
        const btnSubmit = document.querySelector<HTMLButtonElement>('#btnSubmitLinkGhost');
        if (btnSubmit) btnSubmit.disabled = true;

        const searchInput = document.querySelector<HTMLInputElement>('#linkGhostSearchInput');
        if (searchInput) {
            searchInput.value = '';
        }

        modal.style.display = 'flex';

        // Lancer la recherche initiale (non rapprochées en priorité sur le compte)
        this.searchDbTransactions('', ghost.account_id, true);
    },

    closeLinkGhostModal() {
        const modal = document.getElementById('linkGhostModal');
        if (modal) modal.style.display = 'none';
        this._linkGhostCurrentGhost = null;
        this._linkGhostSelectedTarget = null;
        this._linkFromReviewContext = null;
    },

    onLinkGhostSearchInput() {
        if (this._linkGhostDebounceTimer) clearTimeout(this._linkGhostDebounceTimer);
        this._linkGhostDebounceTimer = window.setTimeout(() => {
            const searchInput = document.querySelector<HTMLInputElement>('#linkGhostSearchInput');
            const query = searchInput ? searchInput.value.trim() : '';
            const unrecCheck = document.querySelector<HTMLInputElement>('#linkGhostUnrecOnly');
            const unrecOnly = unrecCheck ? unrecCheck.checked : false;
            const accId = this._linkGhostCurrentGhost ? this._linkGhostCurrentGhost.account_id : null;
            this.searchDbTransactions(query, accId, unrecOnly);
        }, 200);
    },

    async searchDbTransactions(query: string, accountId?: number | null, unrecOnly = true) {
        const listEl = document.getElementById('linkGhostResultsList');
        if (!listEl) return;
        listEl.innerHTML = `<div style="padding: 12px; text-align: center; color: var(--text-muted); font-size: 12px;">Chargement...</div>`;

        try {
            let url = `/api/transactions/?limit=40&order=asc`;
            if (accountId) url += `&account_id=${accountId}`;
            if (unrecOnly) url += `&unreconciled_only=true`;
            if (query) url += `&search=${encodeURIComponent(query)}`;

            const results = await API.get<Target[]>(url);
            // Tri chronologique croissant (les dates les plus proches / anciennes en premier)
            const sortedResults = (results || []).slice().sort((a, b) => {
                const cmp = (a.date_operation || '').localeCompare(b.date_operation || '');
                if (cmp !== 0) return cmp;
                return (a.id || 0) - (b.id || 0);
            });
            this.renderLinkGhostResults(sortedResults);
        } catch (err) {
            console.error('[BankSync] Erreur recherche transactions pour liaison:', err);
            listEl.innerHTML = `<div style="padding: 12px; text-align: center; color: #ef4444; font-size: 12px;">Erreur lors de la recherche</div>`;
        }
    },

    renderLinkGhostResults(transactions: Target[]) {
        const listEl = document.getElementById('linkGhostResultsList');
        if (!listEl) return;

        if (!transactions || transactions.length === 0) {
            const noResTxt = window.i18n ? window.i18n.t('ghost_link_no_results') || 'Aucune opération trouvée dans la base de données.' : 'Aucune opération trouvée dans la base de données.';
            listEl.innerHTML = `<div style="padding: 14px; text-align: center; color: var(--text-muted); font-size: 12px;">${noResTxt}</div>`;
            return;
        }

        const selectedId = this._linkGhostSelectedTarget ? this._linkGhostSelectedTarget.id : null;

        listEl.innerHTML = transactions.map(tx => {
            const isSel = selectedId === tx.id;
            const isRec = !!tx.reconciliation_date;
            const dateStr = tx.date_operation ? String(tx.date_operation).substring(0, 10) : '';
            const amtFmt = (tx.amount || 0).toFixed(2) + ' €';
            const bgStyle = isSel
                ? 'background: rgba(99, 102, 241, 0.18); border: 1px solid var(--accent, #6366f1);'
                : 'background: var(--bg-surface, var(--bg-base)); border: 1px solid var(--border-color);';

            const recBadge = isRec
                ? `<span style="font-size: 12px; background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 1px 5px; border-radius: 4px; font-weight: 700;">🟢 ${window.i18n ? window.i18n.t('ghost_link_status_reconciled') || 'Rapprochée' : 'Rapprochée'}</span>`
                : `<span style="font-size: 12px; background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 1px 5px; border-radius: 4px; font-weight: 700;">⚪ ${window.i18n ? window.i18n.t('ghost_link_status_unreconciled') || 'Non rapprochée' : 'Non rapprochée'}</span>`;

            // Compte associé à la transaction en base
            const txAccId = tx.from_account_id || tx.to_account_id;
            const txAccObj = (window.app?.accounts || []).find(a => a.id === txAccId);
            const txAccColor = txAccObj?.color || '#3366ff';
            const txAccBadge = txAccObj ? `<span class="account-badge" style="border-color:${txAccColor}40; background:${txAccColor}18; color:${txAccColor}; font-size:12px; padding:1px 6px; height:20px;"><span class="acc-badge-dot" style="background:${txAccColor}; width:5px; height:5px;"></span>${window.escapeHtml ? window.escapeHtml(txAccObj.name) : txAccObj.name}</span>` : '';

            // Libellé original / brut si présent
            const showRaw = tx.raw_description && tx.raw_description !== tx.description;
            const rawSubHtml = showRaw
                ? `<div style="font-size: 12px; color: var(--text-muted); font-style: italic; margin-top: 2px; opacity: 0.85;">🏦 ${window.escapeHtml ? window.escapeHtml(tx.raw_description ?? '') : tx.raw_description}</div>`
                : '';

            return `
                <div onclick="window.BankSyncView.selectLinkTarget(${tx.id})" style="${bgStyle} border-radius: 8px; padding: 8px 12px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 10px; transition: all 0.15s ease;" onmouseenter="if(!this.dataset.selected) this.style.borderColor='var(--accent, #6366f1)';" onmouseleave="if(!this.dataset.selected) this.style.borderColor='${isSel ? 'var(--accent, #6366f1)' : 'var(--border-color)'}';" ${isSel ? 'data-selected="true"' : ''}>
                    <div style="display: flex; flex-direction: column; gap: 2px; overflow: hidden; flex: 1;">
                        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                            <span style="font-weight: 700; font-size: 12.5px; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${window.escapeHtml ? window.escapeHtml(tx.description) : tx.description}</span>
                            ${recBadge}
                            ${txAccBadge}
                        </div>
                        ${rawSubHtml}
                        <div style="font-size: 12px; color: var(--text-muted); display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                            <span>📅 ${dateStr}</span>
                            ${tx.category ? `<span>• 🏷️ ${window.escapeHtml ? window.escapeHtml(tx.category) : tx.category}</span>` : ''}
                        </div>
                    </div>
                    <div style="font-weight: 800; font-size: 13px; color: var(--text-main); white-space: nowrap;">
                        ${amtFmt}
                    </div>
                </div>
            `;
        }).join('');
    },

    async selectLinkTarget(txId: number) {
        try {
            const tx = await API.get<Target>(`/api/transactions/${txId}`);
            if (!tx) return;
            this._linkGhostSelectedTarget = tx;

            // Re-render pour mettre à jour la sélection visuelle
            const searchInput = document.querySelector<HTMLInputElement>('#linkGhostSearchInput');
            const query = searchInput ? searchInput.value.trim() : '';
            const unrecCheck = document.querySelector<HTMLInputElement>('#linkGhostUnrecOnly');
            const unrecOnly = unrecCheck ? unrecCheck.checked : false;
            const accId = this._linkGhostCurrentGhost ? this._linkGhostCurrentGhost.account_id : null;
            await this.searchDbTransactions(query, accId, unrecOnly);

            const resPanel = document.getElementById('linkGhostResolutionPanel');
            if (resPanel) resPanel.style.display = 'flex';

            const btnSubmit = document.querySelector<HTMLButtonElement>('#btnSubmitLinkGhost');
            if (btnSubmit) btnSubmit.disabled = false;

            // Sens par défaut :
            // - Libellé : DB
            // - Montant : En ligne (Ghost)
            // - Catégorie : DB (ou Ghost si DB n'en a pas)
            this._linkGhostFieldSources = {
                desc: 'db',
                amount: 'online',
                cat: tx.category ? 'db' : (this._linkGhostCurrentGhost?.category ? 'online' : 'db')
            };

            this.setLinkFieldSource('desc', this._linkGhostFieldSources.desc);
            this.setLinkFieldSource('amount', this._linkGhostFieldSources.amount);
            this.setLinkFieldSource('cat', this._linkGhostFieldSources.cat);

            const dateInput = document.querySelector<HTMLInputElement>('#linkFinalReconDate');
            if (dateInput) {
                dateInput.value = new Date().toISOString().split('T')[0];
            }
        } catch (e) {
            console.error('[BankSync] Erreur sélection transaction cible:', e);
        }
    },

    setLinkFieldSource(field: Field, source: Source) {
        this._linkGhostFieldSources[field] = source;
        const ghost = this._linkGhostCurrentGhost;
        const target = this._linkGhostSelectedTarget;
        if (!ghost || !target) return;

        if (field === 'desc') {
            const val = source === 'db' ? target.description : (ghost.description || ghost.raw_description || '');
            const input = document.querySelector<HTMLInputElement>('#linkFinalDesc');
            if (input) input.value = val;
            const hintEl = document.getElementById('linkDescOriginalHint');
            if (hintEl) {
                if (source === 'db') {
                    const rawDesc = ghost.raw_description || ghost.description;
                    if (rawDesc && rawDesc !== val) {
                        hintEl.innerHTML = `🏦 Libellé en ligne (banque) : <span style="color:var(--text-main); font-style:italic;">${window.escapeHtml ? window.escapeHtml(rawDesc) : rawDesc}</span>`;
                    } else {
                        hintEl.innerHTML = '';
                    }
                } else {
                    if (target.description && target.description !== val) {
                        hintEl.innerHTML = `💾 Libellé OmniBank (base) : <span style="color:var(--text-main); font-style:italic;">${window.escapeHtml ? window.escapeHtml(target.description) : target.description}</span>`;
                    } else {
                        hintEl.innerHTML = '';
                    }
                }
            }
        } else if (field === 'amount') {
            const ghostRawAmt = signedAmount(ghost);
            const ghostAbsAmt = Math.abs(parseFloat(String(ghost.amount)) || ghostRawAmt || 0);
            const val = source === 'db' ? (parseFloat(String(target.amount)) || 0) : ghostAbsAmt;
            const input = document.querySelector<HTMLInputElement>('#linkFinalAmount');
            if (input) input.value = val ? val.toFixed(2) : '';
        } else if (field === 'cat') {
            const val = (source === 'db' ? (target.category || '') : (ghost.category || '')).trim();
            const select = document.querySelector<HTMLSelectElement>('#linkFinalCategory');
            if (select) {
                if (val) {
                    let matchingOpt = Array.from(select.options).find(o => o.value.toLowerCase() === val.toLowerCase());
                    if (!matchingOpt) {
                        matchingOpt = document.createElement('option');
                        matchingOpt.value = val;
                        matchingOpt.textContent = val;
                        select.appendChild(matchingOpt);
                    }
                    select.value = matchingOpt.value;
                } else {
                    select.value = '';
                }
            }
        }

        this.updateLinkPillStyles(field, source);
    },

    updateLinkPillStyles(field: Field, source: Source) {
        const activeStyle = 'background: var(--accent, #6366f1); color: #ffffff; border: 1px solid var(--accent, #6366f1); font-weight: 700; padding: 2px 8px; border-radius: 4px; font-size: 12px; cursor: pointer;';
        const inactiveStyle = 'background: var(--bg-base); color: var(--text-muted); border: 1px solid var(--border-color); font-weight: 500; padding: 2px 8px; border-radius: 4px; font-size: 12px; cursor: pointer;';

        const capField = field.charAt(0).toUpperCase() + field.slice(1);
        const pillDb = document.getElementById(`linkPill${capField}Db`);
        const pillOnline = document.getElementById(`linkPill${capField}Online`);

        if (pillDb) pillDb.style.cssText = source === 'db' ? activeStyle : inactiveStyle;
        if (pillOnline) pillOnline.style.cssText = source === 'online' ? activeStyle : inactiveStyle;
    },

    async submitGhostLink() {
        const ghost = this._linkGhostCurrentGhost;
        const target = this._linkGhostSelectedTarget;
        if (!ghost || !target) return;

        const btnSubmit = document.querySelector<HTMLButtonElement>('#btnSubmitLinkGhost');
        if (btnSubmit) btnSubmit.disabled = true;

        const finalDesc = document.querySelector<HTMLInputElement>('#linkFinalDesc')?.value || target.description;
        const enteredAmount = parseFloat(document.querySelector<HTMLInputElement>('#linkFinalAmount')?.value ?? '');
        const finalAmount = Number.isFinite(enteredAmount) ? enteredAmount : target.amount;
        const finalCat = document.querySelector<HTMLSelectElement>('#linkFinalCategory')?.value || null;

        // ── MODE REVIEW : modification en RAM uniquement ──
        if (this._linkFromReviewContext) {
            const ctx = this._linkFromReviewContext;
            const acc = this.previewData?.accounts?.[ctx.accountIndex];
            const tx = acc?.transactions?.find(t => t.csv_id === ctx.csvId);

            if (tx) {
                tx.is_reconciled = true;
                tx.already_reconciled = false;
                tx.matched_db_id = target.id;
                tx.db_description = target.description;
                tx.description = finalDesc;
                tx.amount = finalAmount;
                tx.category = finalCat;
                tx.is_mirror_transfer = false;
                tx.is_orphan_transfer_link = false;

                // Persister le lien forcé (survit au F5 et au re-evaluate)
                if (this.activeConnId && this.previewData) {
                    this.addForceMatch(this.activeConnId, ctx.csvId, target.id);
                    this.saveCachedPreview(this.activeConnId, this.previewData);
                }
            }

            this._linkFromReviewContext = null;
            this.closeLinkGhostModal();
            this.renderReviewTable();
            const successMsg = window.i18n ? window.i18n.t('bank_sync_relink_review_success') || 'Opération liée avec succès !' : 'Opération liée avec succès !';
            this.showToast(successMsg, 'success');
            return;
        }

        const isComing = !!ghost.is_coming;
        const finalReconDate = document.querySelector<HTMLInputElement>('#linkFinalReconDate')?.value || (isComing ? '' : new Date().toISOString().split('T')[0]);

        try {
            const res = await API.post('/api/bank-sync/link-ghost', {
                csv_id: ghost.csv_id,
                target_tx_id: target.id,
                description: finalDesc,
                amount: finalAmount,
                category: finalCat,
                is_coming: isComing,
                reconciliation_date: finalReconDate || null
            });

            this.closeLinkGhostModal();
            this.ghostTransactions = this.ghostTransactions.filter(g => g.csv_id !== ghost.csv_id);

            // Propager le highlight pour la ligne ciblée modifiée/rapprochée
            if (window.TimelineView) window.TimelineView._pendingHighlightTxId = target.id;
            if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = target.id;
            if (window.OverviewView) window.OverviewView._pendingHighlightTxId = target.id;

            const successMsg = isComing
                ? (window.i18n ? window.i18n.t('ghost_link_coming_success') || 'Opération liée avec succès (en attente banque)' : 'Opération liée avec succès (en attente banque)')
                : (window.i18n ? window.i18n.t('ghost_link_success') || 'Opération liée et rapprochée avec succès !' : 'Opération liée et rapprochée avec succès !');
            this.showToast(successMsg, 'success');

            await this.refreshActiveViews(target.id);
        } catch (err) {
            console.error('[BankSync] Erreur liaison ghost:', err);
            if (btnSubmit) btnSubmit.disabled = false;
            this.showToast('Erreur lors de la liaison : ' + (errorMessage(err)), 'error');
        }
    }
});
