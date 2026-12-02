import {renderTablePickers, type TriggerOptions} from '../categories/CategoryTrigger';
import {categoryPicker} from '../categories/categoryPicker';
import {controllerMethods} from '../controllerMethods';
import {errorMessage} from './vault';
import type {bankSync} from './controller';
import type {PendingData, PendingAccount, PendingOperation} from './pendingSummary';

interface Alerts {all_duplicate?:boolean; is_old_file?:boolean; latest_import_date?:string;latest_db_date?:string;has_gap?:boolean}
interface ReviewOperation extends Omit<PendingOperation,'matched_db_id' | 'db_description'> {
    csv_id:string; date_operation:string; description:string; amount:number|string; raw_amount?:number;
    matched_db_id?:number | null; attachments?:string | null; check_slip_number?:string | null; db_description?:string | null;
    _ai_analyzing?:boolean; _ai_just_updated?:boolean;
    audit_category?:string; audit_created_id?:number; audit_is_coming?:boolean; audit_matched_id?:number;
    audit_needs_review?:boolean; audit_status?:string; db_category?:string | null;
    match_score?:number; orphan_account_id?:number | null; orphan_account_name?:string | null;
    smart_is_new_category?:boolean; smart_is_provisional?:boolean; smart_mapping_id?:number | null;
}
interface ReviewAccount extends Omit<PendingAccount,'transactions' | 'account_id'> {
    transactions:ReviewOperation[]; account_id?:number | null; alerts?:Alerts;
    is_suspicious_statement?:boolean; _suspicious_dismissed?:boolean; suspicious_fingerprint?:{db_recent_count?:number};
}
interface Preview extends Omit<PendingData,'accounts'> {
    accounts:ReviewAccount[]; _ai_analyzed?:boolean; _fileBalance?:number | null; _csvAlerts?:Alerts;
    auto_committed_count?:number;auto_reconciled_count?:number;pending_count?:number;total_count?:number;updated_at?:string;
}
interface Suggestion {is_provisional?:boolean; description?:string; category?:string; source?:string;confidence?:number; is_manual?:boolean; is_multi_category?:boolean;
    smart_is_fallback?:boolean; smart_is_new_category?:boolean; mapping_id?:number}
type ConnectionId = number | string;
interface Host {
    ensureModalsExist():void; openPendingReviewModal(trigger:null,account:number|null,connection?:ConnectionId | null):Promise<void>;
    activeConnId:ConnectionId | null; _reviewSource:string; pendingSyncData:Preview | null; statementData:Preview | null; previewData:Preview | null;
    descriptions:Record<string,{category?:string}>; reviewMode:string; currentAccountIndex:number;currentFilter:string; showMatchScores:boolean;
    _linkFromReviewContext?:{csvId:string;accountIndex:number}; _linkGhostCurrentGhost?:object; _linkGhostSelectedTarget?:object | null; _linkGhostFieldSources?:object;
    showToast(message:string,kind:string,duration?:number):void; loadConnections():Promise<void>;loadPendingSync(force?:boolean):Promise<unknown>;
    searchDbTransactions(query:string,id?:number | null,unreconciled?:boolean):Promise<void>; isAIEnabled():boolean;
}
type Cache = Pick<typeof bankSync,'getRejectedMatches'|'getForceMatches'|'saveCachedPreview'|'clearCachedPreview'|'clearMatchOverrides'|'clearAllCaches'|'addRejectedMatch'|'removeForceMatch'>;

export function ignoredInReview(tx: PendingOperation | ReviewOperation) {
    return Boolean(tx._excluded || tx.is_dismissed || tx.is_auto_dismissed || (tx.is_reconciled && tx.already_reconciled && !tx.is_coming));
}

export const bankReview = controllerMethods<Host & Cache>()({

    async openReviewModal(connId:ConnectionId, previewData:Preview | null, targetAccountId:number | null = null, options:{initialMode?:string;statementData?:Preview} = {}) {
        this.ensureModalsExist();
        options = options || {};
        if (!previewData) {
            if (this.previewData && this.previewData.accounts && this.previewData.accounts.length > 0) {
                previewData = this.previewData;
            } else if (typeof this.openPendingReviewModal === 'function') {
                return await this.openPendingReviewModal(null, targetAccountId, connId);
            }
        }
        if (!window.app?.categoriesList || window.app.categoriesList.length === 0) {
            try {
                window.app.categoriesList = await API.get('/api/categories/');
            } catch (_) {
                window.app.categoriesList = [];
            }
        }
        this.activeConnId = connId;
        this._reviewSource = previewData?._source || 'bank_sync';
        const isCsvImport = this._reviewSource === 'csv_import';

        // Sauvegarder les opérations à traiter (sas classique)
        this.pendingSyncData = previewData;

        // Charger le snapshot du dernier relevé pour le mode consultation
        if (options.statementData) {
            this.statementData = options.statementData;
        } else {
            try {
                const url = (connId && connId !== -1)
                    ? `/api/bank-sync/last-statement?conn_id=${connId}`
                    : '/api/bank-sync/last-statement';
                const st = await API.get<Preview>(url);
                this.statementData = (st && st.accounts && st.accounts.length > 0) ? st : null;
            } catch (err) {
                console.warn('[BankSync] Erreur chargement last-statement:', err);
                this.statementData = null;
            }
        }

        // Calcul des compteurs respectifs
        let pendingCount = 0;
        (this.pendingSyncData?.accounts || []).forEach(acc => {
            (acc.transactions || []).forEach(tx => {
                const isIgnored = ignoredInReview(tx);
                if (!isIgnored) pendingCount++;
            });
        });

        let statementCount = 0;
        (this.statementData?.accounts || []).forEach(acc => {
            statementCount += (acc.transactions || []).length;
        });

        const badgePending = document.getElementById('badgeReviewModePendingCount');
        if (badgePending) badgePending.textContent = String(pendingCount);
        const badgeStmt = document.getElementById('badgeReviewModeStatementCount');
        if (badgeStmt) badgeStmt.textContent = String(statementCount);

        // Déterminer le mode initial :
        // 1. Si explicitement demandé via options.initialMode ('statement' ou 'pending')
        // 2. Si 0 opérations à traiter et le dernier relevé contient des écritures -> bascule automatique sur 'statement' !
        let targetMode = options.initialMode;
        if (!targetMode) {
            targetMode = (pendingCount === 0 && statementCount > 0) ? 'statement' : 'pending';
        }
        this.reviewMode = targetMode;

        // Charger les descriptions historiques pour l'autocomplétion / saisie assistée
        try {
            this.descriptions = await API.get('/api/transactions/descriptions');
            const dataList = document.getElementById('bankSyncDescList');
            if (dataList && this.descriptions) {
                dataList.innerHTML = Object.keys(this.descriptions).map(d => `<option value="${(window.escapeHtml ? window.escapeHtml(d) : d).replace(/"/g, '&quot;')}">`).join('');
            }
        } catch (e) {
            console.warn('[BankSync] Erreur chargement descriptions:', e);
            this.descriptions = {};
        }

        // 0. Re-calcule dynamiquement en direct le rapprochement par rapport à l'état actuel de la base SQLite
        if (previewData && previewData.accounts && previewData.accounts.length > 0) {
            try {
                const payload = {
                    ...previewData,
                    rejected_matches: connId ? this.getRejectedMatches(connId) : [],
                    force_matches: connId ? this.getForceMatches(connId) : []
                };
                const refreshed = await API.post<Preview>('/api/bank-sync/re-evaluate-preview', payload);
                if (refreshed && refreshed.accounts) {
                    previewData = refreshed;
                    this.pendingSyncData = refreshed;
                    if (connId) {
                        this.saveCachedPreview(connId, previewData);
                    }
                }
            } catch (e) {
                console.warn('[BankSync] Erreur re-évaluation temps réel du preview:', e);
            }
        }

        // Dédupliquer les comptes dans previewData.accounts si besoin
        if (previewData && previewData.accounts && previewData.accounts.length > 1) {
            const seenRevAccs = new Set();
            previewData.accounts = previewData.accounts.filter(a => {
                const k = a.account_id ? `id_${a.account_id}` : `name_${(a.account_name || a.name || a.section_title || '').trim().toLowerCase()}`;
                if (seenRevAccs.has(k)) return false;
                seenRevAccs.add(k);
                return true;
            });
        }

        this.previewData = (targetMode === 'statement' && this.statementData) ? this.statementData : previewData;
        let selectedIdx = -1;
        if (targetAccountId != null) {
            selectedIdx = (this.previewData?.accounts || []).findIndex(acc => String(acc.account_id) === String(targetAccountId));
        }
        if (selectedIdx < 0) {
            selectedIdx = (this.previewData?.accounts || []).findIndex(acc => {
                return (acc.transactions || []).some(tx => {
                    const isIgnored = ignoredInReview(tx);
                    return !isIgnored;
                });
            });
        }
        this.currentAccountIndex = selectedIdx >= 0 ? selectedIdx : 0;
        this.currentFilter = (targetMode === 'statement') ? 'all' : 'pending';
        this.showMatchScores = localStorage.getItem('omnibank_review_show_scores') === 'true';

        const scoreBtn = document.getElementById('btnSyncToggleScores');
        if (scoreBtn) {
            scoreBtn.style.background = this.showMatchScores ? 'rgba(99, 102, 241, 0.15)' : 'transparent';
            scoreBtn.style.borderColor = this.showMatchScores ? 'var(--accent)' : 'var(--border-color)';
            scoreBtn.style.color = this.showMatchScores ? 'var(--accent)' : 'var(--text-muted)';
            scoreBtn.style.fontWeight = this.showMatchScores ? '700' : 'normal';
        }

        // 1. Résolution proactive Smart Label pour garantir l'application des règles et la conservation du nom brut
        try {
            const unrecTxs:ReviewOperation[] = [];
            (this.previewData?.accounts || []).forEach(acc => {
                (acc.transactions || []).forEach(t => {
                    const isAlreadyQualified = t.smart_is_manual || t.smart_source === 'ai' || t.smart_source === 'rule' || (t.category && !t.smart_is_fallback);
                    if (!t.is_reconciled && !isAlreadyQualified) {
                        unrecTxs.push(t);
                    }
                });
            });

            if (unrecTxs.length > 0) {
                const rawLabels = Array.from(new Set(unrecTxs.map(t => t.raw_description || t.description)));
                const txTypesMap:Record<string,string> = {};
                unrecTxs.forEach(t => {
                    const raw = t.raw_description || t.description;
                    const rawAmt = typeof t.raw_amount !== 'undefined' ? parseFloat(String(t.raw_amount)) : (parseFloat(String(t.amount)) || 0);
                    txTypesMap[raw] = rawAmt < 0 ? 'expense_var' : 'income';
                });
                const smartRes = await API.post<{results:Record<string,Suggestion>}>('/api/smart-labels/resolve-batch', {
                    labels: rawLabels,
                    use_ai_fallback: false,
                    auto_fallback_category: true,
                    tx_types: txTypesMap
                });
                if (smartRes && smartRes.results) {
                    unrecTxs.forEach(t => {
                        const raw = t.raw_description || t.description;
                        t.raw_description = raw;
                        // Ne JAMAIS écraser une transaction déjà qualifiée par l'IA ou règle manuelle
                        if (t.smart_source === 'ai' || t.smart_source === 'rule' || t.smart_is_manual) {
                            return;
                        }
                        if (smartRes.results[raw]) {
                            const r = smartRes.results[raw];
                            if (r.source === 'fallback') {
                                if (!t.category && r.category) {
                                    t.category = r.category;
                                }
                                if (!t.description || t.description === raw) {
                                    if (r.description) t.description = r.description;
                                }
                                if (!t.smart_source || t.smart_source === 'none') {
                                    t.smart_suggested = true;
                                    t.smart_source = 'fallback';
                                    t.smart_is_fallback = true;
                                    t.smart_confidence = r.confidence ?? 0.5;
                                }
                                return;
                            }
                            if (r.source === 'rule' || r.source === 'history' || r.source === 'multi_category' || r.source === 'ai') {
                                if (r.description) t.description = r.description;
                                if (r.category && !t.category) {
                                    t.category = r.category;
                                }
                                t.smart_suggested = true;
                                t.smart_source = r.source;
                                t.smart_is_manual = !!r.is_manual;
                                t.smart_is_provisional = !!r.is_provisional;
                                t.smart_is_multi_category = !!r.is_multi_category;
                                t.smart_is_fallback = !!r.smart_is_fallback;
                                t.smart_is_new_category = !!r.smart_is_new_category;
                                t.smart_confidence = r.confidence ?? 1.0;
                                t.smart_mapping_id = r.mapping_id || null;
                            }
                        }
                    });
                }
            }
        } catch (e) {
            console.warn('[BankSync] Erreur smart label resolve dans review modal:', e);
        }

        // ── Adaptation dynamique du cockpit selon le mode d'entrée ──
        const titleIcon = document.getElementById('reviewModalIcon');
        const titleText = document.getElementById('reviewModalTitleText');
        const subtitle = document.getElementById('reviewModalSubtitle');
        const csvBar = document.getElementById('reviewCsvBar');
        const comingBtn = document.getElementById('btnSyncFilterComing');
        const commitBtn = document.getElementById('btnCommitSync');

        if (isCsvImport) {
            if (titleIcon) titleIcon.textContent = '📄';
            if (titleText) titleText.textContent = window.i18n ? window.i18n.t('import_review_title') || 'Import de Relevé Bancaire' : 'Import de Relevé Bancaire';
            if (subtitle) subtitle.textContent = window.i18n ? window.i18n.t('import_review_subtitle') || 'Vérifiez, modifiez les catégories ou ignorez des opérations avant d\'enregistrer.' : 'Vérifiez, modifiez les catégories ou ignorez des opérations avant d\'enregistrer.';
            if (comingBtn) comingBtn.style.display = 'none';
            if (commitBtn) commitBtn.textContent = window.i18n ? window.i18n.t('btn_validate_save') || 'Valider et Sauvegarder' : 'Valider et Sauvegarder';

            // Afficher la barre CSV (compte + alertes)
            if (csvBar) {
                csvBar.style.display = 'block';
                // Peupler la liste des comptes
                const accSelect = document.querySelector<HTMLSelectElement>('#reviewCsvAccountSelect');
                if (accSelect) {
                    const currentVal = this.previewData?.accounts?.[this.currentAccountIndex || 0]?.account_id || '';
                    accSelect.innerHTML = `<option value="">${window.i18n ? window.i18n.t('opt_no_account') || '-- Aucun compte sélectionné --' : '-- Aucun compte sélectionné --'}</option>`;
                    if (window.app && window.app.accounts) {
                        window.app.accounts.filter(a => !a.is_closed).forEach(acc => {
                            const sel = acc.id == currentVal ? 'selected' : '';
                            accSelect.innerHTML += `<option value="${acc.id}" ${sel}>${window.escapeHtml ? window.escapeHtml(acc.name) : acc.name}</option>`;
                        });
                    }
                }
                // Afficher les alertes CSV si présentes
                this._renderCsvAlerts();
            }
        } else {
            if (titleIcon) titleIcon.textContent = '📥';
            if (titleText) titleText.textContent = window.i18n ? window.i18n.t('bank_sync_review_title') : 'Revue des opérations synchronisées';
            if (subtitle) subtitle.textContent = window.i18n ? window.i18n.t('bank_sync_review_subtitle') : '';
            if (comingBtn) comingBtn.style.display = '';
            if (commitBtn) commitBtn.textContent = window.i18n ? window.i18n.t('bank_sync_btn_commit') : 'Valider la synchronisation';
            if (csvBar) csvBar.style.display = 'none';
        }

        const modal = document.getElementById('bankSyncReviewModal');
        if (modal) modal.style.display = 'flex';

        // Adapter la visibilité du bouton IA global selon paramètre enable_ai
        const aiBtn = document.querySelector<HTMLButtonElement>('#btnSyncCategorizeAllAI');
        if (aiBtn) {
            aiBtn.style.display = this.isAIEnabled() ? 'inline-flex' : 'none';
        }

        this.renderAccountTabs();
        this.switchReviewMode(targetMode, false);
        this.setReviewFilter(targetMode === 'statement' ? 'all' : 'pending');

        // 2. Consultation asynchrone non-bloquante de l'IA locale (une seule fois à la découverte du sas, puis à la demande)
        const batchSig = this._getBatchSignature(previewData);
        const alreadyAnalyzed = Boolean(
            previewData?._ai_analyzed ||
            (batchSig && this._isBatchAnalyzed(batchSig))
        );

        if (this.isAIEnabled() && !alreadyAnalyzed && targetMode !== 'statement') {
            this.runAsyncAiClassification();
        } else {
            this.hideAiBanner();
        }
    },

    closeReviewModal() {
        const modal = document.getElementById('bankSyncReviewModal');
        if (modal) modal.style.display = 'none';
        this.hideAiBanner();
        this.previewData = null;
        this.pendingSyncData = null;
        this.statementData = null;
        this.reviewMode = 'pending';
        this._reviewSource = 'bank_sync';
        // Masquer la barre CSV
        const csvBar = document.getElementById('reviewCsvBar');
        if (csvBar) csvBar.style.display = 'none';
        const stmtBanner = document.getElementById('reviewStatementBanner');
        if (stmtBanner) stmtBanner.style.display = 'none';
        const suspBanner = document.getElementById('reviewSuspiciousBanner');
        if (suspBanner) suspBanner.style.display = 'none';
        const dateBadge = document.getElementById('statementDateBadge');
        if (dateBadge) dateBadge.style.display = 'none';
        const tabPending = document.getElementById('btnReviewModePending');
        const tabStmt = document.getElementById('btnReviewModeStatement');
        if (tabPending) tabPending.classList.add('active');
        if (tabStmt) tabStmt.classList.remove('active');
    },

    viewTransactionInApp(txId:number) {
        if (!txId) return;
        this.closeReviewModal();
        if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = txId;
        if (window.TimelineView) window.TimelineView._pendingHighlightTxId = txId;
        if (window.OverviewView) window.OverviewView._pendingHighlightTxId = txId;
        if (window.app && typeof window.app.loadView === 'function') {
            window.app.loadView('all_operations');
        }
    },

    switchReviewMode(mode:string, reRender = true) {
        this.reviewMode = mode;
        const modalEl = document.getElementById('bankSyncReviewModal');
        if (modalEl) {
            modalEl.classList.toggle('mode-statement', mode === 'statement');
            modalEl.classList.toggle('mode-pending', mode === 'pending');
            modalEl.setAttribute('data-review-mode', mode);
        }

        const cancelBtn = document.querySelector('.review-btn-cancel');
        if (cancelBtn) {
            if (mode === 'statement') {
                cancelBtn.textContent = window.i18n ? window.i18n.t('btn_close') || 'Fermer' : 'Fermer';
            } else {
                cancelBtn.textContent = window.i18n ? window.i18n.t('bank_sync_btn_cancel') || 'Annuler' : 'Annuler';
            }
        }

        const btnPending = document.getElementById('btnReviewModePending');
        const btnStmt = document.getElementById('btnReviewModeStatement');
        if (btnPending) btnPending.classList.toggle('active', mode === 'pending');
        if (btnStmt) btnStmt.classList.toggle('active', mode === 'statement');

        const stmtBanner = document.getElementById('reviewStatementBanner');
        const dateBadge = document.getElementById('statementDateBadge');
        const dateText = document.getElementById('statementDateText');
        const commitBtn = document.getElementById('btnCommitSync');
        const purgeBtn = document.querySelector<HTMLButtonElement>('.review-btn-purge');
        const aiBtn = document.querySelector<HTMLButtonElement>('#btnSyncCategorizeAllAI');
        const checkAll = document.querySelector<HTMLInputElement>('#syncCheckAll');
        const checkAllMobile = document.querySelector<HTMLInputElement>('#syncCheckAllMobile');

        // Boutons de filtres
        const filterPending = document.getElementById('btnSyncFilterPending');
        const filterAdd = document.getElementById('btnSyncFilterAdd');
        const filterReconcile = document.getElementById('btnSyncFilterReconcile');
        const filterIgnored = document.getElementById('btnSyncFilterIgnored');
        const filterAutoRec = document.getElementById('btnSyncFilterAutoReconciled');
        const filterAutoCom = document.getElementById('btnSyncFilterAutoCommitted');
        const filterAlreadyInDb = document.getElementById('btnSyncFilterAlreadyInDb');

        if (mode === 'statement') {
            this.previewData = this.statementData || { accounts: [] };

            if (stmtBanner) stmtBanner.style.display = 'flex';
            let dateStr = '';
            if (this.statementData?.updated_at) {
                try {
                    const d = new Date(this.statementData.updated_at);
                    dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    if (dateText) dateText.textContent = d.toLocaleString();
                    if (dateBadge) dateBadge.style.display = 'inline-flex';
                } catch (_) {
                    if (dateBadge) dateBadge.style.display = 'none';
                }
            } else if (dateBadge) {
                dateBadge.style.display = 'none';
            }

            const statsContainer = document.getElementById('reviewStatementStatsBadges');
            if (statsContainer && this.statementData) {
                const total = this.statementData.total_count ?? 0;
                const autoRec = this.statementData.auto_reconciled_count ?? 0;
                const autoCom = this.statementData.auto_committed_count ?? 0;
                const pending = this.statementData.pending_count ?? 0;
                statsContainer.innerHTML = `
                    <span class="badge" style="background: rgba(255,255,255,0.08); color: var(--text-main); font-size: 12px; padding: 2px 7px; border-radius: 6px;">Total : <strong>${total}</strong></span>
                    ${autoRec > 0 ? `<span class="badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.35); font-size: 12px; padding: 2px 7px; border-radius: 6px;">🤖 Auto-rapprochées : <strong>${autoRec}</strong></span>` : ''}
                    ${autoCom > 0 ? `<span class="badge" style="background: rgba(99, 102, 241, 0.15); color: var(--accent); border: 1px solid rgba(99, 102, 241, 0.35); font-size: 12px; padding: 2px 7px; border-radius: 6px;">🤖 Auto-enregistrées : <strong>${autoCom}</strong></span>` : ''}
                    ${pending > 0 ? `<span class="badge" style="background: rgba(245, 158, 11, 0.15); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.35); font-size: 12px; padding: 2px 7px; border-radius: 6px;">⚡ À traiter : <strong>${pending}</strong></span>` : ''}
                    ${dateStr ? `<span class="badge" style="background: rgba(255,255,255,0.06); color: var(--text-muted); font-size: 12px; padding: 2px 6px; border-radius: 6px;">🕒 ${dateStr}</span>` : ''}
                `;
            }

            if (filterPending) filterPending.style.display = 'none';
            if (filterAdd) filterAdd.style.display = 'none';
            if (filterReconcile) filterReconcile.style.display = 'none';
            if (filterIgnored) filterIgnored.style.display = 'none';
            if (filterAutoRec) filterAutoRec.style.display = 'inline-flex';
            if (filterAutoCom) filterAutoCom.style.display = 'inline-flex';
            if (filterAlreadyInDb) filterAlreadyInDb.style.display = 'inline-flex';

            if (aiBtn) aiBtn.style.display = 'none';
            if (commitBtn) commitBtn.style.display = 'none';
            if (purgeBtn) purgeBtn.style.display = 'none';
            if (checkAll) { checkAll.disabled = true; checkAll.style.opacity = '0.3'; }
            if (checkAllMobile) { checkAllMobile.disabled = true; checkAllMobile.style.opacity = '0.3'; }
        } else {
            this.previewData = this.pendingSyncData || { accounts: [] };

            if (stmtBanner) stmtBanner.style.display = 'none';
            if (dateBadge) dateBadge.style.display = 'none';

            if (filterPending) filterPending.style.display = 'inline-flex';
            if (filterAdd) filterAdd.style.display = 'inline-flex';
            if (filterReconcile) filterReconcile.style.display = 'inline-flex';
            if (filterIgnored) filterIgnored.style.display = 'inline-flex';
            if (filterAutoRec) filterAutoRec.style.display = 'none';
            if (filterAutoCom) filterAutoCom.style.display = 'none';
            if (filterAlreadyInDb) filterAlreadyInDb.style.display = 'none';

            if (aiBtn) aiBtn.style.display = this.isAIEnabled() ? 'inline-flex' : 'none';
            if (commitBtn) commitBtn.style.display = 'inline-flex';
            if (purgeBtn) purgeBtn.style.display = 'inline-flex';
            if (checkAll) { checkAll.disabled = false; checkAll.style.opacity = '1'; }
            if (checkAllMobile) { checkAllMobile.disabled = false; checkAllMobile.style.opacity = '1'; }
        }

        if (!this.previewData?.accounts || this.currentAccountIndex >= this.previewData.accounts.length) {
            this.currentAccountIndex = 0;
        }

        this.renderAccountTabs();
        if (reRender) {
            this.setReviewFilter(mode === 'statement' ? 'all' : 'pending');
        }
    },

    _getBatchSignature(previewData:Preview | null) {
        if (!previewData || !previewData.accounts) return '';
        const ids:string[] = [];
        previewData.accounts.forEach(acc => {
            (acc.transactions || []).forEach(tx => {
                ids.push(tx.csv_id || `${tx.date_operation}_${tx.amount}_${tx.raw_description || tx.description}`);
            });
        });
        return ids.sort().join('|');
    },

    _isBatchAnalyzed(sig:string) {
        if (!sig) return false;
        try {
            const raw = (window.ProfileSessionStorage ? window.ProfileSessionStorage.getItem('omnibank_ai_analyzed_batches') : sessionStorage.getItem('omnibank_ai_analyzed_batches')) || '[]';
            const set = new Set(JSON.parse(raw));
            return set.has(sig);
        } catch (_) {
            return false;
        }
    },

    _markBatchAnalyzed(sig:string) {
        if (!sig) return;
        try {
            const raw = (window.ProfileSessionStorage ? window.ProfileSessionStorage.getItem('omnibank_ai_analyzed_batches') : sessionStorage.getItem('omnibank_ai_analyzed_batches')) || '[]';
            const set = new Set(JSON.parse(raw));
            set.add(sig);
            const arr = Array.from(set).slice(-30);
            if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem('omnibank_ai_analyzed_batches', JSON.stringify(arr));
            else sessionStorage.setItem('omnibank_ai_analyzed_batches', JSON.stringify(arr));
        } catch (_) {}
    },

    async persistPendingData() {
        if (!this.previewData || !this.previewData.accounts) return;
        const connId = this.activeConnId || this.previewData.connection_id || 1;
        this.saveCachedPreview(connId, this.previewData);
        try {
            await API.post('/api/bank-sync/update-pending', {
                connection_id: connId,
                accounts: this.previewData.accounts,
                _source: this._reviewSource,
                _ai_analyzed: !!this.previewData._ai_analyzed
            });
        } catch (e) {
            console.debug('[BankSync] Échec persistance sas vers backend:', e);
        }
    },

    showAiBanner(msg = '', isSuccess = false) {
        const banner = document.getElementById('reviewAiStatusBanner');
        const icon = document.getElementById('reviewAiStatusIcon');
        const text = document.getElementById('reviewAiStatusText');
        const spinner = document.getElementById('reviewAiSpinner');
        if (!banner || !text) return;

        if (isSuccess) {
            banner.style.background = 'rgba(16, 185, 129, 0.12)';
            banner.style.border = '1px solid rgba(16, 185, 129, 0.35)';
            banner.style.color = '#10b981';
            if (icon) icon.textContent = '✨';
            if (spinner) spinner.style.display = 'none';
            text.textContent = msg || ((window.i18n && window.i18n.t('smart_review_ai_banner_idle')) || 'Catégorisation IA terminée');
            setTimeout(() => {
                if (banner && banner.style.color === 'rgb(16, 185, 129)') {
                    banner.style.display = 'none';
                }
            }, 3500);
        } else {
            banner.style.background = 'rgba(236, 72, 153, 0.12)';
            banner.style.border = '1px solid rgba(236, 72, 153, 0.35)';
            banner.style.color = '#ec4899';
            if (icon) icon.textContent = '🧠';
            if (spinner) spinner.style.display = 'inline-block';
            text.textContent = msg || ((window.i18n && window.i18n.t('smart_review_ai_banner_processing')) || "Consultation de l'IA locale (Ollama) en cours pour la catégorisation intelligente...");
        }
        banner.style.display = 'flex';
    },

    hideAiBanner() {
        const banner = document.getElementById('reviewAiStatusBanner');
        if (banner) banner.style.display = 'none';
    },

    async runAsyncAiClassification() {
        if (!this.previewData || !this.previewData.accounts) return;

        // Identifier les opérations candidates à l'analyse IA (fourre-tout, sans catégorie, ou caméléon non sanctuarisé)
        const candidates:ReviewOperation[] = [];
        (this.previewData.accounts || []).forEach(acc => {
            (acc.transactions || []).forEach(tx => {
                if (!tx.is_reconciled && !tx.is_dismissed && !tx.is_auto_dismissed && !tx._excluded) {
                    const isCandidate = !tx.category || tx.smart_is_fallback || tx.smart_source === 'fallback' || (tx.smart_source === 'multi_category' && !tx.smart_is_manual);
                    if (isCandidate) {
                        candidates.push(tx);
                    }
                }
            });
        });

        if (candidates.length === 0) {
            this.hideAiBanner();
            return;
        }

        // Marquer immédiatement les opérations candidates pour activer l'animation visuelle en ligne
        candidates.forEach(tx => {
            tx._ai_analyzing = true;
        });
        this.renderReviewTable();

        // Afficher immédiatement la bannière animée et désactiver le bouton IA
        this.showAiBanner();
        const aiBtn = document.querySelector<HTMLButtonElement>('#btnSyncCategorizeAllAI');
        if (aiBtn) {
            aiBtn.disabled = true;
            aiBtn.innerHTML = `<span>⏳</span> <span>${(window.i18n && window.i18n.t('smart_review_ai_btn_running')) || 'Analyse IA locale...'}</span>`;
        }

        try {
            const rawLabels = Array.from(new Set(candidates.map(t => t.raw_description || t.description)));
            const txTypesMap:Record<string,string> = {};
            candidates.forEach(t => {
                const raw = t.raw_description || t.description;
                const rawAmt = typeof t.raw_amount !== 'undefined' ? parseFloat(String(t.raw_amount)) : (parseFloat(String(t.amount)) || 0);
                txTypesMap[raw] = rawAmt < 0 ? 'expense_var' : 'income';
            });

            const res = await API.post<{results:Record<string,Suggestion>}>('/api/smart-labels/resolve-batch', {
                labels: rawLabels,
                use_ai_fallback: true,
                auto_fallback_category: true,
                tx_types: txTypesMap
            });

            if (res && res.results && this.previewData) {
                let updatedCount = 0;
                candidates.forEach(tx => {
                    tx._ai_analyzing = false;
                    const raw = tx.raw_description || tx.description;
                    const match = res.results[raw];
                    if (match && (match.source === 'ai' || match.smart_is_new_category || (match.category && match.category !== tx.category))) {
                        if (match.description && match.description !== raw) {
                            tx.description = match.description;
                        }
                        if (match.category) {
                            tx.category = match.category;
                        }
                        tx.smart_suggested = true;
                        tx.smart_source = match.source;
                        tx.smart_confidence = match.confidence ?? 0.85;
                        tx.smart_is_manual = !!match.is_manual;
                        tx.smart_is_multi_category = !!match.is_multi_category;
                        tx.smart_is_fallback = !!match.smart_is_fallback;
                        tx.smart_is_new_category = !!match.smart_is_new_category;
                        if (match.mapping_id) {
                            tx.smart_mapping_id = match.mapping_id;
                        }
                        tx._ai_just_updated = true;
                        updatedCount++;
                    }
                });

                this.renderReviewTable();
                this.updateReviewSummary();

                if (this.previewData) {
                    this.previewData._ai_analyzed = true;
                }
                const currentSig = this._getBatchSignature(this.previewData);
                if (currentSig) {
                    this._markBatchAnalyzed(currentSig);
                }
                this.persistPendingData();

                // Estomper l'animation de succès après 3.5s
                setTimeout(() => {
                    candidates.forEach(tx => {
                        delete tx._ai_just_updated;
                    });
                    document.querySelectorAll('.review-tx-row.is-ai-updated').forEach(el => {
                        el.classList.remove('is-ai-updated');
                    });
                }, 3500);

                if (updatedCount > 0) {
                    const successMsg = (window.i18n && window.i18n.tp)
                        ? window.i18n.tp('smart_review_ai_banner_success', { count: updatedCount })
                        : `Catégorisation IA terminée : ${updatedCount} opération(s) analysée(s)`;
                    this.showAiBanner(successMsg, true);
                } else {
                    this.hideAiBanner();
                }
            } else {
                candidates.forEach(tx => {
                    tx._ai_analyzing = false;
                });
                if (this.previewData) {
                    this.previewData._ai_analyzed = true;
                }
                const currentSig = this._getBatchSignature(this.previewData);
                if (currentSig) {
                    this._markBatchAnalyzed(currentSig);
                }
                this.persistPendingData();
                this.renderReviewTable();
                this.hideAiBanner();
            }
        } catch (err) {
            console.warn('[BankSync] Échec résolution IA asynchrone dans review modal:', err);
            candidates.forEach(tx => {
                tx._ai_analyzing = false;
            });
            this.renderReviewTable();
            this.hideAiBanner();
        } finally {
            if (aiBtn) {
                aiBtn.disabled = false;
                aiBtn.innerHTML = `<span>✨</span> <span>${window.i18n ? window.i18n.t('bank_categorize_all_ai') : 'Tout catégoriser par l\'IA'}</span>`;
                if (this.reviewMode === 'statement') {
                    aiBtn.style.display = 'none';
                }
            }
        }
    },

    async purgePendingAndClose() {
        const title = window.i18n ? window.i18n.t('title_confirmation') || 'Confirmation' : 'Confirmation';
        const confirmMsg = window.i18n ? window.i18n.t('bank_sync_purge_confirm') || 'Vider tout le sas de synchronisation ? Cette action est irréversible.' : 'Vider tout le sas de synchronisation ? Cette action est irréversible.';
        const ok = await showInlineConfirm(title, confirmMsg);
        if (!ok) return;
        await this.clearAllCaches();
        this.closeReviewModal();
    },

    // ── Méthodes spécifiques au mode CSV Import ──────────────────────
    _renderCsvAlerts() {
        const alertBox = document.getElementById('reviewCsvAlertBox');
        if (!alertBox || !this.previewData) return;
        const currentAcc = this.previewData.accounts?.[this.currentAccountIndex || 0];
        const alerts = currentAcc?.alerts || this.previewData._csvAlerts || {};
        const warningMsgs = [];
        if (!currentAcc?.account_id) {
            warningMsgs.push(`⚠️ ${window.i18n ? window.i18n.t('import_tab_unassigned_hint') || 'Compte OmniBank non associé. Sélectionnez le compte ci-dessus.' : 'Compte OmniBank non associé. Sélectionnez le compte ci-dessus.'}`);
        }
        if (alerts.all_duplicate) {
            warningMsgs.push(`⚠️ ${window.i18n ? window.i18n.t('import_alert_all_duplicate') || 'Toutes les opérations existent déjà en base.' : 'Toutes les opérations existent déjà en base.'}`);
        }
        if (alerts.is_old_file) {
            let msg = window.i18n ? window.i18n.t('import_alert_old_file') || 'Fichier antérieur à la dernière importation.' : 'Fichier antérieur à la dernière importation.';
            if (alerts.latest_import_date) msg = msg.replace('{date_import}', alerts.latest_import_date);
            if (alerts.latest_db_date) msg = msg.replace('{date_db}', alerts.latest_db_date);
            warningMsgs.push(`⚠️ ${msg}`);
        }
        if (alerts.has_gap) {
            let msg = window.i18n ? window.i18n.t('import_alert_gap') || 'Il y a un écart de dates entre la base et l\'import.' : 'Il y a un écart de dates entre la base et l\'import.';
            warningMsgs.push(`⚠️ ${msg}`);
        }
        if (warningMsgs.length > 0) {
            alertBox.style.display = 'block';
            alertBox.innerHTML = warningMsgs.map(m => `<div style="margin-bottom: 3px;">${m}</div>`).join('');
        } else {
            alertBox.style.display = 'none';
        }
    },

    _renderSuspiciousBanner() {
        const banner = document.getElementById('reviewSuspiciousBanner');
        if (!banner) return;
        const currentAcc = this.previewData?.accounts?.[this.currentAccountIndex || 0];
        if (!currentAcc || !currentAcc.is_suspicious_statement || currentAcc._suspicious_dismissed) {
            banner.style.display = 'none';
            return;
        }

        const fp = currentAcc.suspicious_fingerprint || {};
        const count = fp.db_recent_count || 0;
        const textEl = document.getElementById('reviewSuspiciousText');
        if (textEl) {
            const rawMsg = (window.i18n && window.i18n.tp)
                ? window.i18n.tp('bank_sync_guard_suspicious_desc', { count: count })
                : `Aucune des opérations reçues ne correspond à l'historique récent de ce compte en base (${count} opérations récentes connues). Par sécurité contre une inversion de compte bancaire, les écritures automatiques ont été suspendues.`;
            textEl.textContent = rawMsg;
        }
        banner.style.display = 'flex';
    },

    retryAccountSync() {
        const currentAcc = this.previewData?.accounts?.[this.currentAccountIndex || 0];
        const connId = this.activeConnId || currentAcc?.connection_id || this.previewData?.connection_id || 1;
        this.closeReviewModal();
        if (window.BankSyncView && typeof window.BankSyncView.syncConnection === 'function') {
            window.BankSyncView.syncConnection(connId);
        }
    },

    dismissSuspiciousAlert() {
        const currentAcc = this.previewData?.accounts?.[this.currentAccountIndex || 0];
        if (currentAcc) {
            currentAcc._suspicious_dismissed = true;
        }
        const banner = document.getElementById('reviewSuspiciousBanner');
        if (banner) banner.style.display = 'none';
        this.renderAccountTabs();
        this.renderReviewTable();
    },

    async onCsvAccountChanged() {
        if (this._reviewSource !== 'csv_import' || !this.previewData) return;
        const accSelect = document.querySelector<HTMLSelectElement>('#reviewCsvAccountSelect');
        const newAccId = accSelect ? parseInt(accSelect.value) || null : null;
        const currentAcc = this.previewData.accounts?.[this.currentAccountIndex || 0];
        if (currentAcc) {
            currentAcc.account_id = newAccId;
            const acc = window.app?.accounts?.find(a => a.id == newAccId);
            if (acc) currentAcc.account_name = acc.name;

            // 1. Ré-évaluation temps réel côté backend contre ce compte SQLite
            if (newAccId) {
                try {
                    const refreshed = await API.post<Preview>('/api/bank-sync/re-evaluate-preview', this.previewData);
                    if (refreshed && refreshed.accounts) {
                        this.previewData = refreshed;
                    }
                } catch (errRec) {
                    console.warn('[BankSync] Erreur re-évaluation CSV après changement de compte:', errRec);
                }

                // 2. Mémoriser de façon persistante le mapping pour les prochains imports
                const secTitle = currentAcc.section_title || currentAcc.account_name;
                if (secTitle) {
                    API.post('/api/csv/save_account_mapping', {
                        section_title: secTitle,
                        account_id: newAccId
                    }).then(() => {
                        this.showToast(window.i18n ? window.i18n.t('import_account_mapped_toast') || 'Compte associé et mémorisé avec succès.' : 'Compte associé et mémorisé avec succès.', 'success', 3000);
                    }).catch(errMap => console.warn('[BankSync] Erreur sauvegarde mapping compte:', errMap));
                }
            }
        }
        this._renderCsvAlerts();
        this.renderAccountTabs();
        this.renderReviewTable();
        this.updateReviewSummary();
    },

    renderAccountTabs() {
        const container = document.getElementById('reviewAccountTabs');
        if (!container || !this.previewData || !this.previewData.accounts) return;

        const accs = this.previewData.accounts;
        if (accs.length <= 1) {
            const isSusp0 = Boolean(accs[0]?.is_suspicious_statement && !accs[0]?._suspicious_dismissed);
            const prefix0 = isSusp0 ? '🛡️ ' : (!accs[0]?.account_id ? '⚠️ ' : '');
            container.innerHTML = `<span style="font-weight: 700; font-size: 13px; color: ${isSusp0 ? '#ef4444' : 'var(--text-main)'};">${prefix0}${window.escapeHtml(accs[0]?.account_name || 'Compte')}</span>`;
            return;
        }

        container.innerHTML = accs.map((acc, idx) => {
            const pendingCount = (acc.transactions || []).filter(tx => {
                const isIgnored = ignoredInReview(tx);
                return !isIgnored;
            }).length;

            const badgeHtml = pendingCount > 0
                ? `<span style="background: ${idx === this.currentAccountIndex ? 'rgba(255,255,255,0.25)' : 'rgba(217,119,6,0.2)'}; color: ${idx === this.currentAccountIndex ? '#fff' : '#d97706'}; padding: 1px 6px; border-radius: 10px; font-size: 12px; margin-left: 6px; font-weight: 700;">${pendingCount}</span>`
                : '';

            const isSusp = Boolean(acc.is_suspicious_statement && !acc._suspicious_dismissed);
            const prefixIcon = isSusp ? '🛡️ ' : (!acc.account_id ? '⚠️ ' : '');
            const suspStyle = isSusp ? 'border-color: #ef4444; color: #ef4444;' : '';

            return `
            <button class="btn btn-sm ${idx === this.currentAccountIndex ? 'btn-primary' : 'btn-secondary'}"
                    onclick="window.BankSyncView.switchAccountTab(${idx})"
                    style="padding: 4px 12px; font-size: 12px; border-radius: 8px; display: inline-flex; align-items: center; ${suspStyle}">
                <span>${prefixIcon}${acc.account_name || acc.section_title || 'Compte'}</span>
                ${badgeHtml}
            </button>
            `;
        }).join('');
    },

    switchAccountTab(idx:number) {
        this.currentAccountIndex = idx;
        const accSelect = document.querySelector<HTMLSelectElement>('#reviewCsvAccountSelect');
        if (accSelect && this.previewData?.accounts?.[idx]) {
            accSelect.value = String(this.previewData.accounts[idx].account_id || '');
        }
        if (this._reviewSource === 'csv_import') {
            this._renderCsvAlerts();
        }
        this._renderSuspiciousBanner();
        this.renderAccountTabs();
        this.renderReviewTable();
    },

    setReviewFilter(filter:string) {
        this.currentFilter = filter;

        [
            'btnSyncFilterPending', 'btnSyncFilterAll', 'btnSyncFilterAdd',
            'btnSyncFilterReconcile', 'btnSyncFilterComing', 'btnSyncFilterIgnored',
            'btnSyncFilterAutoReconciled', 'btnSyncFilterAutoCommitted', 'btnSyncFilterAlreadyInDb'
        ].forEach(id => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.style.background = 'transparent';
                btn.style.borderColor = 'var(--border-color)';
                btn.style.color = 'var(--text-muted)';
            }
        });

        const activeMap:Record<string,string> = {
            'pending': 'btnSyncFilterPending',
            'all': 'btnSyncFilterAll',
            'add': 'btnSyncFilterAdd',
            'reconcile': 'btnSyncFilterReconcile',
            'coming': 'btnSyncFilterComing',
            'ignored': 'btnSyncFilterIgnored',
            'auto_reconciled': 'btnSyncFilterAutoReconciled',
            'auto_committed': 'btnSyncFilterAutoCommitted',
            'already_in_db': 'btnSyncFilterAlreadyInDb'
        };
        const activeBtn = document.getElementById(activeMap[filter]);
        if (activeBtn) {
            if (filter === 'coming') {
                activeBtn.style.background = '#d97706';
                activeBtn.style.borderColor = '#d97706';
            } else if (filter === 'pending') {
                activeBtn.style.background = 'linear-gradient(135deg, #d97706 0%, #b45309 100%)';
                activeBtn.style.borderColor = '#92400e';
            } else if (filter === 'auto_reconciled') {
                activeBtn.style.background = '#10b981';
                activeBtn.style.borderColor = '#10b981';
            } else if (filter === 'auto_committed') {
                activeBtn.style.background = 'var(--accent)';
                activeBtn.style.borderColor = 'var(--accent)';
            } else if (filter === 'already_in_db') {
                activeBtn.style.background = '#0ea5e9';
                activeBtn.style.borderColor = '#0ea5e9';
            } else {
                activeBtn.style.background = 'var(--accent)';
                activeBtn.style.borderColor = 'var(--accent)';
            }
            activeBtn.style.color = 'white';
        }

        this.renderReviewTable();
    },

    toggleReviewScores() {
        this.showMatchScores = !this.showMatchScores;
        localStorage.setItem('omnibank_review_show_scores', this.showMatchScores ? 'true' : 'false');
        const btn = document.getElementById('btnSyncToggleScores');
        if (btn) {
            btn.style.background = this.showMatchScores ? 'rgba(99, 102, 241, 0.15)' : 'transparent';
            btn.style.borderColor = this.showMatchScores ? 'var(--accent)' : 'var(--border-color)';
            btn.style.color = this.showMatchScores ? 'var(--accent)' : 'var(--text-muted)';
            btn.style.fontWeight = this.showMatchScores ? '700' : 'normal';
        }
        this.renderReviewTable();
    },

    _renderSmartBadge(tx:ReviewOperation) {
        if (!tx || (!tx.smart_suggested && !tx._ai_analyzing)) return '';

        if (tx._ai_analyzing) {
            const badgeText = (window.i18n && window.i18n.t('smart_review_badge_analyzing')) || '🧠 Analyse IA...';
            const badgeTip = ((window.i18n && window.i18n.t('smart_review_badge_analyzing_tip')) || "🧠 Opération en cours d'analyse par l'IA locale (Ollama)...").replace(/"/g, '&quot;');
            return `<span class="badge smart-label-origin-badge review-smart-badge-analyzing" style="background: rgba(236, 72, 153, 0.15); color: #ec4899; border: 1px solid rgba(236, 72, 153, 0.4);" title="${badgeTip}"><span>${badgeText}</span></span>`;
        }

        const conf = typeof tx.smart_confidence === 'number' ? Math.round(tx.smart_confidence * 100) : 100;
        let badgeText = '';
        let badgeTip = '';
        let badgeBg = '';
        let badgeColor = '';
        let badgeBorder = '';

        if (tx.smart_is_new_category) {
            badgeText = (window.i18n && window.i18n.t('smart_review_badge_new_cat')) || '✨ Nouvelle catégorie';
            badgeTip = (window.i18n && window.i18n.t('smart_review_badge_new_cat_tip')) ||
                "✨ Nouvelle catégorie proposée par l'IA\n• Logique : Aucune catégorie existante ne convenait. Cette catégorie sera créée en base lors de la validation.\n• En cas d'erreur : Modifiez la catégorie ci-contre avant de valider.";
            badgeBg = 'rgba(236, 72, 153, 0.15)';
            badgeColor = '#ec4899';
            badgeBorder = 'rgba(236, 72, 153, 0.35)';
        } else if (tx.smart_is_fallback || tx.smart_source === 'fallback') {
            badgeText = (window.i18n && window.i18n.t('smart_review_badge_fallback_cat')) || '🛡️ Fourre-tout';
            badgeTip = (window.i18n && window.i18n.t('smart_review_badge_fallback_cat_tip')) ||
                "🛡️ Catégorie filet de sécurité\n• Logique : Opération courante non reconnue affectée par défaut au fourre-tout pour garantir un Sas fluide.\n• En cas d'erreur : Modifiez la catégorie ci-contre à tout moment.";
            badgeBg = 'rgba(107, 114, 128, 0.15)';
            badgeColor = 'var(--text-muted, #9ca3af)';
            badgeBorder = 'rgba(107, 114, 128, 0.35)';
        } else if (tx.smart_is_manual) {
            badgeText = (window.i18n && window.i18n.t('smart_review_badge_manual')) || '🛡️ Règle manuelle';
            badgeTip = (window.i18n && window.i18n.t('smart_review_badge_manual_tip')) ||
                "🏷️ Règle manuelle sanctuarisée\n• Logique : Nom et catégorie appliqués selon vos réglages personnalisés.\n• En cas d'erreur : Modifiez ou supprimez cette règle dans Paramètres > IA & Automatisation > Règles de correspondance.";
            badgeBg = 'rgba(16, 185, 129, 0.12)';
            badgeColor = '#10b981';
            badgeBorder = 'rgba(16, 185, 129, 0.35)';
        } else if (tx.smart_is_multi_category || tx.smart_source === 'multi_category') {
            badgeText = (window.i18n && window.i18n.t('smart_review_badge_multi')) || '🔀 Multi-catégories';
            badgeTip = (window.i18n && window.i18n.t('smart_review_badge_multi_tip')) ||
                "🔀 Marchand multi-catégories\n• Logique : Commerçant caméléon reconnu (supermarché, Amazon, etc.). Le nom est nettoyé mais aucune catégorie n'est imposée pour éviter les erreurs d'affectation.\n• Action : Sélectionnez simplement la catégorie appropriée ci-contre pour cet achat.";
            badgeBg = 'rgba(168, 85, 247, 0.12)';
            badgeColor = '#a855f7';
            badgeBorder = 'rgba(168, 85, 247, 0.35)';
        } else if (tx.smart_is_provisional) {
            badgeText = (window.i18n && window.i18n.t('smart_review_badge_provisional')) || '⚠️ Provisoire (1ère fois)';
            badgeTip = (window.i18n && window.i18n.t('smart_review_badge_provisional_tip')) ||
                "⚠️ Suggestion provisoire (confiance 60%)\n• Logique : Déduite d'une seule occurrence passée.\n• En cas d'erreur : Choisissez une autre catégorie ci-contre pour corriger immédiatement sans polluer vos règles, ou validez pour confirmer définitivement.";
            badgeBg = 'rgba(245, 158, 11, 0.12)';
            badgeColor = '#d97706';
            badgeBorder = 'rgba(245, 158, 11, 0.35)';
        } else if (tx.smart_source === 'rule') {
            badgeText = (window.i18n && window.i18n.t('smart_review_badge_learned')) || '🤖 Règle apprise';
            badgeTip = (window.i18n && window.i18n.t('smart_review_badge_learned_tip')) ||
                "🤖 Règle auto-apprise\n• Logique : Confirmée automatiquement après plusieurs validations identiques pour ce marchand.\n• En cas d'erreur : Changez la catégorie ci-contre (le système réapprendra lors de la validation), ou gérez vos règles dans Paramètres > IA.";
            badgeBg = 'rgba(99, 102, 241, 0.12)';
            badgeColor = '#6366f1';
            badgeBorder = 'rgba(99, 102, 241, 0.35)';
        } else if (tx.smart_source === 'ai') {
            badgeText = (window.i18n && window.i18n.tp)
                ? window.i18n.tp('smart_review_badge_ai', { confidence: conf })
                : `🤖 Suggestion IA (${conf}%)`;
            badgeTip = (window.i18n && window.i18n.tp)
                ? window.i18n.tp('smart_review_badge_ai_tip', { confidence: conf })
                : `🤖 Nommé et classé par l'IA locale (${conf}%)\n• Logique : L'IA locale a analysé le libellé brut et déduit le commerçant et la catégorie selon vos habitudes.\n• En cas d'erreur : Modifiez le nom ou la catégorie à tout moment.`;
            badgeBg = 'rgba(236, 72, 153, 0.12)';
            badgeColor = '#ec4899';
            badgeBorder = 'rgba(236, 72, 153, 0.35)';
        } else if (tx.smart_source === 'history') {
            badgeText = (window.i18n && window.i18n.tp)
                ? window.i18n.tp('smart_review_badge_history', { confidence: conf })
                : `🕒 Historique (${conf}%)`;
            badgeTip = (window.i18n && window.i18n.tp)
                ? window.i18n.tp('smart_review_badge_history_tip', { confidence: conf })
                : `🕒 Déduit de l'historique (${conf}%)\n• Logique : Correspondance statistique trouvée dans vos transactions passées similaires.\n• En cas d'erreur : Choisissez la bonne catégorie ci-contre (la validation créera une nouvelle règle propre).`;
            badgeBg = 'rgba(14, 165, 233, 0.12)';
            badgeColor = '#0ea5e9';
            badgeBorder = 'rgba(14, 165, 233, 0.35)';
        } else {
            badgeText = (window.i18n && window.i18n.tp)
                ? window.i18n.tp('smart_review_badge_fallback', { confidence: conf })
                : `💡 Suggéré (${conf}%)`;
            badgeTip = (window.i18n && window.i18n.t('smart_review_badge_fallback_tip')) ||
                "💡 Suggestion automatique\n• Logique : Déduite de vos opérations passées.\n• En cas d'erreur : Modifiez le nom ou la catégorie ci-contre.";
            badgeBg = 'rgba(107, 114, 128, 0.12)';
            badgeColor = 'var(--text-muted, #9ca3af)';
            badgeBorder = 'rgba(107, 114, 128, 0.3)';
        }

        const tipSafe = badgeTip.replace(/"/g, '&quot;');
        return `<span class="badge smart-label-origin-badge" style="background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder};" title="${tipSafe}" onclick="window.BankSyncView && window.BankSyncView.onSmartBadgeClick && window.BankSyncView.onSmartBadgeClick('${tx.csv_id}')"><span>${badgeText}</span></span>`;
    },

    onSmartBadgeClick(csvId:string) {
        const toastMsg = (window.i18n ? window.i18n.t('smart_review_badge_toast_help') : null) ||
            "💡 Suggestion intelligente : Vous pouvez ajuster la catégorie directement ci-contre (l'apprentissage s'adaptera lors de la validation), ou gérer vos règles permanentes dans Paramètres > IA & Automatisation.";
        if (this.showToast) {
            this.showToast(toastMsg, 'info');
        }
    },

    renderReviewTable() {
        const tbody = document.getElementById('bankSyncReviewBody');
        if (!tbody || !this.previewData || !this.previewData.accounts) return;

        renderTablePickers(tbody, categoryPicker, []);
        this._renderSuspiciousBanner();

        const currentAcc = this.previewData.accounts[this.currentAccountIndex];
        if (!currentAcc || !currentAcc.transactions) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 40px; color: var(--text-muted);">${window.i18n.t('bank_sync_no_transactions')}</td></tr>`;
            return;
        }

        const bankBal = (typeof currentAcc.bank_balance === 'number') ? currentAcc.bank_balance : null;
        const localBal = (typeof currentAcc.local_reconciled_balance === 'number') ? currentAcc.local_reconciled_balance : null;
        const delta = (bankBal !== null && localBal !== null) ? Math.round((bankBal - localBal) * 100) / 100 : null;

        const txs = currentAcc.transactions;
        const categories = window.app?.categoriesList || [];
        const aiEnabled = this.isAIEnabled();

        // Identifier les opérations qui résolvent l'écart
        txs.forEach(tx => {
            tx._resolves_diff = false;
            if (!tx.is_reconciled && delta !== null && Math.abs(delta) >= 0.005) {
                const rawAmt = typeof tx.raw_amount !== 'undefined' ? parseFloat(String(tx.raw_amount)) : (parseFloat(String(tx.amount)) || 0);
                if (Math.abs(rawAmt - delta) < 0.005) {
                    tx._resolves_diff = true;
                }
            }
        });

        const isStatementMode = (this.reviewMode === 'statement');

        let visibleTxs = txs.filter(tx => {
            const isIgnoredOrExcluded = ignoredInReview(tx);
            if (this.currentFilter === 'pending') {
                // Affiche uniquement les opérations à rapprocher, en attente et nouvelles (exclut les ignorées et déjà en base)
                return !isIgnoredOrExcluded;
            }
            if (this.currentFilter === 'all') return true;
            if (this.currentFilter === 'coming') return !!(tx.is_coming || tx.audit_is_coming);
            if (this.currentFilter === 'ignored') return isIgnoredOrExcluded || tx.audit_status === 'dismissed' || tx.audit_status === 'auto_dismissed';
            if (this.currentFilter === 'reconcile') return (tx.is_reconciled && !tx.already_reconciled && !tx.is_coming && !tx._excluded && !tx.is_dismissed);
            if (this.currentFilter === 'add') return (!tx.is_reconciled && !tx.is_coming && !tx._excluded && !tx.is_dismissed && !tx.is_auto_dismissed);
            if (this.currentFilter === 'auto_reconciled') return tx.audit_status === 'auto_reconciled' || (tx.is_reconciled && !tx.already_reconciled && !tx.is_coming);
            if (this.currentFilter === 'auto_committed') return tx.audit_status === 'auto_committed';
            if (this.currentFilter === 'already_in_db') return tx.audit_status === 'already_reconciled' || (tx.is_reconciled && tx.already_reconciled);
            return true;
        });

        // Tri chronologique décroissant (les opérations les plus récentes en haut)
        visibleTxs.sort((a, b) => (b.date_operation || '').localeCompare(a.date_operation || ''));

        if (visibleTxs.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 40px; color: var(--text-muted);">${window.i18n.t('bank_sync_no_transactions_filter')}</td></tr>`;
            this.updateReviewSummary();
            this._updateMasterCheckboxState();
            return;
        }

        const lblInDb = window.i18n.t('bank_sync_in_db') || 'En base :';
        const lblAutoCat = window.i18n.t('bank_sync_auto_cat') || '(Automatique)';
        const lblSelectCat = window.i18n.t('bank_sync_select_category') || '-- Catégorie --';
        const lblIgnoreRow = window.i18n.t('bank_sync_ignore_row_tooltip') || 'Ignorer cette ligne';
        const lblUnlink = (window.i18n && window.i18n.t('bank_sync_unlink_tooltip')) || 'Annuler ce rapprochement automatique';
        const lblRelink = (window.i18n && window.i18n.t('bank_sync_relink_tooltip')) || 'Associer manuellement à une opération en base';
        const lblRowCheck = (window.i18n && window.i18n.t('bank_sync_row_check_tooltip')) || 'Inclure cette opération dans la synchronisation';

        tbody.innerHTML = visibleTxs.map((tx) => {
            const isRec = tx.is_reconciled;
            const alreadyRec = tx.already_reconciled;
            const isExcluded = !!tx._excluded;

            let statusBadge = '';
            let actionText = '';
            let actionColor = '';

            const resolvesBadge = tx._resolves_diff
                ? `<span class="badge resolves-badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.35); font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px; white-space: nowrap; display: inline-flex; align-items: center; gap: 3px;" title="${(window.i18n ? window.i18n.t('bank_sync_resolves_diff_tooltip') : 'La validation de cette opération permettra d\'aligner le solde OmniBank sur celui de la banque.').replace(/"/g, '&quot;')}"><span>🎯</span> <span>${window.i18n ? window.i18n.t('bank_sync_resolves_diff') : 'Résout l\'écart'}</span></span>`
                : '';

            if (isStatementMode && tx.audit_needs_review) {
                const label = ((window.i18n ? window.i18n.t('bank_sync_status_pending_review') : null) || 'À vérifier').replace(/^⚡\s*/, '');
                statusBadge = `<span class="badge" style="background: rgba(245, 158, 11, 0.15); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 700; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;"><span>⚡</span> <span>${label}</span></span>`;
                actionText = window.i18n ? window.i18n.t('bank_sync_action_pending_review') || 'À vérifier dans l\'Auto-Pilote' : 'À vérifier dans l\'Auto-Pilote';
                actionColor = `color: #d97706; font-weight: 600;`;
            } else if (isStatementMode && tx.audit_status === 'auto_reconciled') {
                const label = ((window.i18n ? window.i18n.t('bank_sync_status_auto_reconciled') : null) || 'Auto-rapprochée').replace(/^🤖\s*/, '');
                statusBadge = `<span class="badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.35); font-weight: 700; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;"><span>🤖</span> <span>${label}</span></span>`;
                actionText = window.i18n ? window.i18n.t('bank_sync_action_auto_reconciled') || 'Rapprochée automatiquement' : 'Rapprochée automatiquement';
                actionColor = `color: #10b981; font-weight: 600;`;
            } else if (isStatementMode && tx.audit_status === 'auto_committed') {
                const label = ((window.i18n ? window.i18n.t('bank_sync_status_auto_committed') : null) || 'Auto-enregistrée').replace(/^🤖\s*/, '');
                statusBadge = `<span class="badge" style="background: rgba(99, 102, 241, 0.15); color: var(--accent); border: 1px solid rgba(99, 102, 241, 0.35); font-weight: 700; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;"><span>🤖</span> <span>${label}</span></span>`;
                actionText = window.i18n ? window.i18n.t('bank_sync_action_auto_committed') || 'Écriture enregistrée' : 'Écriture enregistrée';
                actionColor = `color: var(--accent); font-weight: 600;`;
            } else if (isStatementMode && tx.audit_status === 'pending_review') {
                const label = ((window.i18n ? window.i18n.t('bank_sync_status_arbitrage') : null) || 'À arbitrer').replace(/^⚡\s*/, '');
                statusBadge = `<span class="badge" style="background: rgba(245, 158, 11, 0.15); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 700; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;"><span>⚡</span> <span>${label}</span></span>`;
                actionText = 'À arbitrer dans le sas';
                actionColor = `color: #d97706; font-weight: 600;`;
            } else if (tx.is_dismissed || (isStatementMode && tx.audit_status === 'dismissed')) {
                const badgeLabel = (window.i18n && window.i18n.t('bank_sync_status_dismissed')) || '🚫 Ignorée';
                const badgeTip = (window.i18n ? window.i18n.t('bank_sync_dismissed_tooltip') || 'Opération ignorée manuellement.' : 'Opération ignorée manuellement.').replace(/"/g, '&quot;');
                statusBadge = `<span class="badge" style="background:var(--bg-surface); color:var(--text-muted); border:1px solid var(--border-color); cursor:help; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;" title="${badgeTip}">${badgeLabel}</span>`;
                actionText = (window.i18n && window.i18n.t('bank_sync_action_dismissed')) || 'Ignorée (manuelle)';
                actionColor = `color: var(--text-muted);`;
            } else if (tx.is_auto_dismissed || (isStatementMode && tx.audit_status === 'auto_dismissed')) {
                const badgeLabel = (window.i18n && window.i18n.t('bank_sync_status_conformed_ignored')) || '🛡️ Solde conforme';
                const badgeTip = (window.i18n ? window.i18n.t('bank_sync_conformed_balance_tip') || 'Compte déjà conforme : ancienne opération ignorée automatiquement.' : 'Compte déjà conforme : ancienne opération ignorée automatiquement.').replace(/"/g, '&quot;');
                statusBadge = `<span class="badge" style="background:rgba(16, 185, 129, 0.12); color:#10b981; border:1px solid rgba(16, 185, 129, 0.35); font-weight:600; cursor:help; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;" title="${badgeTip}">${badgeLabel}</span>`;
                actionText = (window.i18n && window.i18n.t('bank_sync_action_conformed_ignored')) || 'Ignorée (solde conforme)';
                actionColor = `color: #10b981;`;
            } else if (isRec && tx.is_orphan_transfer_link) {
                const targetName = tx.orphan_account_name || 'autre compte';
                const badgeLabel = window.i18n.t('bank_sync_orphan_transfer_badge') || 'Liaison virement';
                const badgeTip = (window.i18n.t('bank_sync_orphan_transfer_tooltip') || 'Une écriture isolée du même montant existe déjà sur un autre compte. La validation fusionnera ces écritures en un virement interne sans créer de doublon.').replace(/"/g, '&quot;');
                statusBadge = `<span class="badge" style="background: rgba(139, 92, 246, 0.15); color: #8b5cf6; border: 1px solid rgba(139, 92, 246, 0.3); font-weight: 700; cursor: help; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;" title="${badgeTip}"><span>🔗</span> <span>${badgeLabel}</span></span>`;
                actionText = (window.i18n.tp ? window.i18n.tp('bank_sync_orphan_transfer_action', { account: targetName }) : `Lier au compte ${targetName}`);
                actionColor = `color: #8b5cf6; font-weight: 600;`;
            } else if (isRec && alreadyRec) {
                if (tx.is_mirror_transfer) {
                    const badgeLabel = window.i18n.t('bank_sync_mirror_transfer_badge') || 'Virement miroir';
                    const badgeTip = (window.i18n.t('bank_sync_mirror_transfer_tooltip') || 'Écriture miroir d\'un virement interne déjà enregistré.').replace(/"/g, '&quot;');
                    statusBadge = `<span class="badge" style="background:rgba(99,102,241,0.12); color:var(--accent); border:1px solid rgba(99,102,241,0.3); cursor:help; white-space: nowrap; display:inline-flex; align-items:center; gap:4px;" title="${badgeTip}"><span>🔗 ${badgeLabel}</span> <span style="font-size:12px; opacity:0.8;">ℹ️</span></span>`;
                    actionText = window.i18n.t('bank_sync_mirror_transfer_action') || 'Ignorée (miroir de virement)';
                    actionColor = `color: var(--text-muted);`;
                } else if (tx.is_coming) {
                    const badgeLabel = window.i18n.t('bank_sync_discrepancy_badge') || 'Rapprochée / En attente banque';
                    const badgeTip = (window.i18n.t('bank_sync_discrepancy_tooltip') || 'Cette opération a déjà été rapprochée dans OmniBank, mais la banque l\'affiche encore dans ses opérations en attente / autorisations.').replace(/"/g, '&quot;');
                    statusBadge = `<span class="badge" style="background: rgba(245, 158, 11, 0.15); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 700; cursor: help; white-space: nowrap; display:inline-flex; align-items:center; gap:4px;" title="${badgeTip}"><span>⏳ ${badgeLabel}</span></span>`;
                    actionText = window.i18n.t('bank_sync_discrepancy_action') || 'Ignorée (déjà rapprochée en local)';
                    actionColor = `color: #d97706; font-weight: 500;`;
                } else {
                    const alreadyLabel = window.i18n.t('bank_sync_status_already_reconciled') || '✅ Déjà rapprochée';
                    statusBadge = `<span class="badge" style="background:var(--bg-surface); color:var(--text-muted); border:1px solid var(--border-color); white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;">${alreadyLabel}</span>`;
                    actionText = window.i18n.t('bank_sync_action_ignored_duplicate') || 'Ignorée (doublon)';
                    actionColor = `color: var(--text-muted);`;
                }
            } else if (isRec && !alreadyRec) {
                if (tx.is_coming) {
                    const badgeLabel = window.i18n.t('bank_sync_coming_to_reconcile') || '⏳ En attente banque';
                    const badgeTip = (window.i18n.t('bank_sync_coming_to_reconcile_tooltip') || 'Opération en attente banque correspondant à une opération locale non encore rapprochée. Elle reste non rapprochée jusqu\'à son débit effectif.').replace(/"/g, '&quot;');
                    statusBadge = `<span class="badge" style="background: rgba(245, 158, 11, 0.15); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.35); font-weight: 700; cursor: help; white-space: nowrap; display:inline-flex; align-items:center; gap:4px;" title="${badgeTip}"><span>${badgeLabel}</span></span>`;
                    actionText = window.i18n.t('bank_sync_action_coming_matched') || 'En attente banque (non rapprochée)';
                    actionColor = `color: #d97706; font-weight: 500;`;
                } else {
                    const reconLabel = window.i18n.t('bank_sync_status_to_reconcile') || '⚡ À rapprocher';
                    statusBadge = `<span class="badge" style="background:var(--color-income, #10b981); color:white; font-weight: 700; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;">${reconLabel}</span>`;
                    actionText = window.i18n.t('bank_sync_action_will_reconcile') || 'Sera rapprochée';
                    actionColor = `color: var(--color-income, #10b981);`;
                }
            } else if (!isRec && tx.is_coming) {
                const badgeLabel = window.i18n.t('bank_sync_coming_new') || '⏳ En attente (Nouvelle)';
                statusBadge = `<span class="badge" style="background: rgba(99, 102, 241, 0.15); color: #6366f1; border: 1px solid rgba(99, 102, 241, 0.3); font-weight: 700; white-space: nowrap; display:inline-flex; align-items:center; gap:4px;"><span>${badgeLabel}</span></span>`;
                actionText = window.i18n.t('bank_sync_action_coming_new') || window.i18n.t('bank_sync_coming_action') || 'Nouvelle (en attente banque)';
                actionColor = `color: #6366f1;`;
            } else {
                const newLabel = window.i18n.t('bank_sync_status_to_add') || '🆕 Nouvelle opération';
                statusBadge = `<span class="badge" style="background:var(--color-expense, #6366f1); color:white; font-weight: 700; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;">${newLabel}</span>`;
                actionText = window.i18n.t('bank_sync_action_new_operation') || 'Nouvelle opération';
                actionColor = `color: var(--color-expense, #6366f1);`;
            }

            const showRaw = tx.raw_description && tx.raw_description !== tx.description;
            const smartBadgeHtml = this._renderSmartBadge(tx);
            let descSublineHtml = '';
            if (showRaw || smartBadgeHtml) {
                const rawLabelEscaped = window.escapeHtml ? window.escapeHtml(tx.raw_description ?? '') : (tx.raw_description || '');
                const rawTip = (window.i18n ? window.i18n.t('bank_raw_label_tooltip') || 'Libellé brut d\'origine transmis par votre banque' : 'Libellé brut d\'origine transmis par votre banque').replace(/"/g, '&quot;');
                descSublineHtml = `
                    <div class="review-desc-subline" style="font-size: 12px; margin-top: 4px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                        ${showRaw ? `
                            <div class="review-raw-desc" style="color: var(--text-muted); font-style: italic; opacity: 0.85; display: inline-flex; align-items: center; gap: 4px; max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${rawTip} : ${window.escapeHtml(tx.raw_description || '')}">
                                <span>🏛️</span> <span>${rawLabelEscaped}</span>
                            </div>
                        ` : '<span></span>'}
                        ${smartBadgeHtml ? `<div class="review-smart-badge-wrap">${smartBadgeHtml}</div>` : ''}
                    </div>
                `;
            }

            const dbDesc = (tx.db_description && tx.db_description !== tx.description)
                ? `<div class="review-db-desc" style="font-size: 12px; color: var(--text-muted); margin-bottom: 3px;">${lblInDb} ${window.escapeHtml ? window.escapeHtml(tx.db_description) : tx.db_description}</div>`
                : '';

            const descInput = isRec
                ? `${dbDesc}<input type="text" class="sync-desc input-styled" value="${window.escapeHtml(tx.description || '')}" style="width: 100%; border: 1px solid transparent; background: transparent; padding: 4px; color: var(--text-muted);" readonly>${descSublineHtml}`
                : `${dbDesc}<input type="text" class="sync-desc input-styled" list="bankSyncDescList" value="${window.escapeHtml(tx.description || '')}" style="width: 100%; padding: 4px;" oninput="window.BankSyncView.onSyncDescInput(${this.currentAccountIndex}, '${tx.csv_id}', this)" onchange="window.BankSyncView.updateTxDesc(${this.currentAccountIndex}, '${tx.csv_id}', this.value)">${descSublineHtml}`;

            const isDebit = Number(tx.raw_amount) < 0;

            const aiBtnTitle = aiEnabled
                ? (window.i18n ? (window.i18n.t('smart_label_ai_classify_tooltip') || 'Nommer et classifier avec l\'IA') : 'Nommer et classifier avec l\'IA')
                : (window.i18n ? (window.i18n.t('smart_label_auto_classify_tooltip') || 'Suggérer la catégorie automatiquement') : 'Suggérer la catégorie automatiquement');

            const aiButtonHtml = (!isRec) ? `
                <button class="btn btn-secondary review-ai-btn" style="padding: 3px 6px; font-size: 12px; border-radius: 6px;" onclick="window.BankSyncView.classifyRowWithAI('${tx.csv_id}', this)" title="${window.escapeHtml(aiBtnTitle)}">✨</button>
            ` : '';

            const catSelect = isRec
                ? `<span class="review-cat-auto" style="color: var(--text-muted); font-size: 12px; font-style: italic;">${lblAutoCat}</span>`
                : `
                <div class="review-cat-wrap" style="display: flex; gap: 4px; align-items: center;">
                    <span class="review-picker-host" style="display:contents"></span>
                    ${aiButtonHtml}
                </div>
                `;

            const amtVal = (typeof tx.amount === 'number' && !isNaN(tx.amount))
                ? tx.amount
                : (typeof tx.raw_amount !== 'undefined' ? Math.abs(parseFloat(String(tx.raw_amount)) || 0) : 0);
            const amountColor = isDebit ? 'var(--text-main)' : '#10b981';
            const amountInput = isRec
                ? `<span class="review-amount-text" style="font-weight: 700; color: ${amountColor};">${(isDebit ? '-' : '+')} ${formatCurrency(amtVal)}</span>`
                : `<input type="number" step="0.01" class="input-styled review-amount-input" value="${amtVal.toFixed(2)}" style="width: 80px; text-align: right; padding: 4px; font-weight: 700; color: ${amountColor};" onchange="window.BankSyncView.updateTxAmount(${this.currentAccountIndex}, '${tx.csv_id}', this.value)">`;

            const directionPillHtml = `
                <span class="direction-pill ${isDebit ? 'direction-debit' : 'direction-credit'}" style="font-size: 12px; padding: 1px 6px; margin-top: 3px;">
                    ${isDebit ? '🔴 Sortie' : '🟢 Entrée'}
                </span>
            `;

            let rowStyle = 'border-bottom: 1px solid var(--border-color); transition: opacity 0.2s ease, filter 0.2s ease, background 0.3s ease;';
            let extraClass = '';
            if (tx._ai_analyzing) {
                extraClass += ' is-ai-analyzing';
            } else if (tx._ai_just_updated) {
                extraClass += ' is-ai-updated';
            }
            if (isExcluded || tx.is_dismissed || tx.is_auto_dismissed) {
                rowStyle += ' opacity: 0.4; filter: grayscale(0.7);';
            } else if (tx.is_coming) {
                rowStyle += ' background: rgba(245, 158, 11, 0.05); border-left: 3px solid #f59e0b;';
            } else if (alreadyRec) {
                rowStyle += ' opacity: 0.6;';
            }

            const comingDateIcon = tx.is_coming
                ? `<span class="review-coming-icon" title="${(window.i18n ? window.i18n.t('bank_sync_coming_badge') : 'Opération à venir / En attente banque').replace(/"/g, '&quot;')}" style="color: #f59e0b; font-weight: 700; margin-right: 4px; cursor: help;">⏳</span>`
                : '';

            let linkActionBtn = '';
            if (isRec && !alreadyRec) {
                linkActionBtn = `<button class="btn-action-icon" style="color: #f59e0b;" onclick="window.BankSyncView.unlinkReviewRow('${tx.csv_id}')" title="${lblUnlink}"><span>⛓️‍💥</span></button>`;
            } else if (!isRec && !alreadyRec && !tx.is_dismissed && !tx.is_auto_dismissed) {
                linkActionBtn = `<button class="btn-action-icon" style="color: var(--accent, #6366f1);" onclick="window.BankSyncView.openLinkFromReview('${tx.csv_id}')" title="${lblRelink}"><span>🔗</span></button>`;
            }

            let scoreBadge = '';
            if (this.showMatchScores && isRec && typeof tx.match_score === 'number' && tx.match_score > 0) {
                const s = tx.match_score;
                let sColor = '#10b981';
                let sBg = 'rgba(16, 185, 129, 0.15)';
                let sIcon = '🟢';
                if (s < 50) {
                    sColor = '#ef4444';
                    sBg = 'rgba(239, 68, 68, 0.15)';
                    sIcon = '🔴';
                } else if (s < 65) {
                    sColor = '#d97706';
                    sBg = 'rgba(245, 158, 11, 0.15)';
                    sIcon = '🟡';
                }
                const scoreTip = (window.i18n && window.i18n.tp) ? window.i18n.tp('bank_sync_score_tooltip', { score: s }) : `Score de confiance : ${s}/100`;
                scoreBadge = `<span class="badge" style="background:${sBg}; color:${sColor}; border:1px solid ${sColor}40; font-size:12px; font-weight:700; display:inline-flex; align-items:center; gap:2px; margin-left:4px; padding:2px 5px; border-radius:4px;" title="${scoreTip}"><span>${sIcon}</span> <span>${s}</span></span>`;
            }

            let deleteOrRestoreBtn = '';
            if (tx.is_dismissed || tx.is_auto_dismissed || isExcluded) {
                const lblRestore = (window.i18n && window.i18n.t('bank_sync_btn_restore')) || 'Rétablir';
                deleteOrRestoreBtn = `<button class="btn btn-secondary review-restore-btn" style="font-size: 12px; padding: 2px 8px; border-radius: 6px; height: 24px; display: inline-flex; align-items: center; gap: 4px; color: var(--accent);" onclick="window.BankSyncView.restoreReviewRow('${tx.csv_id}')" title="${lblRestore}"><span>↩️</span> <span>${lblRestore}</span></button>`;
            } else {
                deleteOrRestoreBtn = `<button class="btn-action-del" onclick="window.BankSyncView.removeTxRow('${tx.csv_id}')" title="${lblIgnoreRow}">✕</button>`;
            }

            // Cellules personnalisées selon le mode (Sas d'attente vs Consultation du relevé)
            let checkCellHtml = '';
            let dateCellHtml = '';
            let descCellHtml = '';
            let catCellHtml = '';
            let amountCellHtml = '';
            let actionBtnsHtml = '';

            if (isStatementMode) {
                checkCellHtml = `<span style="opacity: 0.7; font-size: 14px;" title="${window.i18n ? window.i18n.t('bank_sync_mode_statement', 'Mode consultation') : 'Mode consultation'}">📋</span>`;
                dateCellHtml = `<div class="review-date-wrap" style="font-weight: 500; color: var(--text-main);">${comingDateIcon}${tx.date_operation || ''}</div>`;
                descCellHtml = `${dbDesc}<span class="sync-desc" style="display: block; font-weight: 500; color: var(--text-main); padding: 4px 0;">${window.escapeHtml ? window.escapeHtml(tx.description || '') : (tx.description || '')}</span>${descSublineHtml}`;
                const displayCategory = tx.category || tx.audit_category || tx.db_category || '--';
                catCellHtml = `<span class="badge" style="background: rgba(255,255,255,0.06); border: 1px solid var(--border-color); color: var(--text-main); font-size: 12px; padding: 3px 8px; border-radius: 6px;">${window.escapeHtml ? window.escapeHtml(displayCategory) : displayCategory}</span>`;
                amountCellHtml = `<span class="review-amount-text" style="font-weight: 700; color: ${amountColor};">${(isDebit ? '-' : '+')} ${formatCurrency(amtVal)}</span>`;
                const inspectId = tx.audit_matched_id || tx.audit_created_id || tx.matched_db_id;
                if (inspectId) {
                    actionBtnsHtml = `<button class="btn-action-icon" style="color: var(--accent); padding: 3px 6px; font-size: 13px;" onclick="window.BankSyncView.viewTransactionInApp(${inspectId})" title="${window.i18n ? window.i18n.t('bank_sync_view_tx_tooltip', 'Voir cette opération dans l\'historique') : 'Voir cette opération dans l\'historique'}"><span>👁️</span></button>`;
                }
            } else {
                checkCellHtml = `<input type="checkbox" class="sync-row-check" ${isExcluded ? '' : 'checked'} onchange="window.BankSyncView.toggleTxCheck(${this.currentAccountIndex}, '${tx.csv_id}', this.checked)" title="${lblRowCheck}" style="cursor: pointer; transform: scale(1.15);">`;
                dateCellHtml = `<div class="review-date-wrap">${comingDateIcon}<input type="date" class="input-styled sync-date" value="${tx.date_operation}" style="width: 120px; padding: 4px;" ${isRec ? 'disabled' : ''} onchange="window.BankSyncView.updateTxDate(${this.currentAccountIndex}, '${tx.csv_id}', this.value)"></div>`;
                descCellHtml = descInput;
                catCellHtml = catSelect;
                amountCellHtml = amountInput;
                actionBtnsHtml = `${linkActionBtn}${deleteOrRestoreBtn}`;
            }

            return `
            <tr id="syncRow_${tx.csv_id}" class="review-tx-row ${isExcluded ? 'is-excluded' : ''} ${tx.is_coming ? 'is-coming' : ''} ${alreadyRec ? 'is-already-rec' : ''}${extraClass}" style="${rowStyle}">
                <td class="review-cell-check" style="padding: 10px 14px; text-align: center;">
                    ${checkCellHtml}
                </td>
                <td class="review-cell-date" style="padding: 10px 14px; white-space: nowrap;">
                    ${dateCellHtml}
                </td>
                <td class="review-cell-desc" style="padding: 10px 14px;">${descCellHtml}</td>
                <td class="review-cell-cat" style="padding: 10px 14px;">${catCellHtml}</td>
                <td class="review-cell-amount" style="padding: 10px 14px; text-align: right;">
                    <div style="display: flex; flex-direction: column; align-items: flex-end;">
                        ${amountCellHtml}
                        ${directionPillHtml}
                    </div>
                </td>
                <td class="review-cell-status">
                    <div class="review-status-wrap">
                        <div class="review-status-badges">
                            ${statusBadge}
                            ${resolvesBadge}
                        </div>
                        ${scoreBadge ? `<div class="review-score-wrap">${scoreBadge}</div>` : ''}
                    </div>
                </td>
                <td class="review-cell-actions">
                    <div class="review-actions-wrap">
                        <span class="review-action-text" style="${actionColor}">${actionText}</span>
                        <div class="review-action-btns">
                            ${actionBtnsHtml}
                        </div>
                    </div>
                </td>
            </tr>
            `;
        }).join('');
        const accountIndex = this.currentAccountIndex;
        const targets: {host:HTMLElement; options:TriggerOptions}[] = [];
        Array.from(tbody.children).forEach((row, index) => {
            const host = row.querySelector<HTMLElement>('.review-picker-host');
            if (!host) return;
            const tx = visibleTxs[index];
            const debit = Number(tx.raw_amount) < 0;
            targets.push({host, options:{
                id:'catSel_' + tx.csv_id, value:tx.category || '',
                allowedTypes:debit ? ['expense_var','expense_fixed'] : ['income'],
                direction:debit ? 'debit' : 'credit', inputClass:'input-styled sync-cat',
                placeholder:lblSelectCat, onChange:value => this.updateTxCat(accountIndex,tx.csv_id,value),
            }});
        });


        renderTablePickers(tbody, categoryPicker, targets);
        this.updateReviewSummary();
        this._updateMasterCheckboxState();
    },

    toggleTxCheck(accIdx:number, csvId:string, isChecked:boolean) {
        const acc = this.previewData?.accounts?.[accIdx];
        const tx = acc?.transactions?.find(t => t.csv_id === csvId);
        if (!tx) return;

        tx._excluded = !isChecked;

        const row = document.getElementById(`syncRow_${csvId}`);
        if (row) {
            if (tx._excluded) {
                row.style.opacity = '0.4';
                row.style.filter = 'grayscale(0.7)';
                row.classList.add('is-excluded');
            } else {
                row.style.opacity = (tx.already_reconciled) ? '0.6' : '1';
                row.style.filter = 'none';
                row.classList.remove('is-excluded');
            }
        }

        this._updateMasterCheckboxState();
        this.updateReviewSummary();
    },

    toggleCheckAll(isChecked:boolean) {
        if (this.reviewMode === 'statement') return;
        if (!this.previewData || !this.previewData.accounts) return;
        const currentAcc = this.previewData.accounts[this.currentAccountIndex];
        if (!currentAcc || !currentAcc.transactions) return;

        const txs = currentAcc.transactions;
        let visibleTxs = txs.filter(tx => {
            const isIgnoredOrExcluded = ignoredInReview(tx);
            if (this.currentFilter === 'pending') return !isIgnoredOrExcluded;
            if (this.currentFilter === 'all') return true;
            if (this.currentFilter === 'coming') return !!tx.is_coming;
            if (this.currentFilter === 'ignored') return isIgnoredOrExcluded;
            if (this.currentFilter === 'reconcile') return (tx.is_reconciled && !tx.already_reconciled && !tx.is_coming && !tx._excluded && !tx.is_dismissed);
            if (this.currentFilter === 'add') return (!tx.is_reconciled && !tx.is_coming && !tx._excluded && !tx.is_dismissed && !tx.is_auto_dismissed);
            return true;
        });

        visibleTxs.forEach(tx => {
            tx._excluded = !isChecked;
        });

        const masterCheck = document.querySelector<HTMLInputElement>('#syncCheckAll');
        const masterCheckMobile = document.querySelector<HTMLInputElement>('#syncCheckAllMobile');
        if (masterCheck) masterCheck.checked = isChecked;
        if (masterCheckMobile) masterCheckMobile.checked = isChecked;

        this.renderReviewTable();
    },

    _updateMasterCheckboxState() {
        const masterCheck = document.querySelector<HTMLInputElement>('#syncCheckAll');
        const masterCheckMobile = document.querySelector<HTMLInputElement>('#syncCheckAllMobile');

        if (this.reviewMode === 'statement') {
            const chks = [masterCheck, masterCheckMobile].filter((input):input is HTMLInputElement => input !== null);
            chks.forEach(c => {
                c.disabled = true;
                c.checked = false;
                c.indeterminate = false;
                c.style.opacity = '0.3';
            });
            return;
        }

        if (!this.previewData?.accounts) return;
        const currentAcc = this.previewData.accounts[this.currentAccountIndex];
        if (!currentAcc || !currentAcc.transactions) return;

        let visibleTxs = currentAcc.transactions.filter(tx => {
            const isIgnoredOrExcluded = ignoredInReview(tx);
            if (this.currentFilter === 'pending') return !isIgnoredOrExcluded;
            if (this.currentFilter === 'all') return true;
            if (this.currentFilter === 'coming') return !!tx.is_coming;
            if (this.currentFilter === 'ignored') return isIgnoredOrExcluded;
            if (this.currentFilter === 'reconcile') return (tx.is_reconciled && !tx.already_reconciled && !tx.is_coming);
            if (this.currentFilter === 'add') return (!tx.is_reconciled && !tx.is_coming);
            return true;
        });

        const chks = [masterCheck, masterCheckMobile].filter((input):input is HTMLInputElement => input !== null);
        if (chks.length === 0) return;

        if (visibleTxs.length === 0) {
            chks.forEach(c => { c.checked = false; c.indeterminate = false; });
            return;
        }

        const checkedCount = visibleTxs.filter(t => !t._excluded).length;
        if (checkedCount === visibleTxs.length) {
            chks.forEach(c => { c.checked = true; c.indeterminate = false; });
        } else if (checkedCount === 0) {
            chks.forEach(c => { c.checked = false; c.indeterminate = false; });
        } else {
            chks.forEach(c => { c.checked = false; c.indeterminate = true; });
        }
    },

    unlinkReviewRow(csvId:string) {
        if (!this.previewData || !this.previewData.accounts) return;
        const currentAcc = this.previewData?.accounts[this.currentAccountIndex];
        const tx = currentAcc?.transactions?.find(t => t.csv_id === csvId);
        if (!tx) return;

        // Si la transaction était liée à un id en base, enregistrer l'exclusion pour persister au F5 / re-evaluate
        if (tx.matched_db_id && this.activeConnId) {
            this.addRejectedMatch(this.activeConnId, csvId, tx.matched_db_id);
            this.removeForceMatch(this.activeConnId, csvId);
        }

        // Réinitialiser la transaction en "nouvelle opération" non rapprochée
        tx.is_reconciled = false;
        tx.already_reconciled = false;
        tx.matched_db_id = null;
        tx.db_description = null;
        tx.is_mirror_transfer = false;
        tx.is_orphan_transfer_link = false;
        tx.orphan_account_id = null;
        tx.orphan_account_name = null;

        this.persistPendingData();

        this.renderReviewTable();
        const msg = window.i18n ? window.i18n.t('bank_sync_unlink_success') || 'Rapprochement annulé — l\'opération est redevenue nouvelle' : 'Rapprochement annulé — l\'opération est redevenue nouvelle';
        this.showToast(msg, 'info');
    },

    async openLinkFromReview(csvId:string) {
        if (!this.previewData || !this.previewData.accounts) return;
        const currentAcc = this.previewData?.accounts[this.currentAccountIndex];
        const tx = currentAcc?.transactions?.find(t => t.csv_id === csvId);
        if (!tx) return;

        this._linkFromReviewContext = {
            csvId: csvId,
            accountIndex: this.currentAccountIndex
        };

        // Alimenter un pseudo-ghost avec les données de la ligne de revue
        const ghostLike = {
            csv_id: tx.csv_id,
            description: tx.description,
            raw_description: tx.raw_description,
            amount: tx.amount,
            raw_amount: tx.raw_amount,
            date_operation: tx.date_operation,
            account_id: currentAcc.account_id,
            account_name: currentAcc.account_name,
            category: tx.category
        };

        this._linkGhostCurrentGhost = ghostLike;
        this._linkGhostSelectedTarget = null;
        this._linkGhostFieldSources = { desc: 'db', amount: 'online', cat: 'db' };

        this.ensureModalsExist();
        const modal = document.getElementById('linkGhostModal');
        if (!modal) return;

        if (window.i18n && typeof window.i18n.translateDOM === 'function') {
            window.i18n.translateDOM(modal);
        }

        // Peupler la liste des catégories filtrée par type d'opération
        const catSelect = document.getElementById('linkFinalCategory');
        if (catSelect) {
            let catNames:string[] = [];
            try {
                if (!window.app?.categoriesList || !window.app.categoriesList.length) {
                    window.app = window.app || {};
                    window.app.categoriesList = await API.get('/api/categories/');
                }
                const rawAmt = typeof ghostLike.raw_amount !== 'undefined' ? parseFloat(String(ghostLike.raw_amount)) : (parseFloat(String(ghostLike.amount)) || 0);
                const isDebit = rawAmt < 0;
                const allowedTypes = isDebit ? ['expense_var', 'expense_fixed'] : ['income'];
                const filteredCats = (window.app?.categoriesList || []).filter(c => !c.is_closed && allowedTypes.includes(c.type));
                catNames = filteredCats.map(c => c.name);
            } catch (_) {}
            if (!catNames.length) {
                catNames = (Number(ghostLike.raw_amount) < 0) ? ['Alimentation', 'Loisirs', 'Transport', 'Logement', 'Autre'] : ['Salaire', 'Autre'];
            }
            catNames = Array.from(new Set(catNames)).sort((a, b) => a.localeCompare(b));
            catSelect.innerHTML = `<option value="">-- ${window.i18n ? window.i18n.t('no_category') || 'Sans catégorie' : 'Sans catégorie'} --</option>` + catNames.map(cat => `<option value="${window.escapeHtml ? window.escapeHtml(cat) : cat}">${window.escapeHtml ? window.escapeHtml(cat) : cat}</option>`).join('');
        }

        // Rendu du résumé de l'opération source
        const summaryEl = document.getElementById('linkGhostSourceSummary');
        if (summaryEl) {
            const rawAmt = typeof ghostLike.raw_amount !== 'undefined' ? parseFloat(String(ghostLike.raw_amount)) : (parseFloat(String(ghostLike.amount)) || 0);
            const isPositive = rawAmt >= 0;
            const absAmt = Math.abs(parseFloat(String(ghostLike.amount)) || rawAmt || 0);
            const amtFmt = (isPositive ? '+ ' : '- ') + formatCurrency(absAmt);
            const amtColor = isPositive ? 'var(--accent-success, #10b981)' : 'var(--text-main, #f87171)';
            const dateStr = ghostLike.date_operation ? String(ghostLike.date_operation).substring(0, 10) : '';

            summaryEl.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px; margin-bottom: 6px;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span class="badge ghost-badge" style="background: rgba(99, 102, 241, 0.2); color: #6366f1; font-weight: 700; padding: 2px 6px; border-radius: 4px; font-size: 12px;">📋 ${window.i18n ? window.i18n.t('bank_sync_status_to_add') || 'Revue' : 'Revue'}</span>
                        <span style="font-weight: 700; font-size: 13px; color: var(--text-main);">${window.escapeHtml ? window.escapeHtml(ghostLike.description) : ghostLike.description}</span>
                    </div>
                    <span style="font-weight: 800; font-size: 14px; color: ${amtColor};">${amtFmt}</span>
                </div>
                <div style="display: flex; gap: 12px; font-size: 12px; color: var(--text-muted); flex-wrap: wrap;">
                    <span>📅 ${dateStr}</span>
                    <span>•</span>
                    <span>💳 ${window.escapeHtml ? window.escapeHtml(ghostLike.account_name || '') : (ghostLike.account_name || '')}</span>
                    ${ghostLike.raw_description && ghostLike.raw_description !== ghostLike.description ? `<span>•</span><span style="font-style: italic;">🏦 ${window.escapeHtml ? window.escapeHtml(ghostLike.raw_description) : ghostLike.raw_description}</span>` : ''}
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

        // Lancer la recherche initiale
        this.searchDbTransactions('', ghostLike.account_id, true);
    },

    onSyncDescInput(accIdx:number, csvId:string, inputEl:HTMLInputElement) {
        const desc = inputEl.value;
        this.updateTxDesc(accIdx, csvId, desc);

        // Si la description correspond à un élément connu de l'historique : auto-compléter la catégorie
        if (this.descriptions && this.descriptions[desc]) {
            const data = this.descriptions[desc];
            if (data.category) {
                this.updateTxCat(accIdx, csvId, data.category);
                if (categoryPicker) {
                    categoryPicker.setValue(`catSel_${csvId}`, data.category, false);
                }
                const triggerEl = document.getElementById(`catSel_${csvId}_trigger`);
                if (triggerEl) {
                    triggerEl.style.transition = 'box-shadow 0.2s ease, border-color 0.2s ease';
                    triggerEl.style.borderColor = 'var(--accent, #6366f1)';
                    triggerEl.style.boxShadow = '0 0 0 2px rgba(99, 102, 241, 0.25)';
                    setTimeout(() => {
                        triggerEl.style.borderColor = '';
                        triggerEl.style.boxShadow = '';
                    }, 800);
                }
            }
        }
    },

    updateTxDesc(accIdx:number, csvId:string, newDesc:string) {
        const tx = this.previewData?.accounts[accIdx]?.transactions.find(t => t.csv_id === csvId);
        if (tx) {
            tx.description = newDesc;
            this.persistPendingData();
        }
    },

    updateTxCat(accIdx:number, csvId:string, newCat:string) {
        const tx = this.previewData?.accounts[accIdx]?.transactions.find(t => t.csv_id === csvId);
        if (tx) {
            tx.category = newCat || null;
            tx.smart_is_manual = true;
            this.persistPendingData();
        }
    },

    updateTxDate(accIdx:number, csvId:string, newDate:string) {
        const tx = this.previewData?.accounts[accIdx]?.transactions.find(t => t.csv_id === csvId);
        if (tx) {
            tx.date_operation = newDate;
            this.persistPendingData();
        }
    },

    updateTxAmount(accIdx:number, csvId:string, newAmt:string) {
        const tx = this.previewData?.accounts[accIdx]?.transactions.find(t => t.csv_id === csvId);
        if (tx) {
            const val = parseFloat(newAmt) || 0;
            tx.amount = Math.abs(val);
            tx.raw_amount = Number(tx.raw_amount) < 0 ? -Math.abs(val) : Math.abs(val);
            this.persistPendingData();
        }
    },

    async removeTxRow(csvId:string) {
        if (!this.previewData) return;
        const currentAcc = this.previewData.accounts[this.currentAccountIndex];
        if (currentAcc) {
            const tx = currentAcc.transactions.find(t => t.csv_id === csvId);
            if (tx) {
                tx._excluded = true;
                tx.is_dismissed = true;
            }
            try {
                await API.post(`/api/bank-sync/dismiss-ghost/${encodeURIComponent(csvId)}`);
            } catch (_) {}
            this.renderReviewTable();
            this.showToast(window.i18n ? window.i18n.t('ghost_dismissed') || 'Opération ignorée' : 'Opération ignorée', 'info');
        }
    },

    async restoreReviewRow(csvId:string) {
        if (!this.previewData) return;
        const currentAcc = this.previewData.accounts[this.currentAccountIndex];
        if (currentAcc) {
            const tx = currentAcc.transactions.find(t => t.csv_id === csvId);
            if (tx) {
                tx._excluded = false;
                tx.is_dismissed = false;
                tx.is_auto_dismissed = false;
            }
            try {
                await API.post(`/api/bank-sync/restore-ghost/${encodeURIComponent(csvId)}`);
            } catch (_) {}
            this.renderReviewTable();
            this.showToast(window.i18n ? window.i18n.t('bank_sync_restored_success') || 'Opération réintégrée dans la synchronisation' : 'Opération réintégrée dans la synchronisation', 'success');
        }
    },

    // ── AUTO-CATÉGORISATION & NOMMAGE (Déterministe & IA) ───────────
    async classifyRowWithAI(csvId:string, btnEl:HTMLButtonElement | null) {
        const currentAcc = this.previewData?.accounts[this.currentAccountIndex];
        const tx = currentAcc?.transactions.find(t => t.csv_id === csvId);
        if (!tx) return;

        const originalText = btnEl ? btnEl.innerText : '✨';
        if (btnEl) {
            btnEl.innerText = '⏳';
            btnEl.disabled = true;
        }

        tx._ai_analyzing = true;
        this.renderReviewTable();

        try {
            const rawLabel = tx.raw_description || tx.description;
            const txType = tx.type || (tx.amount && parseFloat(String(tx.amount)) > 0 ? 'income' : 'expense_var');
            const res = await API.post<Suggestion>('/api/smart-labels/simulate', {
                raw_label: rawLabel,
                use_ai_fallback: this.isAIEnabled(),
                tx_type: txType,
                amount: tx.amount ? parseFloat(String(tx.amount)) : null
            });

            tx._ai_analyzing = false;

            if (res) {
                if (res.description) {
                    tx.description = res.description;
                }
                if (res.category) {
                    tx.category = res.category;
                }
                tx.smart_suggested = true;
                tx.smart_source = res.source;
                tx.smart_confidence = res.confidence ?? 0.85;
                tx.smart_is_manual = !!res.is_manual;
                tx.smart_is_multi_category = !!res.is_multi_category;
                tx.smart_is_fallback = !!res.smart_is_fallback;
                tx.smart_is_new_category = !!res.smart_is_new_category;
                if (res.mapping_id) {
                    tx.smart_mapping_id = res.mapping_id;
                }
                tx._ai_just_updated = true;

                this.renderReviewTable();
                this.persistPendingData();

                setTimeout(() => {
                    delete tx._ai_just_updated;
                    const rowEl = document.getElementById(`syncRow_${tx.csv_id}`);
                    if (rowEl) rowEl.classList.remove('is-ai-updated');
                }, 3500);

                const isAi = (res.source === 'ai');
                const catName = res.category || (window.i18n ? window.i18n.t('uncategorized') || 'Non catégorisé' : 'Non catégorisé');
                let toastMsg = '';
                let toastType = 'success';
                if (!res.category) {
                    toastMsg = window.i18n ? (window.i18n.t('smart_label_no_category_found') || 'Aucune catégorie correspondante trouvée') : 'Aucune catégorie correspondante trouvée';
                    toastType = 'info';
                } else if (isAi) {
                    const toastTpl = window.i18n ? window.i18n.t('smart_label_ai_classified_toast') : "✨ Nommé '{name}' et classé dans '{category}'";
                    toastMsg = (toastTpl || "✨ Nommé '{name}' et classé dans '{category}'").replace('{name}', res.description || tx.description).replace('{category}', catName);
                } else {
                    toastMsg = window.i18n ? (window.i18n.t('smart_label_suggested_success') || 'Catégorie suggérée appliquée') : 'Catégorie suggérée appliquée';
                }
                this.showToast(toastMsg, toastType);
            } else {
                this.renderReviewTable();
            }
        } catch (err) {
            tx._ai_analyzing = false;
            this.renderReviewTable();
            this.showToast('Erreur : ' + (err instanceof Error && 'detail' in err && err.detail ? String(err.detail) : errorMessage(err)), 'error');
        } finally {
            if (btnEl) {
                btnEl.innerText = originalText;
                btnEl.disabled = false;
            }
        }
    },

    categorizeRowAI(csvId:string, btnEl:HTMLButtonElement | null) {
        return this.classifyRowWithAI(csvId, btnEl);
    },

    async categorizeAllNewAI() {
        if (!this.isAIEnabled() || !this.previewData) return;

        const currentAcc = this.previewData.accounts[this.currentAccountIndex];
        if (!currentAcc || !currentAcc.transactions) return;

        const uncatTxs = currentAcc.transactions.filter(t => !t.is_reconciled && (!t.category || t.smart_is_fallback || (t.smart_source === 'multi_category' && !t.smart_is_manual)));
        if (uncatTxs.length === 0) {
            this.showToast('Toutes les nouvelles opérations sont déjà catégorisées.', 'info');
            return;
        }

        // Marquer visuellement les lignes en cours d'analyse
        uncatTxs.forEach(tx => {
            tx._ai_analyzing = true;
        });
        this.renderReviewTable();

        this.showAiBanner();
        const btn = document.querySelector<HTMLButtonElement>('#btnSyncCategorizeAllAI');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<span>⏳</span> <span>${(window.i18n && window.i18n.t('smart_review_ai_btn_running')) || 'Analyse IA locale...'}</span>`;
        }

        try {
            const rawLabels = Array.from(new Set(uncatTxs.map(t => t.raw_description || t.description)));
            const txTypesMap:Record<string,string> = {};
            uncatTxs.forEach(t => {
                const raw = t.raw_description || t.description;
                const rawAmt = typeof t.raw_amount !== 'undefined' ? parseFloat(String(t.raw_amount)) : (parseFloat(String(t.amount)) || 0);
                txTypesMap[raw] = rawAmt < 0 ? 'expense_var' : 'income';
            });

            const res = await API.post<{results:Record<string,Suggestion>}>('/api/smart-labels/resolve-batch', {
                labels: rawLabels,
                use_ai_fallback: true,
                auto_fallback_category: true,
                tx_types: txTypesMap
            });

            if (res && res.results) {
                let updatedCount = 0;
                uncatTxs.forEach(tx => {
                    tx._ai_analyzing = false;
                    const raw = tx.raw_description || tx.description;
                    const match = res.results[raw];
                    if (match) {
                        if (match.description && match.description !== raw) {
                            tx.description = match.description;
                        }
                        if (match.category) {
                            tx.category = match.category;
                        }
                        tx.smart_suggested = true;
                        tx.smart_source = match.source;
                        tx.smart_confidence = match.confidence ?? 0.85;
                        tx.smart_is_manual = !!match.is_manual;
                        tx.smart_is_multi_category = !!match.is_multi_category;
                        tx.smart_is_fallback = !!match.smart_is_fallback;
                        tx.smart_is_new_category = !!match.smart_is_new_category;
                        if (match.mapping_id) {
                            tx.smart_mapping_id = match.mapping_id;
                        }
                        tx._ai_just_updated = true;
                        updatedCount++;
                    }
                });

                this.renderReviewTable();
                this.updateReviewSummary();

                if (this.previewData) {
                    this.previewData._ai_analyzed = true;
                }
                const currentSig = this._getBatchSignature(this.previewData);
                if (currentSig) {
                    this._markBatchAnalyzed(currentSig);
                }
                this.persistPendingData();

                // Estomper l'animation de succès après 3.5s
                setTimeout(() => {
                    uncatTxs.forEach(tx => {
                        delete tx._ai_just_updated;
                    });
                    document.querySelectorAll('.review-tx-row.is-ai-updated').forEach(el => {
                        el.classList.remove('is-ai-updated');
                    });
                }, 3500);

                if (updatedCount > 0) {
                    const successMsg = (window.i18n && window.i18n.tp)
                        ? window.i18n.tp('smart_review_ai_banner_success', { count: updatedCount })
                        : `Catégorisation IA terminée : ${updatedCount} opération(s) analysée(s)`;
                    this.showAiBanner(successMsg, true);
                    this.showToast(`${updatedCount} opération(s) traitée(s) par le pipeline IA !`, 'success');
                } else {
                    this.hideAiBanner();
                }
            } else {
                uncatTxs.forEach(tx => {
                    tx._ai_analyzing = false;
                });
                this.renderReviewTable();
                this.hideAiBanner();
            }
        } catch (err) {
            uncatTxs.forEach(tx => {
                tx._ai_analyzing = false;
            });
            this.renderReviewTable();
            this.hideAiBanner();
            this.showToast('Erreur IA en lot : ' + (err instanceof Error && 'detail' in err && err.detail ? String(err.detail) : errorMessage(err)), 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<span>✨</span> <span>${window.i18n.t('bank_categorize_all_ai')}</span>`;
            }
        }
    },

    updateReviewSummary() {
        const box = document.getElementById('reviewSummaryBox');
        if (!box || !this.previewData || !this.previewData.accounts) return;

        const currentAcc = this.previewData.accounts[this.currentAccountIndex];
        const currentTxs = currentAcc?.transactions || [];

        // Compteurs pour le compte actuellement affiché
        let accNew = 0;
        let accReconciled = 0;
        let accComing = 0;
        let accIgnored = 0;
        let accComingAmount = 0.0;

        currentTxs.forEach(tx => {
            const isIgnored = ignoredInReview(tx);
            if (isIgnored) {
                accIgnored++;
            } else if (tx.is_coming) {
                accComing++;
                const rawAmt = typeof tx.raw_amount !== 'undefined' ? parseFloat(String(tx.raw_amount)) : (parseFloat(String(tx.amount)) || 0);
                accComingAmount += rawAmt;
            } else if (tx.is_reconciled) {
                accReconciled++;
            } else {
                accNew++;
            }
        });

        // Mise à jour dynamique des boutons de filtre avec les compteurs
        const btnPending = document.getElementById('btnSyncFilterPending');
        const btnAll = document.getElementById('btnSyncFilterAll');
        const btnAdd = document.getElementById('btnSyncFilterAdd');
        const btnRec = document.getElementById('btnSyncFilterReconcile');
        const btnComing = document.getElementById('btnSyncFilterComing');
        const btnIgnored = document.getElementById('btnSyncFilterIgnored');

        const accPending = accNew + accReconciled + accComing;
        const lblPending = (window.i18n && window.i18n.t('bank_sync_filter_pending')) || 'À traiter';
        const lblAll = (window.i18n && window.i18n.t('bank_sync_filter_all')) || 'Toutes';
        const lblAdd = (window.i18n && window.i18n.t('bank_sync_filter_add')) || 'À ajouter';
        const lblRec = (window.i18n && window.i18n.t('bank_sync_filter_reconcile')) || 'À rapprocher';
        const lblComing = (window.i18n && window.i18n.t('bank_sync_filter_coming')) || 'En attente en ligne';
        const lblIgnored = (window.i18n && window.i18n.t('bank_sync_status_already_processed_short')) || 'Déjà traitées';

        if (btnPending) btnPending.textContent = `⚡ ${lblPending} (${accPending})`;
        if (btnAll) btnAll.textContent = `${lblAll} (${currentTxs.length})`;
        if (btnAdd) btnAdd.textContent = `${lblAdd} (+${accNew})`;
        if (btnRec) btnRec.textContent = `${lblRec} (${accReconciled})`;
        if (btnComing) {
            btnComing.textContent = `⏳ ${lblComing} (${accComing})`;
            btnComing.style.display = accComing > 0 ? 'inline-block' : 'none';
        }
        if (btnIgnored) btnIgnored.textContent = `${lblIgnored} (${accIgnored})`;

        // Compteurs globaux pour le résumé
        let totalNew = 0;
        let totalReconciled = 0;
        let totalComing = 0;
        let totalIgnored = 0;

        this.previewData.accounts.forEach(acc => {
            (acc.transactions || []).forEach(tx => {
                const isIgnored = ignoredInReview(tx);
                if (isIgnored) {
                    totalIgnored++;
                } else if (tx.is_coming) {
                    totalComing++;
                } else if (tx.is_reconciled) {
                    totalReconciled++;
                } else {
                    totalNew++;
                }
            });
        });

        const toAddStr = window.i18n.tp('bank_sync_summary_to_add', { count: totalNew });
        const toRecStr = window.i18n.tp('bank_sync_summary_to_reconcile', { count: totalReconciled });
        const comingStr = window.i18n.tp ? window.i18n.tp('bank_sync_summary_coming', { count: totalComing }) : `${totalComing} en attente en ligne`;
        const ignoredStr = (window.i18n.tp ? window.i18n.tp('bank_sync_summary_ignored', { count: totalIgnored }) : `${totalIgnored} déjà en base`).replace(/\(déjà en base\)/i, '(déjà traitées ou exclues)');

        // ── Badge solde fichier CSV ou solde bancaire ──
        const isCsvMode = this._reviewSource === 'csv_import';
        let balanceBadgeHtml = '';

        if (isCsvMode) {
            // Mode Import CSV — badge solde fichier
            const fileBalance = this.previewData?._fileBalance;
            if (fileBalance != null) {
                balanceBadgeHtml = `<span class="badge" style="background: rgba(99, 102, 241, 0.12); color: var(--accent); border: 1px solid rgba(99, 102, 241, 0.3); font-weight: 700; padding: 3px 10px; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 4px;" title="${(window.i18n ? window.i18n.t('import_file_balance_tooltip') || 'Solde détecté dans le fichier importé' : 'Solde détecté dans le fichier importé').replace(/"/g, '&quot;')}">📊 ${window.i18n ? window.i18n.t('import_file_balance') || 'Solde fichier' : 'Solde fichier'} : ${formatCurrency(Number(fileBalance))}</span>`;
            }
        } else if (currentAcc && typeof currentAcc.bank_balance === 'number' && typeof currentAcc.local_reconciled_balance === 'number') {
            const delta = Math.round((currentAcc.bank_balance - currentAcc.local_reconciled_balance) * 100) / 100;
            if (Math.abs(delta) < 0.005) {
                balanceBadgeHtml = `<span class="badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-weight: 700; padding: 2px 8px; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 4px;" title="${(window.i18n ? window.i18n.t('bank_sync_balance_tooltip_synced') : 'Soldes conformes').replace(/"/g, '&quot;')}">🟢 ${window.i18n ? window.i18n.t('bank_sync_balance_synced') || 'Soldes conformes' : 'Soldes conformes'} (${formatCurrency(currentAcc.bank_balance)})</span>`;
            } else {
                const diffFormatted = (delta > 0 ? '+' : '') + formatCurrency(delta);

                // Calculer l'impact net des opérations actives (non exclues) qui vont modifier le solde rapproché
                let netSyncImpact = 0.0;
                let hasResolvingTx = false;
                currentTxs.forEach(tx => {
                    const isIgnored = tx._excluded || tx.is_dismissed || tx.is_auto_dismissed || (tx.is_reconciled && tx.already_reconciled);
                    if (!isIgnored) {
                        const rawAmt = typeof tx.raw_amount !== 'undefined' ? parseFloat(String(tx.raw_amount)) : (parseFloat(String(tx.amount)) || 0);
                        if (!tx.is_coming) {
                            netSyncImpact += rawAmt;
                        }
                        if (tx._resolves_diff) {
                            hasResolvingTx = true;
                        }
                    }
                });

                const isResolvedBySync = hasResolvingTx || Math.abs(Math.round(netSyncImpact * 100) / 100 - delta) < 0.01;
                const isExplainedByComing = !isResolvedBySync && accComing > 0 && Math.abs(Math.abs(accComingAmount) - Math.abs(delta)) < 0.01;

                let explanationText = '';
                if (isResolvedBySync) {
                    explanationText = ` • 💡 ${window.i18n ? window.i18n.t('bank_sync_delta_resolved_by_sync') || 'Sera résolu par la validation des opérations.' : 'Sera résolu par la validation des opérations.'}`;
                } else if (isExplainedByComing) {
                    explanationText = ` • 💡 ${window.i18n ? window.i18n.tp('bank_sync_delta_explained_by_coming', { count: accComing }) : `Correspond aux ${accComing} opération(s) en attente en ligne.`}`;
                }

                const deltaTip = isResolvedBySync
                    ? (window.i18n ? window.i18n.t('bank_sync_delta_resolved_by_sync_tip') || "L'écart sera automatiquement comblé lors de l'enregistrement de vos opérations sélectionnées." : "L'écart sera automatiquement comblé lors de l'enregistrement de vos opérations sélectionnées.").replace(/"/g, '&quot;')
                    : (isExplainedByComing
                        ? (window.i18n ? window.i18n.tp('bank_sync_delta_explained_by_coming', { count: accComing }) : `L'écart de ${diffFormatted} s'explique par les opérations en attente de débit par la banque.`).replace(/"/g, '&quot;')
                        : (window.i18n ? window.i18n.t('bank_sync_balance_tooltip_diff') : 'Écart de solde').replace(/"/g, '&quot;'));

                const shouldShowAdjustBtn = !isResolvedBySync && !isExplainedByComing;

                const adjustBtnHtml = `<span onclick="window.BankSyncView.openBalanceAdjustModal(${currentAcc.account_id}, ${window.jsArg(currentAcc.account_name || 'Compte')}, ${currentAcc.bank_balance}, ${currentAcc.local_reconciled_balance}, ${delta})" style="cursor: pointer; background: rgba(239, 68, 68, 0.2); padding: 1px 5px; border-radius: 3px; font-size: 12px; margin-left: 6px;" title="${(window.i18n ? window.i18n.t('bank_sync_balance_adjust_tooltip') : 'Cliquer pour ajuster le solde').replace(/"/g, '&quot;')}">${window.i18n ? window.i18n.t('bank_sync_balance_adjust_btn') || '⚡ Ajuster' : '⚡ Ajuster'}</span>`;

                const badgeBg = isResolvedBySync ? 'rgba(16, 185, 129, 0.12)' : (isExplainedByComing ? 'rgba(245, 158, 11, 0.12)' : 'rgba(239, 68, 68, 0.12)');
                const badgeColor = isResolvedBySync ? '#10b981' : (isExplainedByComing ? '#d97706' : '#ef4444');
                const badgeBorder = isResolvedBySync ? 'rgba(16, 185, 129, 0.35)' : (isExplainedByComing ? 'rgba(245, 158, 11, 0.35)' : 'rgba(239, 68, 68, 0.3)');

                const rawReconciled = window.i18n ? window.i18n.t('bank_sync_reconciled_word') : '';
                const lblReconciled = (rawReconciled && rawReconciled !== 'bank_sync_reconciled_word') ? rawReconciled : 'Rapproché';
                balanceBadgeHtml = `<span class="badge" style="background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder}; font-weight: 700; padding: 3px 10px; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 4px;" title="${deltaTip}"><span>⚠️ ${window.i18n ? window.i18n.t('bank_sync_balance_diff') || 'Écart' : 'Écart'} : ${diffFormatted} (Banque : ${formatCurrency(currentAcc.bank_balance)} • ${lblReconciled} : ${formatCurrency(currentAcc.local_reconciled_balance)})${explanationText}</span>${shouldShowAdjustBtn ? adjustBtnHtml : ''}</span>`;
            }
        }

        if (this.reviewMode === 'statement') {
            const accTxs = currentAcc?.transactions || [];
            const countAutoRec = accTxs.filter(t => t.audit_status === 'auto_reconciled' || (t.is_reconciled && !t.already_reconciled && !t.is_coming)).length;
            const countAutoCom = accTxs.filter(t => t.audit_status === 'auto_committed').length;
            const countPending = accTxs.filter(t => t.audit_status === 'pending_review' || (!t.audit_status && !t.is_reconciled && !t.is_dismissed && !t.is_auto_dismissed)).length;
            const countAlready = accTxs.filter(t => t.audit_status === 'already_reconciled' || (t.is_reconciled && t.already_reconciled)).length;

            box.innerHTML = `
                <span title="Opérations visualisées">📋 <strong>${accTxs.length} opération(s) au relevé</strong></span>
                ${countAutoRec > 0 ? `<span style="color: #10b981;">🤖 <strong>${countAutoRec} auto-rapprochée(s)</strong></span>` : ''}
                ${countAutoCom > 0 ? `<span style="color: var(--accent);">🤖 <strong>${countAutoCom} auto-enregistrée(s)</strong></span>` : ''}
                ${countPending > 0 ? `<span style="color: #d97706;">⚡ <strong>${countPending} à arbitrer</strong></span>` : ''}
                ${countAlready > 0 ? `<span style="color: var(--text-muted);">✅ <strong>${countAlready} déjà en base</strong></span>` : ''}
                ${balanceBadgeHtml ? `<span style="border-left: 1px solid var(--border-color); padding-left: 12px; margin-left: 4px;">${balanceBadgeHtml}</span>` : ''}
            `;
            return;
        }

        box.innerHTML = `
            <span>🟢 <strong>${toAddStr}</strong></span>
            <span>🔵 <strong>${toRecStr}</strong></span>
            ${!isCsvMode && totalComing > 0 ? `<span style="color: #d97706; cursor: pointer;" onclick="window.BankSyncView.setReviewFilter('coming')" title="Filtrer les opérations en attente">⏳ <strong>${comingStr}</strong></span>` : ''}
            <span style="color: var(--text-muted);">⚪ <strong>${ignoredStr}</strong></span>
            ${balanceBadgeHtml ? `<span style="border-left: 1px solid var(--border-color); padding-left: 12px; margin-left: 4px;">${balanceBadgeHtml}</span>` : ''}
        `;
    },

    async commitSync() {
        if (!this.previewData) return;
        const isCsvImport = this._reviewSource === 'csv_import';

        // En mode CSV, vérifier que tous les comptes concernés sont assignés
        if (isCsvImport) {
            const unassignedAcc = this.previewData.accounts?.find(a => !a.account_id && a.transactions && a.transactions.some(t => !t._excluded));
            if (unassignedAcc) {
                this.showToast(window.i18n ? window.i18n.t('msg_select_account') || 'Veuillez sélectionner un compte pour chaque onglet avant de valider.' : 'Veuillez sélectionner un compte pour chaque onglet avant de valider.', 'warning');
                return;
            }
        } else if (!this.activeConnId) {
            return;
        }

        const allTxs:(Partial<Omit<ReviewOperation,'account_id'>> & {account_id?:number | null})[] = [];
        this.previewData.accounts.forEach(acc => {
            (acc.transactions || []).forEach(tx => {
                if (tx._excluded) return; // Ignorer les opérations décochées par l'utilisateur
                allTxs.push({
                    account_id: acc.account_id,
                    date_operation: tx.date_operation,
                    description: tx.description,
                    raw_description: tx.raw_description || tx.description,
                    amount: tx.raw_amount != null ? tx.raw_amount : tx.amount,
                    raw_amount: tx.raw_amount,
                    category: tx.category,
                    csv_id: tx.csv_id,
                    is_reconciled: tx.is_reconciled,
                    already_reconciled: tx.already_reconciled,
                    matched_db_id: tx.matched_db_id,
                    is_coming: !!tx.is_coming,
                    attachments: tx.attachments || null,
                    check_slip_number: tx.check_slip_number || null
                });
            });
        });

        if (allTxs.length === 0) {
            this.showToast(window.i18n ? window.i18n.t('bank_sync_no_selected_txs') || 'Aucune opération sélectionnée à valider.' : 'Aucune opération sélectionnée à valider.', 'warning');
            return;
        }

        try {
            const targetConnId = isCsvImport ? -1 : this.activeConnId;
            const res = await API.post<{imported:number;reconciled:number}>(`/api/bank-sync/connections/${targetConnId}/commit`, {
                transactions: allTxs,
                user_name: window.app?.currentUser || null,
                lang: window.i18n?.currentLang || 'fr'
            });

            // Mettre à jour le preview en conservant les opérations non traitées (décochées) et les opérations en attente banque
            const committedCsvSet = new Set(allTxs.filter(t => !t.is_coming).map(t => t.csv_id).filter(Boolean));
            let hasRemaining = false;
            if (this.previewData && this.previewData.accounts) {
                this.previewData.accounts.forEach(acc => {
                    if (acc.transactions) {
                        acc.transactions = acc.transactions.filter(t => !committedCsvSet.has(t.csv_id));
                        if (acc.transactions.length > 0) hasRemaining = true;
                    }
                });
            }

            this.closeReviewModal();

            if (isCsvImport) {
                if (hasRemaining) {
                    this.saveCachedPreview('csv_import', this.previewData);
                    this.saveCachedPreview(-1, this.previewData);
                } else {
                    this.clearCachedPreview('csv_import');
                    this.clearCachedPreview(-1);
                    this.clearMatchOverrides('csv_import');
                    this.clearMatchOverrides(-1);
                }
                const count = res.imported || allTxs.length;
                const recCount = res.reconciled || 0;
                let msg = window.i18n ? window.i18n.tp('msg_import_done', { count }) || `${count} opération(s) importée(s).` : `${count} opération(s) importée(s).`;
                if (recCount > 0) {
                    msg += ` (✔ ${recCount} rapprochée(s))`;
                }
                this.showToast(msg, 'success');
                await this.loadPendingSync(true);
            } else {
                if (this.activeConnId) {
                    if (hasRemaining) {
                        this.saveCachedPreview(this.activeConnId, this.previewData);
                    } else {
                        this.clearCachedPreview(this.activeConnId);
                        this.clearMatchOverrides(this.activeConnId);
                    }
                }
                const comingCount = allTxs.filter(t => t.is_coming).length;
                let toastMsg = (window.i18n && window.i18n.tp)
                    ? window.i18n.tp('bank_sync_commit_toast', { imported: res.imported, reconciled: res.reconciled }) || `Synchronisation validée : +${res.imported} ajoutée(s), ✔ ${res.reconciled} rapprochée(s)`
                    : `Synchronisation validée : +${res.imported} ajoutée(s), ✔ ${res.reconciled} rapprochée(s)`;
                if (comingCount > 0) {
                    const comingSuffix = (window.i18n && window.i18n.tp)
                        ? window.i18n.tp('bank_sync_commit_toast_coming', { count: comingCount }) || `, ⏳ ${comingCount} en attente banque`
                        : `, ⏳ ${comingCount} en attente banque`;
                    toastMsg += comingSuffix;
                }
                this.showToast(toastMsg, 'success');
                await this.loadConnections();
                await this.loadPendingSync(true);
            }

            // Rafraîchir toutes les vues
            if (window.OverviewView && window.OverviewView.init) {
                window.OverviewView.init();
            }
            if (window.AccountsView && window.AccountsView.loadData) {
                window.AccountsView.loadData();
            }
            if (window.TimelineView && window.TimelineView.loadData) {
                window.TimelineView.loadData();
            }
            if (window.AllOperationsView && window.AllOperationsView.loadData) {
                window.AllOperationsView.loadData();
            }
            if (window.BudgetsView && typeof window.BudgetsView.loadBudgets === 'function') {
                Promise.all([
                    window.BudgetsView.loadBudgets(),
                    window.BudgetsView.loadAllStatuses ? window.BudgetsView.loadAllStatuses() : Promise.resolve(),
                    window.BudgetsView.loadAutopilotSuggestions ? window.BudgetsView.loadAutopilotSuggestions() : Promise.resolve()
                ]).then(() => {
                    if (window.app?.currentView === 'budgets' && typeof window.BudgetsView.renderStatus === 'function') {
                        window.BudgetsView.renderStatus();
                    }
                }).catch(() => {});
            }
            if (window.app && window.app.refreshSidebar) {
                window.app.refreshSidebar();
            }
            window.dispatchEvent(new CustomEvent('budgets:refresh'));
        } catch (err) {
            this.showToast('Erreur lors de la validation : ' + (err instanceof Error && 'detail' in err && err.detail ? String(err.detail) : errorMessage(err)), 'error');
        }
    },

});
