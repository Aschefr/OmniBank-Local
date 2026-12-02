import {offsetDate} from './offsetDate';
import {inferOperationType, mountOperationAttachments, mountOperationDescription, mountOperationEnvelope, mountOperationSchedule, mountPendingTransfers, mountPropagationDialog, mountSeriesActions, mountTransferDestination, occurrenceLimit, recurrenceFields, renderOperationAccounts, renderOperationCategories} from '../main';
import {controllerMethods} from '../controllerMethods';
import {api as API} from '../common/api';
import {withButtonLoading} from '../common/progress';
import {errorMessage} from '../banking/vault';
import type {PendingOperation} from '../banking/pendingSummary';
import type {LedgerTransaction} from './TransactionRow';
import type {Category} from '../categories/types';
type Profile = Parameters<typeof mountTransferDestination>[1]['profiles'][number];
import type {DescriptionProps} from './OperationDescription';

interface Entry extends LedgerTransaction {planned_amount?:number; holds_bank_line?:boolean; raw_description?:string; is_salary?:boolean}
interface Context {isManual?:boolean;
    decisionId?:number; txId?:number | null; batchId?:string; decisionType?:string; action?:string;
    confidenceScore?:number; inferredType?:string; isReview?:boolean; targetForecastId?:number;
}
interface Decision {has_decision:boolean; decision_id?:number;batch_id?:string;decision_type?:string;action?:string;confidence_score?:number;inferred_type?:string;is_review?:boolean}
interface Saved {message?:string; id:number; action_id?:number; status?:string;action?:string; transaction_id?:number;updated?:number;template_description?:string}
interface Rate {from_currency:string;to_currency:string;rate:number;updated_at?:string}
interface Draft {
    date_operation:string;description:string;amount:number;type:string;category:string|null;reconciliation_date:string|null;
    from_account_id:number|null;to_account_id:number|null;check_slip_number:string|null;attachments:string|null;budget_id:number|null;
    is_salary:boolean|null;is_skipped:boolean;original_amount:number|null;original_currency:string|null;modified_by?:string;created_by?:string;
    frequency?:string;day_of_month?:number;max_occurrences?:number|null;recurrence_id?:number;
}
interface FormState {
    profilesList:Profile[]; _ghostIsComing:boolean; _isSkipped:boolean; _categoriesListenerBound?:boolean; _recentlyCreatedId?:number | null;
    pendingSaveData:Draft; _newRecurrence?:{frequency:string;max_occurrences:number|null;type:string}|null;
    _ghostRawDesc?:string | null; _pendingTransferRequest:symbol | null; _originalDescription?:DescriptionProps['original'];
    _attachments:ReturnType<typeof mountOperationAttachments> | null;
    _schedule:ReturnType<typeof mountOperationSchedule>;
    _seriesActions:ReturnType<typeof mountSeriesActions> | null;
    _propagation:ReturnType<typeof mountPropagationDialog> | null;
    _destination:ReturnType<typeof mountTransferDestination> | null;
    _pendingTransfers:ReturnType<typeof mountPendingTransfers> | null;
    _envelope:ReturnType<typeof mountOperationEnvelope> | null;
    _description:ReturnType<typeof mountOperationDescription> | null;
}

async function refreshAfterDeletion() {
    const refreshPromises = [window.app.refreshSidebar()];
    if (window.app.currentView === 'dashboard' && window.TimelineView?.loadData) refreshPromises.push(window.TimelineView.loadData());
    if (window.app.currentView === 'all_operations' && window.AllOperationsView?.loadData) refreshPromises.push(window.AllOperationsView.loadData());
    if (window.app.currentView === 'overview' && window.OverviewView) refreshPromises.push(window.OverviewView.loadData ? window.OverviewView.loadData() : window.OverviewView.init());
    await Promise.all(refreshPromises);
}

export const operationForm = controllerMethods<FormState>()({
    categories: [] as Category[],
    accounts: [] as (NonNullable<Window['app']['accounts']>[number] & {currency?:string})[],
    descriptions: {} as DescriptionProps['history'],
    currentTxId: null as number | null,
    currentTxBase: null as Entry | null,
    keepOpen: false,
    clearAfterSave: false,
    lastSavedId: null as number | null,
    _deleteMode: false,
    _pendingDelete: false,
    _pendingDeleteTimer: null as number | null,
    _ghostMode: false,
    _ghostCsvId: null as string | null,
    _ghostConnId: null as number | null,
    autopilotContext: null as Context | null,
    _selectedLinkTarget: null as Entry | null,

    _setupCategoriesListener() {
        if (this._categoriesListenerBound) return;
        this._categoriesListenerBound = true;
        window.addEventListener('categoriesUpdated', () => {
            // Reload categories if the modal is currently open
            if (document.getElementById('operationModal')?.style.display === 'flex') {
                this.loadCategories();
            }
        });
    },

    async init() {
        this._setupCategoriesListener();
        await this.loadAccounts();
        await this.loadCategories();
        await this.loadDescriptions();
        await this.loadProjectBudgets();

        // Load keepOpen from localStorage
        const storedKeepOpen = ProfileStorage.get('form_keep_open');
        this.keepOpen = storedKeepOpen === 'true';
        const cb = document.querySelector<HTMLInputElement>('#op_keep_open');
        if (cb) {
            cb.checked = this.keepOpen;
        }
        // Load clearAfterSave from localStorage
        const storedClear = ProfileStorage.get('form_clear_after_save');
        this.clearAfterSave = storedClear === 'true';
        this._updateClearBtnVisibility();
        this._updateClearBtnStyle();
        this.updateCancelButtonText();
    },

    adjustDate(inputId:string, offset:number) {
        const input = document.getElementById(inputId) as HTMLInputElement | null;
        if (!input) return;
        let val = input.value;
        if (!val) {
            val = new Date().toISOString().split('T')[0];
        }
        const adjusted = offsetDate(val, offset);
        if (adjusted) input.value = adjusted;
    },

    updateCancelButtonText() {
        const cancelBtn = document.querySelector<HTMLButtonElement>('#op_cancel_btn');
        if (cancelBtn) {
            if (this.keepOpen) {
                cancelBtn.setAttribute('data-i18n', 'btn_close');
                cancelBtn.textContent = window.i18n.t('btn_close');
            } else {
                cancelBtn.setAttribute('data-i18n', 'btn_cancel');
                cancelBtn.textContent = window.i18n.t('btn_cancel');
            }
        }
    },

    async loadProjectBudgets() {
        try {
            const all = await API.get<Parameters<typeof mountOperationEnvelope>[1]['budgets']>('/api/budgets/');
            const props:Parameters<typeof mountOperationEnvelope>[1] = { budgets: all, t: key => window.i18n.t(key) };
            if (this._envelope) this._envelope.update(props);
            else this._envelope = mountOperationEnvelope(document.getElementById('op_budget_container')!, props);
        } catch(e) { /* budgets endpoint not critical */ }
    },

    async open() {
        this._prepareEditorFields();
        this.currentTxId = null;
        this.currentTxBase = null;

        document.querySelector<HTMLInputElement>('#op_desc')!.value = '';
        document.querySelector<HTMLInputElement>('#op_amount')!.value = '';
        document.querySelector<HTMLInputElement>('#op_date')!.value = new Date().toISOString().split('T')[0];
        document.querySelector<HTMLInputElement>('#op_date_saisie')!.value = new Date().toISOString().split('T')[0];
        document.querySelector<HTMLInputElement>('#op_recon_date')!.value = '';
        const alertEl = document.getElementById('op_recon_discrepancy_alert');
        if (alertEl) {
            alertEl.style.display = 'none';
            alertEl.innerHTML = '';
        }

        this._isSkipped = false;
        const skipBtn = document.querySelector<HTMLButtonElement>('#op_skip_btn');
        if (skipBtn) {
            skipBtn.style.display = 'none';
            this._updateSkipBtnUI();
        }
        const dupBtn = document.querySelector<HTMLButtonElement>('#op_dup_btn');
        if (dupBtn) dupBtn.style.display = 'none';


        document.querySelector<HTMLSelectElement>('#op_from_account')!.value = '';
        document.querySelector<HTMLSelectElement>('#op_to_account')!.value = '';

        document.querySelector<HTMLInputElement>('#op_check_slip')!.value = '';
        this.renderAttachmentsList('');
        const budgetSel = document.querySelector<HTMLSelectElement>('#op_budget_id');
        if (budgetSel) budgetSel.value = '';

        const cpToggle = document.querySelector<HTMLInputElement>('#op_cross_profile_toggle');
        if (cpToggle) cpToggle.checked = false;
        await this.checkCrossProfileVisibility();
        this.toggleCrossProfile();

        this.applyConfigVisibility();

        this.updateInferredType();
        this.hideNewCatInput();

        // Always reload fresh data (accounts, categories, descriptions)
        await this.init();

        this.renderAccountsDropdowns(null, null);

        this.updateInferredType();
        this.updateCurrencySymbolUI();

        this.autopilotContext = null;
        this._selectedLinkTarget = null;
        this._applyAutopilotContextUI();

        document.getElementById('operationModal')!.style.display = 'flex';

        // Mode création : cacher le bouton undo/delete
        this._deleteMode = false;
        this._pendingDelete = false;
        const undoBtn = document.querySelector<HTMLButtonElement>('#op_undo_last_btn');
        if (undoBtn) undoBtn.style.display = 'none';
    },

    updateCurrencySymbolUI() {
        let symbol = '€';
        if (window.app && window.app.profiles && window.app.activeProfileId) {
            const activeProf = window.app.profiles.find(p => p.id === window.app.activeProfileId);
            if (activeProf && activeProf.currency) {
                const curr = activeProf.currency.toUpperCase();
                if (curr === 'USD') symbol = '$';
                else if (curr === 'GBP') symbol = '£';
                else if (curr === 'JPY') symbol = '¥';
                else if (curr === 'CHF') symbol = 'CHF';
                else symbol = curr;
            }
        }
        const currSpan = document.getElementById('op_amount_curr_symbol');
        if (currSpan) currSpan.textContent = symbol;
    },

    onKeepOpenToggle() {
        this.keepOpen = document.querySelector<HTMLInputElement>('#op_keep_open')!.checked;
        ProfileStorage.set('form_keep_open', this.keepOpen ? 'true' : 'false');
        this.updateCancelButtonText();
        this._updateClearBtnVisibility();
        if (!this.keepOpen) {
            // Cacher le bouton undo (mais conserver l'état de "Vider champs")
            this.lastSavedId = null;
            const undoBtn = document.querySelector<HTMLButtonElement>('#op_undo_last_btn');
            if (undoBtn) undoBtn.style.display = 'none';
        }
    },

    onClearAfterSaveToggle() {
        this.clearAfterSave = !this.clearAfterSave;
        ProfileStorage.set('form_clear_after_save', this.clearAfterSave ? 'true' : 'false');
        this._updateClearBtnStyle();
    },

    _updateClearBtnStyle() {
        const btn = document.querySelector<HTMLButtonElement>('#op_clear_after_save_container');
        if (!btn) return;
        if (this.clearAfterSave) {
            btn.style.background = 'rgba(99,102,241,0.15)';
            btn.style.borderColor = 'var(--accent)';
            btn.style.color = 'var(--accent)';
            btn.textContent = '✓ Vider champs';
        } else {
            btn.style.background = 'transparent';
            btn.style.borderColor = 'var(--border-color)';
            btn.style.color = 'var(--text-muted)';
            btn.textContent = '✕ Vider champs';
        }
    },

    _updateClearBtnVisibility() {
        const clearBtn = document.querySelector<HTMLButtonElement>('#op_clear_after_save_container');
        if (clearBtn) {
            clearBtn.style.display = this.keepOpen ? 'inline-flex' : 'none';
            if (this.keepOpen) this._updateClearBtnStyle();
        }
    },

    async undoLastEntry() {
        if (!this.lastSavedId) return;
        try {
            await API.del(`/api/transactions/${this.lastSavedId}`);
            this.lastSavedId = null;
            const undoBtn = document.querySelector<HTMLButtonElement>('#op_undo_last_btn');
            if (undoBtn) undoBtn.style.display = 'none';
            // PERF: Refresh sidebar and reload view data in parallel
            await refreshAfterDeletion();
            showToast(window.i18n.t('form_undo_done') || 'Last entry deleted', 'success');
        } catch(e) {
            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },

    // Gestionnaire unifié du bouton undo/delete selon le mode
    handleUndoDeleteBtn() {
        if (this._deleteMode) {
            this._handleDeleteWithConfirm();
        } else {
            this.undoLastEntry();
        }
    },

    _handleDeleteWithConfirm() {
        if (!this._pendingDelete) {
            // Premier clic : passer en état de confirmation
            this._pendingDelete = true;
            const btn = document.querySelector<HTMLButtonElement>('#op_undo_last_btn');
            if (btn) {
                btn.textContent = '⚠️ Confirmer la suppression ?';
                btn.style.background = 'rgba(239,68,68,0.12)';
                btn.style.borderColor = 'rgba(239,68,68,0.5)';
                btn.style.color = '#ef4444';
            }
            // Auto-annulation après 3 secondes
            this._pendingDeleteTimer = window.setTimeout(() => {
                this._pendingDelete = false;
                this._pendingDeleteTimer = null;
                this._resetDeleteBtnStyle();
            }, 3000);
        } else {
            // Deuxième clic : suppression effective
            clearTimeout(this._pendingDeleteTimer ?? undefined);
            this._pendingDeleteTimer = null;
            this.deleteCurrentTx();
        }
    },

    _resetDeleteBtnStyle() {
        const btn = document.querySelector<HTMLButtonElement>('#op_undo_last_btn');
        if (!btn) return;
        btn.style.display = 'inline-flex';
        btn.textContent = '🗑️ Supprimer l’opération';
        btn.style.background = 'transparent';
        btn.style.borderColor = 'rgba(239,68,68,0.3)';
        btn.style.color = '#ef4444';
    },

    async deleteCurrentTx() {
        if (!this.currentTxId) return;
        const idToDelete = this.currentTxId;
        try {
            await API.del(`/api/transactions/${idToDelete}`);
            this.close();
            await refreshAfterDeletion();
            showToast(window.i18n.t('form_tx_deleted') || 'Opération supprimée', 'success');
        } catch(e) {
            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },

    // Helper: fetch the most recently created transaction id for undo support
    async _getLastCreatedId() {
        try {
            const txs = await API.get<Entry[]>('/api/transactions/?limit=1&sort=desc');
            return (txs && txs.length > 0) ? txs[0].id : null;
        } catch(e) { return null; }
    },

    async openEdit(tx:Entry, options:{autopilotContext?:Context} = {}) {
        this._prepareEditorFields(tx);
        this.currentTxId = tx.id;
        this.currentTxBase = tx;
        this.autopilotContext = options?.autopilotContext || null;
        this._selectedLinkTarget = null;

        // Auto-détection automatique si l'opération est issue ou liée à l'Auto-Pilote
        if (!this.autopilotContext && tx?.id) {
            try {
                const decInfo = await API.get<Decision>(`/api/autopilot/transaction-decision/${tx.id}`);
                if (decInfo && decInfo.has_decision) {
                    this.autopilotContext = {
                        decisionId: decInfo.decision_id,
                        batchId: decInfo.batch_id,
                        decisionType: decInfo.decision_type,
                        action: decInfo.action,
                        confidenceScore: decInfo.confidence_score,
                        inferredType: decInfo.inferred_type,
                        isReview: Boolean(decInfo.is_review)
                    };
                }
            } catch (e) {
                // Non-bloquant
            }
        }

        document.querySelector<HTMLInputElement>('#op_desc')!.value = String(tx.description ?? '');
        document.querySelector<HTMLInputElement>('#op_amount')!.value = String(tx.amount ?? '');
        this.updateCurrencySymbolUI();
        document.querySelector<HTMLInputElement>('#op_date')!.value = tx.date_operation;
        document.querySelector<HTMLInputElement>('#op_date_saisie')!.value = tx.date_saisie || new Date().toISOString().split('T')[0];
        document.querySelector<HTMLInputElement>('#op_recon_date')!.value = tx.reconciliation_date || '';

        const alertEl = document.getElementById('op_recon_discrepancy_alert');
        if (alertEl) {
            if (tx && tx.id && window.BankSyncView?.pendingDiscrepancies?.[tx.id]) {
                const infoMsg = window.i18n ? window.i18n.t('form_reconciled_pending_discrepancy_info') || 'Cette opération est rapprochée dans OmniBank, mais apparaît encore dans les opérations en attente sur votre compte bancaire en ligne.' : 'Cette opération est rapprochée dans OmniBank, mais apparaît encore dans les opérations en attente sur votre compte bancaire en ligne.';
                const badgeLbl = window.i18n ? window.i18n.t('bank_badge_discrepancy') || 'En attente en ligne' : 'En attente en ligne';
                alertEl.innerHTML = `⚠️ <strong>${badgeLbl} :</strong> ${infoMsg}`;
                alertEl.style.display = 'block';
            } else {
                alertEl.style.display = 'none';
                alertEl.innerHTML = '';
            }
        }

        // is_salary flag (checkbox)
        const isSalaryCheckbox = document.querySelector<HTMLInputElement>('#op_is_salary');
        if (isSalaryCheckbox) {
            isSalaryCheckbox.checked = tx.is_salary === true;
        }


        await this.init();

        this.renderAccountsDropdowns(tx.from_account_id, tx.to_account_id);

        document.querySelector<HTMLSelectElement>('#op_from_account')!.value = String(tx.from_account_id ?? '');
        document.querySelector<HTMLSelectElement>('#op_to_account')!.value = String(tx.to_account_id ?? '');

        document.querySelector<HTMLInputElement>('#op_check_slip')!.value = tx.check_slip_number || '';
        this.renderAttachmentsList(tx.attachments);

        if (tx.recurrence_id) {
            try {
                const templates = await API.get<{id:number;max_occurrences?:number|null}[]>('/api/recurrences/');
                const tpl = templates.find(t => t.id === tx.recurrence_id);
                if (tpl?.max_occurrences && this.currentTxBase === tx) {
                    this._schedule.change({ limit: String(tpl.max_occurrences) });
                }
            } catch(e) { /* non-critical */ }
        }

        this._isSkipped = tx.is_skipped === true;
        const skipBtn = document.querySelector<HTMLButtonElement>('#op_skip_btn');
        if (skipBtn) {
            skipBtn.style.display = tx.recurrence_id ? 'inline-flex' : 'none';
        }
        const dupBtn = document.querySelector<HTMLButtonElement>('#op_dup_btn');
        if (dupBtn) dupBtn.style.display = 'inline-flex';

        const foreignBox = document.getElementById('op_foreign_currency_box');
        if (foreignBox) {
            if (tx.original_amount) {
                foreignBox.style.display = 'block';
                document.querySelector<HTMLInputElement>('#op_original_amount')!.value = String(tx.original_amount ?? '');
                document.querySelector<HTMLSelectElement>('#op_original_currency')!.value = tx.original_currency || 'USD';
            } else {
                foreignBox.style.display = 'none';
                document.querySelector<HTMLInputElement>('#op_original_amount')!.value = '';
            }
        }
        this._updateSkipBtnUI();

        this.applyConfigVisibility();
        this.updateInferredType();
        const reviewItem = window.AutopilotView?._reviewQueue?.find(item => item.id === tx.id);
        this._showBankDescription(tx, reviewItem?.bank_amount);
        this.hideNewCatInput();

        // This will update the type listbox and filter categories
        this.updateInferredType();

        if (tx.category) {
            document.querySelector<HTMLSelectElement>('#op_category')!.value = tx.category;
        }

        // Pre-fill project budget if assigned
        const budgetSel = document.querySelector<HTMLSelectElement>('#op_budget_id');
        if (budgetSel) budgetSel.value = String(tx.budget_id ?? '');

        this._applyAutopilotContextUI();

        document.getElementById('operationModal')!.style.display = 'flex';
        // Mode édition : afficher le bouton "Supprimer l'opération"
        this._deleteMode = true;
        this._pendingDelete = false;
        this._resetDeleteBtnStyle();
    },

    // Edit modal "Dupliquer": reopen the form as a copy of the operation being edited
    duplicateCurrent() {
        const tx = this.currentTxBase;
        if (!tx) return;
        this.close();
        this.openDuplicate(tx);
    },

    async openDuplicate(tx:Entry) {
        this._prepareEditorFields();
        const dupBtn = document.querySelector<HTMLButtonElement>('#op_dup_btn');
        if (dupBtn) dupBtn.style.display = 'none';
        // Similar to openEdit but resets transaction ID and overrides operation dates to today
        this.currentTxId = null;
        this.currentTxBase = null;

        document.querySelector<HTMLInputElement>('#op_desc')!.value = String(tx.description ?? '');
        document.querySelector<HTMLInputElement>('#op_amount')!.value = String(tx.amount ?? '');

        const todayStr = new Date().toISOString().split('T')[0];
        document.querySelector<HTMLInputElement>('#op_date')!.value = todayStr;
        document.querySelector<HTMLInputElement>('#op_date_saisie')!.value = todayStr;
        document.querySelector<HTMLInputElement>('#op_recon_date')!.value = '';

        // is_salary flag
        const isSalaryCheckbox = document.querySelector<HTMLInputElement>('#op_is_salary');
        if (isSalaryCheckbox) {
            isSalaryCheckbox.checked = tx.is_salary === true;
        }

        // Duplicating disables recurrence copy to prevent duplicate schedules by accident

        await this.init();

        this.renderAccountsDropdowns(tx.from_account_id, tx.to_account_id);

        document.querySelector<HTMLSelectElement>('#op_from_account')!.value = String(tx.from_account_id ?? '');
        document.querySelector<HTMLSelectElement>('#op_to_account')!.value = String(tx.to_account_id ?? '');

        document.querySelector<HTMLInputElement>('#op_check_slip')!.value = '';
        this.renderAttachmentsList('');

        this.applyConfigVisibility();
        this.updateInferredType();
        this.hideNewCatInput();

        this.updateInferredType();

        if (tx.category) {
            document.querySelector<HTMLSelectElement>('#op_category')!.value = tx.category;
        }

        const budgetSel = document.querySelector<HTMLSelectElement>('#op_budget_id');
        if (budgetSel) budgetSel.value = String(tx.budget_id ?? '');

        document.getElementById('operationModal')!.style.display = 'flex';
    },

    async openGhost(ghostTx:PendingOperation) {
        await this.open();
        this._ghostMode = true;
        this._ghostCsvId = ghostTx.csv_id || null;
        this._ghostConnId = ghostTx.connection_id || null;
        this._ghostRawDesc = ghostTx.raw_description || ghostTx.description || null;

        document.querySelector<HTMLInputElement>('#op_desc')!.value = ghostTx.description || '';
        const rawAmt = typeof ghostTx.raw_amount !== 'undefined' ? parseFloat(String(ghostTx.raw_amount)) : (parseFloat(String(ghostTx.amount)) || 0);
        const absAmt = Math.abs(parseFloat(String(ghostTx.amount)) || rawAmt || 0);
        document.querySelector<HTMLInputElement>('#op_amount')!.value = absAmt ? absAmt.toFixed(2) : '';

        const opDate = ghostTx.date_operation ? String(ghostTx.date_operation).substring(0, 10) : new Date().toISOString().split('T')[0];
        document.querySelector<HTMLInputElement>('#op_date')!.value = opDate;
        this._ghostIsComing = ghostTx.is_coming === true;
        document.querySelector<HTMLInputElement>('#op_recon_date')!.value = this._ghostIsComing ? '' : new Date().toISOString().split('T')[0];
        const alertEl = document.getElementById('op_recon_discrepancy_alert');
        if (alertEl) {
            alertEl.style.display = 'none';
            alertEl.innerHTML = '';
        }

        const accId = ghostTx.account_id ? String(ghostTx.account_id) : '';
        if (rawAmt < 0) {
            document.querySelector<HTMLSelectElement>('#op_from_account')!.value = accId;
            document.querySelector<HTMLSelectElement>('#op_to_account')!.value = '';
        } else {
            document.querySelector<HTMLSelectElement>('#op_from_account')!.value = '';
            document.querySelector<HTMLSelectElement>('#op_to_account')!.value = accId;
        }

        this.updateInferredType();
        this.renderCategories(ghostTx.category || null);

        if (ghostTx.category) {
            document.querySelector<HTMLSelectElement>('#op_category')!.value = ghostTx.category;
        }

        this._showBankDescription(ghostTx);

        const modalTitle = document.getElementById('operationModalTitle') || document.querySelector('#operationModal h3');
        if (modalTitle) {
            if (!modalTitle.dataset.origText) {
                modalTitle.dataset.origText = modalTitle.innerHTML;
            }
            modalTitle.innerHTML = `👻 ${window.i18n ? window.i18n.t('ghost_validation_header') || 'Validation d\'une opération en ligne' : 'Validation d\'une opération en ligne'}`;
        }
    },

    close() {
        this._dismissPropagation();
        this._attachments?.unmount();
        this._attachments = null;
        const crossProfile = document.querySelector<HTMLInputElement>('#op_cross_profile_toggle');
        if (crossProfile?.checked) {
            crossProfile.checked = false;
            this.toggleCrossProfile();
        }
        document.getElementById('operationModal')!.style.display = 'none';
        this.currentTxId = null;
        this.currentTxBase = null;
        this._ghostMode = false;
        this._ghostCsvId = null;
        this._ghostConnId = null;
        this._ghostRawDesc = null;
        this._ghostIsComing = false;
        this.autopilotContext = null;
        this._selectedLinkTarget = null;
        this._applyAutopilotContextUI();


        const modalTitle = document.getElementById('operationModalTitle') || document.querySelector('#operationModal h3');
        if (modalTitle && modalTitle.dataset.origText) {
            modalTitle.innerHTML = modalTitle.dataset.origText;
            delete modalTitle.dataset.origText;
        }

        // Reset delete pending state
        this._pendingDelete = false;
        if (this._pendingDeleteTimer) { clearTimeout(this._pendingDeleteTimer ?? undefined); this._pendingDeleteTimer = null; }
    },


    applyConfigVisibility() {
        const cfg = window.app.config || {};

        if (cfg.enable_check_slips === 'true' || cfg.enable_check_slips === true) {
            document.getElementById('op_check_slip_container')!.style.display = 'block';
        } else {
            document.getElementById('op_check_slip_container')!.style.display = 'none';
        }

        // Des fichiers déjà joints restent accessibles même si l'option a été désactivée depuis
        if (cfg.enable_attachments === 'true' || cfg.enable_attachments === true || document.querySelector<HTMLInputElement>('#op_attachments')!.value) {
            document.getElementById('op_attachments_container')!.style.display = 'block';
        } else {
            document.getElementById('op_attachments_container')!.style.display = 'none';
        }

        const aiBtn = document.querySelector<HTMLButtonElement>('#op_autocat_btn');
        if (aiBtn) {
            aiBtn.style.display = (cfg.enable_ai === 'true' || cfg.enable_ai === true) ? 'inline-block' : 'none';
        }
    },

    renderAttachmentsList(value?:string | null) {
        const field = document.querySelector<HTMLInputElement>('#op_attachments');
        if (!field) return;
        field.value = value || '';
        this._attachments?.unmount();
        this._attachments = mountOperationAttachments(document.getElementById('opAttachmentsMount')!, {
            initial: field.value, t: key => window.i18n.t(key),
            change: next => { field.value = next; },
            url: path => API.fileUrl(path), open: path => API.openFile(path),
            upload: async (file, signal) => {
                const data = new FormData();
                data.append('file', file);
                const response = await fetch('/api/upload', { method: 'POST', body: data, signal });
                return response.ok ? (await response.json()).path || null : null;
            },
            report: key => showInlineMessage(window.i18n.t('title_error'), window.i18n.t(key)),
        });
    },

    async loadAccounts() {
        try {
            this.accounts = await API.get('/api/accounts/');
            this.renderAccountsDropdowns(null, null);
        } catch (e) {
            console.error('Failed to load accounts', e);
        }
    },

    renderAccountsDropdowns(currentFrom?:number | string | null, currentTo?:number | string | null) {
        const mobile = !!window.MobileOpForm?.isMobile();
        const suffix = window.i18n.t('acc_closed_suffix') || ' (Fermé)';
        for (const [id, value] of [['op_from_account', currentFrom], ['op_to_account', currentTo]] as const) {
            renderOperationAccounts(document.getElementById(id) as HTMLSelectElement, this.accounts, String(value ?? ''), mobile, suffix);
        }
    },

    _showBankDescription(tx:Pick<Entry,"description"|"raw_description">, bankAmount?:number | null) {
        if (tx.raw_description && tx.raw_description !== tx.description) {
            this._originalDescription = {
                description: tx.raw_description,
                bankAmount: bankAmount != null ? formatCurrency(bankAmount) : undefined,
                label: window.i18n.t('smart_label_orig_bank'),
                restore: window.i18n.t('smart_label_restore'),
            };
            this._renderDescription();
        }
    },

    _renderDescription() {
        const props:DescriptionProps = {
            history: this.descriptions,
            original: this._originalDescription,
            placeholder: window.i18n.t('ph_description'),
            customSuggestions: /Android/i.test(navigator.userAgent) && /Firefox/i.test(navigator.userAgent),
            onMatch: data => {
                document.querySelector<HTMLSelectElement>('#op_from_account')!.value = String(data.from_account_id ?? '');
                document.querySelector<HTMLSelectElement>('#op_to_account')!.value = String(data.to_account_id ?? '');
                this.updateInferredType();
                if (data.category) document.querySelector<HTMLSelectElement>('#op_category')!.value = data.category;
            },
        };
        if (this._description) this._description.update(props);
        else this._description = mountOperationDescription(document.getElementById('operationDescriptionMount')!, props);
    },

    async loadDescriptions() {
        try {
            this.descriptions = await API.get('/api/transactions/descriptions');
            this._renderDescription();
        } catch (e) {
            console.error('Échec du chargement des descriptions', e);
        }
    },

    async loadCategories() {
        try {
            this.categories = await API.get('/api/categories/');
            this.renderCategories();
        } catch (e) {
            console.error(e);
        }
    },

    updateInferredType() {
        const fromAcc = document.querySelector<HTMLSelectElement>('#op_from_account')!.value;
        const toAcc = document.querySelector<HTMLSelectElement>('#op_to_account')!.value;
        const isRecurrent = this._schedule.value.enabled;
        const isLimited = occurrenceLimit(this._schedule.value.limit) !== null;
        const isCrossProfile = document.querySelector<HTMLInputElement>('#op_cross_profile_toggle')?.checked;
        const targetAcc = document.querySelector<HTMLSelectElement>('#op_target_account')?.value;

        const type = inferOperationType(fromAcc, toAcc, isCrossProfile ? targetAcc ?? '' : '', isRecurrent, isLimited);

        // Update hidden input and display badge
        document.querySelector<HTMLInputElement>('#op_tx_type')!.value = type;
        document.getElementById('op_inferred_type_display')!.textContent = window.app.getTypeLabel(type);

        // Change badge color based on type
        const badge = document.getElementById('op_inferred_type_display')!;
        if (type === 'income') {
            badge.style.backgroundColor = '#10b981'; // Green
        } else if (type === 'transfer') {
            badge.style.backgroundColor = '#3b82f6'; // Blue
        } else if (type === 'expense_var') {
            badge.style.backgroundColor = '#f59e0b'; // Orange
        } else if (type === 'expense_fixed') {
            badge.style.backgroundColor = '#ef4444'; // Red
        } else {
            badge.style.backgroundColor = 'var(--text-muted)';
        }

        // Show/hide is_salary checkbox container for income types in edit mode (we have an ID/currentTxId)
        const isSalaryContainer = document.getElementById('op_is_salary_container');
        if (isSalaryContainer) {
            if (type === 'income' && this.currentTxId) {
                isSalaryContainer.style.display = 'flex';
            } else {
                isSalaryContainer.style.display = 'none';
            }
        }

        this.renderCategories();
    },

    // ── Cross-profile transfer helpers ──────────────────────────────

    async checkCrossProfileVisibility() {
        try {
            const res = await API.get<{active_profile_id:string;profiles:Profile[]}>('/api/profiles/');
            const wrapper = document.getElementById('op_cross_profile_toggle_wrapper');
            if (res && res.profiles && res.profiles.length > 1) {
                if (wrapper) wrapper.style.display = 'inline-flex';
                this.profilesList = res.profiles.filter(p => p.id !== res.active_profile_id);
            } else {
                if (wrapper) wrapper.style.display = 'none';
                this.profilesList = [];
            }
        } catch(e) {
            console.error('Échec chargement profils pour cross-profile', e);
        }
    },

    toggleCrossProfile() {
        const toggle = document.querySelector<HTMLInputElement>('#op_cross_profile_toggle');
        const wrapper = document.getElementById('op_cross_profile_toggle_wrapper');
        const stdTo = document.getElementById('op_standard_to_container');
        const crossBox = document.getElementById('op_cross_profile_container');
        const warning = document.getElementById('op_cross_profile_warning');
        if (!stdTo || !crossBox) return;

        if (toggle && toggle.checked) {
            stdTo.style.display = 'none';
            crossBox.style.display = 'flex';
            if (warning) warning.style.display = 'block';

            if (wrapper) {
                wrapper.style.background = 'rgba(99, 102, 241, 0.2)';
                wrapper.style.color = '#818cf8';
                wrapper.style.borderColor = 'rgba(99, 102, 241, 0.4)';
            }

            this._destination?.unmount();
            this._destination = mountTransferDestination(crossBox, {
                profiles: this.profilesList || [],
                t: key => window.i18n.t(key),
                accounts: id => API.get('/api/cross-profile/' + encodeURIComponent(id) + '/accounts'),
                changed: name => {
                    if (warning) warning.textContent = name ? window.i18n.tp('cross_profile_pending_warning', { name })
                        : window.i18n.t('cross_profile_pending_warning_generic');
                    this.updateInferredType();
                },
            });
        } else {
            this._destination?.unmount();
            this._destination = null;
            stdTo.style.display = '';
            crossBox.style.display = 'none';
            if (warning) warning.style.display = 'none';

            if (wrapper) {
                wrapper.style.background = 'var(--bg-surface)';
                wrapper.style.color = 'var(--text-muted)';
                wrapper.style.borderColor = 'var(--border-color)';
            }
        }
        this.updateInferredType();
    },

    async checkPendingCrossTransfers() {
        if (window.app && window.app.loadNotifications) {
            await window.app.loadNotifications?.();
        }
    },

    async openPendingModal() {
        try {
            const request = Symbol();
            this._pendingTransferRequest = request;
            const items = await API.get<Parameters<typeof mountPendingTransfers>[1]['items']>('/api/cross-profile/pending');
            if (this._pendingTransferRequest !== request) return;
            const props:Parameters<typeof mountPendingTransfers>[1] = {
                items: items || [],
                money: formatCurrency,
                t: key => window.i18n.t(key),
                validate: (link, action) => this.validatePendingTransfer(link, action),
                close: () => {
                    this._pendingTransferRequest = null;
                    this._pendingTransfers?.unmount();
                    this._pendingTransfers = null;
                },
            };
            if (this._pendingTransfers) this._pendingTransfers.update(props);
            else this._pendingTransfers = mountPendingTransfers(document.getElementById('pendingCrossMount')!, props);
        } catch(e) {
            console.error('Échec ouverture modale virements en attente', e);
        }
    },

    async validatePendingTransfer(linkId:string, action:string) {
        try {
            const res = await API.post<Saved>(`/api/cross-profile/validate/${linkId}`, { action });

            if (res && (res.status === 'accepted' || res.action === 'accept') && res.transaction_id) {
                const targetId = res.transaction_id;
                if (window.TimelineView) window.TimelineView._pendingHighlightTxId = targetId;
                if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = targetId;
                if (window.OverviewView) window.OverviewView._pendingHighlightTxId = targetId;
            }

            if (this._pendingTransfers) {
                await this.openPendingModal();
            }
            if (window.app) {
                if (window.app.loadNotifications) {
                    await window.app.loadNotifications?.();
                }
                if (window.BankSyncView && typeof window.BankSyncView.refreshActiveViews === 'function') {
                    await window.BankSyncView.refreshActiveViews();
                } else if (window.app.refreshSidebar) {
                    window.app.refreshSidebar();
                }
            }
            if (typeof showToast === 'function') {
                const toastMsg = action === 'accept'
                    ? (window.i18n.t('cross_profile_accepted_toast') || 'Virement accepté et ajouté')
                    : (window.i18n.t('cross_profile_rejected_toast') || 'Virement refusé');
                showToast(toastMsg, action === 'accept' ? 'success' : 'info');
            }
        } catch(e) {
            if (typeof showInlineMessage === 'function') {
                showInlineMessage('Erreur', errorMessage(e) || 'Impossible de valider le virement');
            }
        }
    },

    // La recherche de catégorie d'une opération précédente ne doit pas filtrer la suivante
    _prepareEditorFields(tx?:Entry) {
        this._dismissPropagation();
        this._seriesActions?.unmount();
        this._seriesActions = null;
        if (tx?.recurrence_id) {
            const id = tx.recurrence_id;
            this._seriesActions = mountSeriesActions(document.getElementById('op_rec_edit_hint')!, {
                reconciled: !!tx.reconciliation_date, t: key => window.i18n.t(key),
                edit: () => { this.close(); window.RecurrenceView?.openEditModal?.(id); },
                locate: () => {
                    this.close();
                    window.app.loadView('recurrences');
                    setTimeout(() => window.RecurrenceView?.scrollToAndHighlightTemplate?.(id), 350);
                },
                detach: () => this.detachFromRecurrence(),
            });
        }
        const previous = this._schedule?.value.frequency;
        this._schedule?.unmount();
        const enabled = window.app.config?.enable_bimonthly;
        this._schedule = mountOperationSchedule(document.getElementById('opScheduleMount')!,
            document.getElementById('op_bimonthly_days_container')!, key => window.i18n.t(key),
            () => this.updateInferredType(), tx, previous, enabled === true || enabled === 'true');
        this._originalDescription = undefined;
        this._renderDescription();
        const searchInput = document.querySelector<HTMLInputElement>('#op_category_search');
        if (searchInput) searchInput.value = '';
    },

    renderCategories(forceCategoryName:string | null = null) {
        const currentType = document.querySelector<HTMLInputElement>('#op_tx_type')!.value;
        const select = document.querySelector<HTMLSelectElement>('#op_category');
        if (!select) return;

        // Check for search input
        const searchInput = document.querySelector<HTMLInputElement>('#op_category_search');
        const search = searchInput ? window.cleanStringForSearch(searchInput.value) : '';

        const currentVal = forceCategoryName || select.value;

        renderOperationCategories(select, this.categories, currentType, currentVal,
            window.i18n.t('opt_no_category'), name => !search || window.permissiveMatch(name, search));
    },

    showNewCatInput() {
        document.getElementById('newCatForm')!.style.display = 'flex';
        document.querySelector<HTMLInputElement>('#new_cat_name')!.focus();
    },

    hideNewCatInput() {
        document.getElementById('newCatForm')!.style.display = 'none';
        document.querySelector<HTMLInputElement>('#new_cat_name')!.value = '';
    },

    async createNewCategory() {
        const name = document.querySelector<HTMLInputElement>('#new_cat_name')!.value;
        const type = document.querySelector<HTMLInputElement>('#op_tx_type')!.value;

        if (!name) return;
        if (!type || type === 'neutral') {
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_select_accounts_first'));
            return;
        }

        try {
            const newCat = await API.post<Category>('/api/categories/', { name, type });
            await this.loadCategories();
            this.updateInferredType();
            document.querySelector<HTMLSelectElement>('#op_category')!.value = newCat.name;
            this.hideNewCatInput();
        } catch (e) {
            let isConflict = false;
            let msg = errorMessage(e) || '';
            try {
                const parsed = JSON.parse(errorMessage(e));
                msg = parsed.detail || errorMessage(e);
            } catch(err) {}

            if (msg.includes("already exists") || msg.includes("déjà")) {
                isConflict = true;
            }

            if (isConflict) {
                let suffix = ' (Variables)';
                if (type === 'expense_fixed') {
                    suffix = window.i18n.t('cat_suffix_fixed') || ' (Fixes)';
                } else if (type === 'income') {
                    suffix = window.i18n.t('cat_suffix_income') || ' (Recettes)';
                } else if (type === 'expense_variable') {
                    suffix = window.i18n.t('cat_suffix_variable') || ' (Variables)';
                }
                const suggestedName = `${name}${suffix}`;
                const suffixPromptMsg = window.i18n.tp('cat_conflict_suffix_prompt', { name: name, suggestedName: suggestedName });

                if (await showInlineConfirm(window.i18n.t('cat_conflict_title') || "Conflit de catégorie", suffixPromptMsg)) {
                    try {
                        const newCat = await API.post<Category>('/api/categories/', { name: suggestedName, type });
                        await this.loadCategories();
                        this.updateInferredType();
                        document.querySelector<HTMLSelectElement>('#op_category')!.value = newCat.name;
                        this.hideNewCatInput();
                        return;
                    } catch(errSuffix) {
                        showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_category_create_error') || "Erreur lors de la création de la catégorie.");
                        return;
                    }
                }

                // High priority: Option to convert/move existing category if user declined suffix
                const confirmMsg = window.i18n.tp('cat_conflict_confirm', { name: name });
                if (await showInlineConfirm(window.i18n.t('cat_conflict_title') || "Conflit de catégorie", confirmMsg)) {
                    try {
                        const newCat = await API.post<Category>('/api/categories/?force_move=true', { name, type });
                        await this.loadCategories();
                        this.updateInferredType();
                        document.querySelector<HTMLSelectElement>('#op_category')!.value = newCat.name;
                        this.hideNewCatInput();
                        return;
                    } catch(err2) {
                        showInlineMessage(window.i18n.t('title_info'), window.i18n.t('cat_move_error') || "Erreur lors du déplacement de la catégorie.");
                        return;
                    }
                }
            } else {
                showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_category_create_error'));
            }
        }
    },

    async autoCategorizeCurrent() {
        const desc = document.querySelector<HTMLInputElement>('#op_desc')!.value;
        const amount = document.querySelector<HTMLInputElement>('#op_amount')!.value;
        const txType = document.querySelector<HTMLInputElement>('#op_tx_type')!.value;
        if (!desc) {
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_enter_desc_first'));
            return;
        }
        const btn = document.querySelector<HTMLButtonElement>('#op_autocat_btn');
        if (!btn) return;
        btn.disabled = true;
        btn.textContent = '⏳';
        try {
            const data = await API.post<{category?:string}>('/api/chat/autocategorize', {
                description: desc,
                amount: parseFloat(amount) || null,
                tx_type: txType
            });
            const cat = data.category;
            if (cat) {
                // Try to select existing
                const select = document.querySelector<HTMLSelectElement>('#op_category');
                if (!select) return;
                const match = Array.from(select.options).find(o => o.value.toLowerCase() === cat.toLowerCase());
                if (match) {
                    select.value = match.value;
                } else {
                    const existingCrossCat = (this.categories || []).find(c => c.name.toLowerCase() === cat.toLowerCase());
                    if (existingCrossCat && existingCrossCat.type !== txType) {
                        showInlineMessage(
                            window.i18n.t('title_info') || 'Information',
                            `La catégorie « ${cat} » existe mais est de type « ${existingCrossCat.type} », incompatible avec une ${txType === 'income' ? 'recette' : 'dépense'}.`
                        );
                    } else {
                        // Not in list — prefill new category name
                        document.querySelector<HTMLInputElement>('#op_category_search')!.value = cat;
                        this.renderCategories();
                        document.querySelector<HTMLInputElement>('#new_cat_name')!.value = cat;
                        this.showNewCatInput();
                    }
                }
            } else {
                showInlineMessage(window.i18n.t('title_info') || 'Information', 'Aucune catégorie compatible suggérée par l\'IA pour cette opération.');
            }
        } catch(e) {
            let errorMsg = errorMessage(e);
            try {
                const parsed = JSON.parse(errorMessage(e));
                errorMsg = parsed.detail || errorMessage(e);
            } catch(err) {}
            showInlineMessage(window.i18n.t('title_info'), window.i18n.tp('msg_autocategorize_error', {error: errorMsg}));
        } finally {
            btn.disabled = false;
            btn.textContent = '✨ IA';
        }
    },

    async save() {
        const desc = document.querySelector<HTMLInputElement>('#op_desc')!.value;
        const amount = parseFloat(document.querySelector<HTMLInputElement>('#op_amount')!.value) || 0;
        const dateOp = document.querySelector<HTMLInputElement>('#op_date')!.value;
        const reconDate = document.querySelector<HTMLInputElement>('#op_recon_date')!.value;

        const type = document.querySelector<HTMLInputElement>('#op_tx_type')!.value;
        const category = document.querySelector<HTMLSelectElement>('#op_category')!.value;

        const fromAcc = document.querySelector<HTMLSelectElement>('#op_from_account')!.value;
        const toAcc = document.querySelector<HTMLSelectElement>('#op_to_account')!.value;

        const isRecurrent = this._schedule.value.enabled;

        if (!desc || !dateOp) return await showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_desc_date_required'));

        this.pendingSaveData = {
            date_operation: dateOp,
            description: desc,
            amount: amount,
            type: type,
            category: category || null,
            reconciliation_date: reconDate || null,
            from_account_id: fromAcc ? parseInt(fromAcc) : null,
            to_account_id: toAcc ? parseInt(toAcc) : null,
            check_slip_number: document.querySelector<HTMLInputElement>('#op_check_slip')!.value || null,
            attachments: document.querySelector<HTMLInputElement>('#op_attachments')!.value || null,
            budget_id: (() => { const v = document.querySelector<HTMLSelectElement>('#op_budget_id')?.value; return v ? parseInt(v) : null; })(),
            is_salary: (() => {
                const cb = document.querySelector<HTMLInputElement>('#op_is_salary');
                if (cb && document.getElementById('op_is_salary_container')!.style.display !== 'none') {
                    return cb.checked;
                }
                return null;
            })(),
            is_skipped: this._isSkipped === true,
            original_amount: (() => {
                const box = document.getElementById('op_foreign_currency_box');
                if (box && box.style.display !== 'none') {
                    const v = parseFloat(document.querySelector<HTMLInputElement>('#op_original_amount')?.value ?? '');
                    return isNaN(v) ? null : v;
                }
                return null;
            })(),
            original_currency: (() => {
                const box = document.getElementById('op_foreign_currency_box');
                if (box && box.style.display !== 'none') {
                    return document.querySelector<HTMLSelectElement>('#op_original_currency')?.value || null;
                }
                return null;
            })()
        };

        // Phase 9: Inject org user audit fields
        if (window.app && window.app.currentUser) {
            if (this.currentTxId) {
                this.pendingSaveData.modified_by = window.app.currentUser;
            } else {
                this.pendingSaveData.created_by = window.app.currentUser;
            }
        }

        this._newRecurrence = null;
        if (this.currentTxId) {
            // Edit Mode
            if (isRecurrent && !this._schedule.value.locked) {
                // Opération existante rendue récurrente : la série est créée après l'enregistrement
                this._newRecurrence = {
                    frequency: this._schedule.value.frequency,
                    max_occurrences: occurrenceLimit(this._schedule.value.limit),
                    type: type
                };
                this.executeSave(false);
            } else if (isRecurrent || (this.currentTxBase && this.currentTxBase.recurrence_id)) {
                if (this._propagation) return;
                this._propagation = mountPropagationDialog(document.getElementById('opPropagationMount')!, {
                    t: key => window.i18n.t(key),
                    canStartSeries: !!this.currentTxBase?.recurrence_id,
                    choose: choice => {
                        this._dismissPropagation();
                        if (choice !== 'cancel') this.executeSave(choice === 'future', { newSeries: choice === 'new-series' });
                    },
                });
            } else {
                this.executeSave(false);
            }
        } else {
            // Create Mode
            Object.assign(this.pendingSaveData, recurrenceFields(this._schedule.value, dateOp));
            this.executeSave(false);
        }
    },

    /** Crée la série à partir de l'opération modifiée, quand l'utilisateur vient d'activer « Opération récurrente ». */
    async _createRecurrenceFromEdit() {
        const req = this._newRecurrence;
        this._newRecurrence = null;
        if (!req || !this.currentTxId) return;
        await API.post(`/api/recurrences/from-transaction/${this.currentTxId}`, req);
    },

    _dismissPropagation() {
        this._propagation?.unmount();
        this._propagation = null;
    },

    async executeSave(propagate:boolean, { newSeries = false } = {}) {
        const saveBtn = document.querySelector<HTMLButtonElement>('#op_save_btn');
        return withButtonLoading(saveBtn, async () => {
            try {
                let actionId = null;

                if (this.autopilotContext) {
                    const apCtx = this.autopilotContext;
                    const learnRule = document.querySelector<HTMLInputElement>('#op_autopilot_learn_rule')?.checked ?? true;

                    if (apCtx.isReview && apCtx.txId) {
                        const targetForecastId = apCtx.targetForecastId || null;
                        await API.post(`/api/autopilot/review/${apCtx.txId}/update`, {
                            description: this.pendingSaveData.description,
                            category: this.pendingSaveData.category,
                            amount: this.pendingSaveData.amount,
                            target_forecast_id: targetForecastId,
                            learn_rule: learnRule
                        });
                        showToast(window.i18n ? (window.i18n.t('autopilot_review_updated') || 'Opération corrigée avec succès') : 'Opération corrigée avec succès', 'success');
                    } else if (apCtx.decisionId) {
                        await API.post(`/api/autopilot/decisions/${apCtx.decisionId}/override`, {
                            new_description: this.pendingSaveData.description,
                            new_category: this.pendingSaveData.category,
                            new_amount: this.pendingSaveData.amount,
                            new_from_account_id: this.pendingSaveData.from_account_id,
                            new_to_account_id: this.pendingSaveData.to_account_id,
                            new_date_operation: this.pendingSaveData.date_operation,
                            new_reconciliation_date: this.pendingSaveData.reconciliation_date,
                            learn_rule: learnRule
                        });
                        showToast(window.i18n ? (window.i18n.t('autopilot_override_success') || 'Opération mise à jour et règle apprise') : 'Opération mise à jour et règle apprise', 'success');
                    } else if (this.currentTxId) {
                        await API.put(`/api/transactions/${this.currentTxId}`, this.pendingSaveData);
                        if (learnRule && this.pendingSaveData.description && this.pendingSaveData.category) {
                            try {
                                const rawDesc = this.currentTxBase?.raw_description || this.pendingSaveData.description;
                                await API.post('/api/config/smart-labels', {
                                    raw_pattern: rawDesc,
                                    clean_description: this.pendingSaveData.description,
                                    category: this.pendingSaveData.category,
                                    is_manual: true
                                });
                            } catch(e) {}
                        }
                        showToast(window.i18n ? (window.i18n.t('autopilot_override_success') || 'Opération mise à jour et règle apprise') : 'Opération mise à jour et règle apprise', 'success');
                    }
                    if (newSeries && this.currentTxId) {
                        await API.post(`/api/transactions/${this.currentTxId}/new-series`, {});
                    }
                    await this._createRecurrenceFromEdit();

                    this.close();
                    window.dispatchEvent(new CustomEvent('autopilot_updated'));
                    window.dispatchEvent(new CustomEvent('transactions_updated'));
                    if (window.AutopilotView && typeof window.AutopilotView.refresh === 'function') {
                        await window.AutopilotView.refresh();
                    }
                    if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                        window.app.updateAutopilotBadge();
                    }
                    if (window.app && window.app.currentView === 'dashboard' && window.TimelineView?.loadData) {
                        window.TimelineView.loadData();
                    }
                    if (window.app && window.app.currentView === 'all_operations' && window.AllOperationsView?.loadData) {
                        window.AllOperationsView.loadData();
                    }
                    if (window.app && window.app.currentView === 'overview' && window.OverviewView?.loadData) {
                        window.OverviewView.loadData();
                    }
                    return;
                }

                if (this._ghostMode === true) {
                // GHOST TRANSACTION COMMIT
                const ghostAccId = this.pendingSaveData.from_account_id || this.pendingSaveData.to_account_id;
                const isIncome = this.pendingSaveData.type === 'income';
                const ghostPayload = {
                    connection_id: this._ghostConnId || 0,
                    user_name: window.app?.currentUser || null,
                    lang: window.i18n?.currentLang || 'fr',
                    transaction: {
                        csv_id: this._ghostCsvId,
                        description: this.pendingSaveData.description,
                        raw_description: this._ghostRawDesc || this.pendingSaveData.description,
                        amount: this.pendingSaveData.amount,
                        raw_amount: isIncome ? this.pendingSaveData.amount : -this.pendingSaveData.amount,
                        date_operation: this.pendingSaveData.date_operation,
                        category: this.pendingSaveData.category || null,
                        account_id: ghostAccId,
                        is_reconciled: false,
                        is_coming: this._ghostIsComing || false,
                        reconciliation_date: this.pendingSaveData.reconciliation_date || null
                    }
                };
                const res = await API.post<{result?:{created_ids?:number[];transactions?:{id:number}[]}}>('/api/bank-sync/commit-ghost', ghostPayload);
                const createdTxId = res?.result?.created_ids?.[0] || res?.result?.transactions?.[0]?.id;
                if (createdTxId) {
                    if (window.TimelineView) window.TimelineView._pendingHighlightTxId = createdTxId;
                    if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = createdTxId;
                    if (window.OverviewView) window.OverviewView._pendingHighlightTxId = createdTxId;
                }
                if (window.BankSyncView && window.BankSyncView.ghostTransactions) {
                    window.BankSyncView.ghostTransactions = window.BankSyncView.ghostTransactions.filter(g => g.csv_id !== this._ghostCsvId);
                }
                this._ghostMode = false;
                this._ghostCsvId = null;
                this._ghostConnId = null;
                this.close();
                if (window.BankSyncView && typeof window.BankSyncView.refreshActiveViews === 'function') {
                    await window.BankSyncView.refreshActiveViews();
                }
                if (typeof showToast === 'function') {
                    showToast(window.i18n ? window.i18n.t('ghost_validated') || 'Opération validée' : 'Opération validée', 'success');
                }
                return;
            }

            if (this.currentTxId) {
                // UPDATE
                const res = await API.put<Saved>(`/api/transactions/${this.currentTxId}?propagate=${propagate}${newSeries ? '&new_series=true' : ''}`, this.pendingSaveData);
                actionId = res.action_id;
                await this._createRecurrenceFromEdit();


                // If propagating and recurrence limit changed, update template and regenerate
                if (propagate && this.currentTxBase && this.currentTxBase.recurrence_id) {
                    const newLimit = occurrenceLimit(this._schedule.value.limit);
                    if (newLimit !== null) {
                        // Update template max_occurrences via PATCH-like PUT
                        const templates = await API.get<{id:number;max_occurrences?:number|null}[]>('/api/recurrences/');
                        const tpl = templates.find(t => t.id === this.currentTxBase?.recurrence_id);
                        if (tpl && tpl.max_occurrences !== newLimit) {
                            tpl.max_occurrences = newLimit;
                            await API.put(`/api/recurrences/${tpl.id}`, tpl);
                            await API.post(`/api/recurrences/generate_to_end_of_year?template_id=${tpl.id}`, {});
                        }
                    }
                }
            } else if (document.querySelector<HTMLInputElement>('#op_cross_profile_toggle')?.checked) {
                // CROSS-PROFILE TRANSFER CREATE
                const targetProfId = document.querySelector<HTMLSelectElement>('#op_target_profile')?.value;
                const targetAccId = parseInt(document.querySelector<HTMLSelectElement>('#op_target_account')?.value ?? '');
                const sourceAccId = this.pendingSaveData.from_account_id;

                if (!sourceAccId) {
                    return await showInlineMessage(window.i18n.t('title_info'), "Veuillez sélectionner un compte source (Depuis).");
                }
                if (!targetProfId || !targetAccId || isNaN(targetAccId)) {
                    return await showInlineMessage(window.i18n.t('title_info'), "Veuillez sélectionner le profil et compte destinataires.");
                }

                const payload = {
                    target_profile_id: targetProfId,
                    target_account_id: targetAccId,
                    source_account_id: sourceAccId,
                    amount: this.pendingSaveData.amount,
                    date_operation: this.pendingSaveData.date_operation,
                    description: this.pendingSaveData.description,
                    category: this.pendingSaveData.category || null,
                    created_by: this.pendingSaveData.created_by || null
                };

                const newTx = await API.post<Saved>('/api/cross-profile/transfer', payload);
                actionId = newTx.action_id;
                this._recentlyCreatedId = (newTx && newTx.id) ? newTx.id : null;
            } else {
                if (this._schedule.value.enabled) {
                    const tplData = {
                        description: this.pendingSaveData.description,
                        amount: this.pendingSaveData.amount,
                        type: this.pendingSaveData.type,
                        category: this.pendingSaveData.category,
                        frequency: this.pendingSaveData.frequency,
                        day_of_month: this.pendingSaveData.day_of_month,
                        max_occurrences: this.pendingSaveData.max_occurrences,
                        from_account_id: this.pendingSaveData.from_account_id,
                        to_account_id: this.pendingSaveData.to_account_id
                    };

                    let createdTxId = null;
                    const newTpl = await API.post<Saved>('/api/recurrences/', tplData);

                    const txData = { ...this.pendingSaveData, date_saisie: new Date().toISOString().split('T')[0] };
                    delete txData.frequency; delete txData.day_of_month;
                    txData.recurrence_id = newTpl.id;

                    const newTx = await API.post<Saved>('/api/transactions/', txData);
                    actionId = newTx.action_id;
                    if (newTx && newTx.id) createdTxId = newTx.id;
                    await API.post(`/api/recurrences/generate_to_end_of_year?template_id=${newTpl.id}`, {});

                    this._recentlyCreatedId = createdTxId;
                } else {
                    const txData = { ...this.pendingSaveData, date_saisie: new Date().toISOString().split('T')[0] };
                    const newTx = await API.post<Saved>('/api/transactions/', txData);
                    actionId = newTx.action_id;
                    this._recentlyCreatedId = (newTx && newTx.id) ? newTx.id : null;
                }
            }


            // Determine if we should keep modal open
            const isCreate = !this.currentTxId;
            const savedRes = isCreate ? this._recentlyCreatedId : null;

            const highlightId = this.currentTxId || savedRes;
            if (highlightId) {
                if (window.TimelineView) window.TimelineView._pendingHighlightTxId = highlightId;
                if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = highlightId;
                if (window.OverviewView) window.OverviewView._pendingHighlightTxId = highlightId;
            }

            if (this.keepOpen) {
                // Animate save button
                const saveBtn = document.querySelector<HTMLButtonElement>('#op_save_btn');
                if (saveBtn) {
                    saveBtn.classList.add('btn-save-confirm');
                    setTimeout(() => saveBtn.classList.remove('btn-save-confirm'), 700);
                }
                if (isCreate) {
                    // Store last saved id for undo (création uniquement)
                    this.lastSavedId = savedRes ?? null;
                    const undoBtn = document.querySelector<HTMLButtonElement>('#op_undo_last_btn');
                    if (undoBtn) undoBtn.style.display = 'inline-flex';
                    // Vider les champs si l'option est activée
                    if (this.clearAfterSave) {
                        document.querySelector<HTMLInputElement>('#op_desc')!.value = '';
                        document.querySelector<HTMLInputElement>('#op_amount')!.value = '';
                        document.querySelector<HTMLSelectElement>('#op_category')!.value = '';
                        document.querySelector<HTMLInputElement>('#op_check_slip')!.value = '';
                        this.renderAttachmentsList('');
                        const budgetSel = document.querySelector<HTMLSelectElement>('#op_budget_id');
                        if (budgetSel) budgetSel.value = '';
                        this.renderCategories();
                    }
                }
            } else {
                this.close();
            }

            // Show Undo Toast
            const toastMsg = this.currentTxId
                ? (window.i18n.t('toast_tx_updated') || 'Transaction mise à jour')
                : (window.i18n.t('toast_tx_created') || 'Transaction enregistrée');
            showUndoToast(toastMsg, actionId);

            // Reload descriptions on save
            this.loadDescriptions();

            // PERF: Refresh en arrière-plan, non-bloquant — le toast et la fermeture du modal
            // sont déjà affichés, l'utilisateur perçoit 0ms de délai
            const refreshPromises = [
                window.app.refreshSidebar(),
                window.app.refreshActiveView ? window.app.refreshActiveView({ highlightTxId: highlightId }) : Promise.resolve()
            ];
            Promise.all(refreshPromises).catch(e => console.error('[Form] Erreur refresh arrière-plan:', e));
            window.dispatchEvent(new CustomEvent('transactions_updated'));


        } catch (e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error_generic'));
        }
        });
    },

    // Sort l'opération pointée de sa série ; « Annuler » du message la remet dedans
    async detachFromRecurrence() {
        const tx = this.currentTxBase;
        if (!tx || !tx.recurrence_id) return;
        try {
            const res = await API.post<Saved>(`/api/recurrences/transactions/${tx.id}/detach`);
            const msg = (window.i18n.t('form_detach_recurrence_done') || 'Opération retirée de la série « {name} »').replace('{name}', res.template_description || '');
            this.close();
            showUndoToast(msg, res.action_id);
            Promise.all([
                window.app.refreshSidebar(),
                window.app.refreshActiveView ? window.app.refreshActiveView({ highlightTxId: tx.id }) : Promise.resolve()
            ]).catch(e => console.error('[Form] Erreur refresh arrière-plan:', e));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },

    toggleSkipState() {
        this._isSkipped = !this._isSkipped;
        this._updateSkipBtnUI();
    },

    _updateSkipBtnUI() {
        const btn = document.querySelector<HTMLButtonElement>('#op_skip_btn');
        if (!btn) return;

        // Dynamic localized tooltips
        const label = window.i18n.t('form_skip_label') || "Ignorer cette échéance";
        const desc = window.i18n.t('form_skip_hint') || "Le montant sera mis à 0 € et la transaction sera rapprochée automatiquement.";
        btn.title = `${label}\n(${desc})`;

        if (this._isSkipped) {
            btn.style.background = 'rgba(99, 102, 241, 0.2)';
            btn.style.borderColor = 'var(--accent)';
            btn.style.color = 'var(--accent)';
            btn.querySelector('[data-i18n="form_skip_btn_label"]')!.textContent = window.i18n.t('form_skip_btn_label') + ' ✅';
        } else {
            btn.style.background = '';
            btn.style.borderColor = '';
            btn.style.color = '';
            btn.querySelector('[data-i18n="form_skip_btn_label"]')!.textContent = window.i18n.t('form_skip_btn_label') || 'Ignorer';
        }
    },

    async toggleForeignCurrency() {
        const box = document.getElementById('op_foreign_currency_box');
        if (!box) return;
        const isHidden = box.style.display === 'none';
        box.style.display = isHidden ? 'block' : 'none';
        if (isHidden) {
            await this.convertForeignAmount(true);
        }
    },

    async fetchRateOnline() {
        const btn = document.querySelector<HTMLButtonElement>('#op_rate_refresh_btn');
        if (btn) { btn.disabled = true; btn.textContent = '⏳...'; }
        try {
            const res = await API.post<Saved>('/api/config/exchange-rates/fetch-online', {});
            await this.convertForeignAmount(false);
            showToast(window.i18n.tp('toast_rates_updated', { count: res.updated || 1 }) || 'Taux de change actualisés', 'success');
        } catch (e) {
            console.error('Error fetching rate online', e);
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = window.i18n.t('op_btn_refresh_rate') || '🔄 Actualiser le taux'; }
        }
    },

    onCustomRateInput() {
        const origAmount = parseFloat(document.querySelector<HTMLInputElement>('#op_original_amount')?.value ?? '');
        const customRate = parseFloat(document.querySelector<HTMLInputElement>('#op_custom_rate')?.value ?? '');
        if (isNaN(origAmount) || isNaN(customRate) || customRate <= 0) return;

        document.querySelector<HTMLInputElement>('#op_amount')!.value = (origAmount * customRate).toFixed(2);
    },

    async convertForeignAmount(autoFetch = false) {
        const origCurr = document.querySelector<HTMLSelectElement>('#op_original_currency')?.value || 'USD';

        // Get target currency
        let targetCurr = window.appBaseCurrency || 'EUR';
        const fromAccId = document.querySelector<HTMLSelectElement>('#op_from_account')?.value;
        if (fromAccId) {
            const acc = this.accounts.find(a => a.id === Number(fromAccId));
            if (acc && acc.currency) targetCurr = acc.currency;
        }

        const labelFrom = document.getElementById('op_rate_custom_label');
        const labelTo = document.getElementById('op_rate_target_label');
        if (labelFrom) labelFrom.textContent = `1 ${origCurr} =`;
        if (labelTo) labelTo.textContent = targetCurr;

        if (origCurr === targetCurr) {
            document.querySelector<HTMLInputElement>('#op_custom_rate')!.value = '1.0000';
            const origAmount = parseFloat(document.querySelector<HTMLInputElement>('#op_original_amount')?.value ?? '');
            if (!isNaN(origAmount)) document.querySelector<HTMLInputElement>('#op_amount')!.value = origAmount.toFixed(2);
            document.getElementById('op_rate_info_text')!.textContent = 'Même devise';
            return;
        }

        try {
            let rates = await API.get<Rate[]>('/api/config/exchange-rates');
            let rateObj = rates.find(r => r.from_currency === origCurr && r.to_currency === targetCurr);

            if (!rateObj && autoFetch) {
                try {
                    await API.post('/api/config/exchange-rates/fetch-online', {});
                    rates = await API.get<Rate[]>('/api/config/exchange-rates');
                    rateObj = rates.find(r => r.from_currency === origCurr && r.to_currency === targetCurr);
                } catch (err) {}
            }

            let effectiveRate = null;
            let updatedAtStr = '';

            if (rateObj) {
                effectiveRate = rateObj.rate;
                if (rateObj.updated_at) {
                    let rawStr = String(rateObj.updated_at);
                    if (!rawStr.endsWith('Z') && !rawStr.includes('+')) {
                        rawStr += 'Z';
                    }
                    const d = new Date(rawStr);
                    const pad = (n:number) => n < 10 ? '0'+n : n;
                    updatedAtStr = `${pad(d.getDate())}/${pad(d.getMonth()+1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
                }
            } else {
                const revRateObj = rates.find(r => r.from_currency === targetCurr && r.to_currency === origCurr);
                if (revRateObj && revRateObj.rate) {
                    effectiveRate = 1.0 / revRateObj.rate;
                }
            }

            if (effectiveRate) {
                const customRateInput = document.querySelector<HTMLInputElement>('#op_custom_rate');
                // Fill custom rate input if empty or auto-updating
                if (customRateInput) customRateInput.value = effectiveRate.toFixed(4);

                const infoEl = document.getElementById('op_rate_info_text');
                if (infoEl) {
                    infoEl.textContent = updatedAtStr ? `Taux officiel (MàJ : ${updatedAtStr})` : 'Taux local';
                }

                const origAmount = parseFloat(document.querySelector<HTMLInputElement>('#op_original_amount')?.value ?? '');
                if (!isNaN(origAmount)) {
                    document.querySelector<HTMLInputElement>('#op_amount')!.value = (origAmount * effectiveRate).toFixed(2);
                }
            }
        } catch (e) {
            console.error('Error converting foreign currency amount', e);
        }
    },

    // ── GESTION CONTEXTUELLE AUTO-PILOTE & LIAISON D'OPÉRATIONS ────────
    _applyAutopilotContextUI() {
        const apBadge = document.getElementById('op_autopilot_badge');
        const apIcon = document.getElementById('op_autopilot_icon');
        const modalTitle = document.getElementById('op_modal_title');
        const modalSubtitle = document.getElementById('op_modal_subtitle');
        const learnContainer = document.getElementById('op_autopilot_learn_container');
        const linkContainer = document.getElementById('op_link_container');
        const keepOpen = document.getElementById('keepOpenLabel');
        const clearAfterSave = document.querySelector<HTMLButtonElement>('#op_clear_after_save_container');
        const skipBtn = document.querySelector<HTMLButtonElement>('#op_skip_btn');
        const undoBtn = document.querySelector<HTMLButtonElement>('#op_undo_last_btn');
        const toggleBtn = document.querySelector<HTMLButtonElement>('#op_autopilot_toggle_btn');
        const toggleBtnText = document.getElementById('op_autopilot_toggle_btn_text');

        if (toggleBtn) {
            if (this.currentTxId) {
                toggleBtn.style.display = 'inline-flex';
                if (this.autopilotContext) {
                    toggleBtn.className = 'btn btn-primary btn-sm';
                    toggleBtn.style.background = 'rgba(99,102,241,0.2)';
                    toggleBtn.style.borderColor = 'var(--accent)';
                    toggleBtn.style.color = 'var(--accent)';
                    if (toggleBtnText) {
                        toggleBtnText.textContent = window.i18n ? (window.i18n.t('autopilot_btn_toggle_mode_active') || 'Mode Standard') : 'Mode Standard';
                    }
                } else {
                    toggleBtn.className = 'btn btn-secondary btn-sm';
                    toggleBtn.style.background = 'transparent';
                    toggleBtn.style.borderColor = 'var(--border-color)';
                    toggleBtn.style.color = 'var(--text-muted)';
                    if (toggleBtnText) {
                        toggleBtnText.textContent = window.i18n ? (window.i18n.t('autopilot_btn_toggle_mode') || 'Mode Auto-Pilote') : 'Mode Auto-Pilote';
                    }
                }
            } else {
                toggleBtn.style.display = 'none';
            }
        }

        if (this.autopilotContext) {
            if (apBadge) apBadge.style.display = 'inline-block';
            if (apIcon) apIcon.style.display = 'inline-flex';
            if (modalTitle) {
                modalTitle.textContent = window.i18n ? (window.i18n.t('autopilot_override_modal_title') || 'Corriger la décision Auto-Pilote') : 'Corriger la décision Auto-Pilote';
            }
            if (modalSubtitle) {
                modalSubtitle.style.display = 'block';
                modalSubtitle.textContent = window.i18n ? (window.i18n.t('autopilot_override_modal_subtitle') || 'Ajustez les éléments retenus par le moteur') : 'Ajustez les éléments retenus par le moteur';
            }
            if (learnContainer) {
                learnContainer.style.display = 'block';
                const learnCb = document.querySelector<HTMLInputElement>('#op_autopilot_learn_rule');
                if (learnCb) learnCb.checked = true;
                if (window.GatewayHint) {
                    window.GatewayHint.apply(this.currentTxBase?.raw_description ?? null, learnCb,
                        document.getElementById('op_autopilot_learn_card')!, document.getElementById('op_autopilot_gateway_note')!);
                }
            }
            if (linkContainer) {
                linkContainer.style.display = 'block';
                const linkPanel = document.getElementById('op_link_panel');
                if (linkPanel) linkPanel.style.display = 'none';
                const confirmBox = document.getElementById('op_link_confirm_box');
                if (confirmBox) confirmBox.style.display = 'none';
                const searchInput = document.querySelector<HTMLInputElement>('#op_link_search_input');
                if (searchInput) searchInput.value = '';
                const toggleText = document.getElementById('op_link_toggle_text');
                if (toggleText) toggleText.textContent = window.i18n ? (window.i18n.t('op_btn_find_existing') || 'Rechercher en base') : 'Rechercher en base';
            }
            if (keepOpen) keepOpen.style.display = 'none';
            if (clearAfterSave) clearAfterSave.style.display = 'none';
            if (skipBtn) skipBtn.style.display = 'none';
            if (undoBtn) undoBtn.style.display = 'none';
        } else {
            if (apBadge) apBadge.style.display = 'none';
            if (apIcon) apIcon.style.display = 'none';
            if (modalTitle) {
                modalTitle.textContent = window.i18n ? (window.i18n.t('form_title') || "Saisie d'opération") : "Saisie d'opération";
            }
            if (modalSubtitle) modalSubtitle.style.display = 'none';
            if (learnContainer) learnContainer.style.display = 'none';
            if (linkContainer) linkContainer.style.display = 'none';
            if (keepOpen) keepOpen.style.display = 'flex';
            if (this.keepOpen && clearAfterSave) clearAfterSave.style.display = 'inline-flex';
        }
    },

    toggleAutopilotMode() {
        if (this.autopilotContext) {
            this.autopilotContext = null;
        } else {
            this.autopilotContext = {
                txId: this.currentTxId,
                isManual: true,
                inferredType: this.currentTxBase?.type || 'expense_var'
            };
        }
        this._applyAutopilotContextUI();
        if (this.autopilotContext) {
            const linkContainer = document.getElementById('op_link_container');
            if (linkContainer) {
                setTimeout(() => {
                    linkContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }, 100);
            }
        }
    },

    toggleLinkPanel() {
        const panel = document.getElementById('op_link_panel');
        if (!panel) return;
        const isHidden = (panel.style.display === 'none' || !panel.style.display);
        panel.style.display = isHidden ? 'block' : 'none';
        const toggleIcon = document.getElementById('op_link_toggle_icon');
        const toggleText = document.getElementById('op_link_toggle_text');
        if (isHidden) {
            if (toggleIcon) toggleIcon.textContent = '✕';
            if (toggleText) toggleText.textContent = window.i18n ? (window.i18n.t('btn_cancel') || 'Fermer') : 'Fermer';
            this.searchLinkCandidates();
            // Point 1 : Auto-scroll vers la section de recherche / candidats
            setTimeout(() => {
                panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                const searchInput = document.querySelector<HTMLInputElement>('#op_link_search_input');
                if (searchInput) searchInput.focus();
            }, 100);
        } else {
            if (toggleIcon) toggleIcon.textContent = '🔍';
            if (toggleText) toggleText.textContent = window.i18n ? (window.i18n.t('op_btn_find_existing') || 'Rechercher en base') : 'Rechercher en base';
            this.cancelLinkSelection();
        }
    },

    _linkSearchDebounce: null as number | null,
    onLinkSearchInput() {
        if (this._linkSearchDebounce) clearTimeout(this._linkSearchDebounce);
        this._linkSearchDebounce = window.setTimeout(() => {
            this.searchLinkCandidates();
        }, 250);
    },

    async searchLinkCandidates() {
        const resultsEl = document.getElementById('op_link_results');
        if (!resultsEl) return;
        resultsEl.innerHTML = `<div style="text-align: center; padding: 12px; color: var(--text-muted); font-size: 11.5px;">Chargement des opérations non pointées...</div>`;

        const query = document.querySelector<HTMLInputElement>('#op_link_search_input')?.value?.trim() || '';
        const fromAcc = document.querySelector<HTMLSelectElement>('#op_from_account')?.value || this.currentTxBase?.from_account_id;

        try {
            // Opération connue : le serveur trie par proximité de date et donne le montant prévu des prévisions
            // qui portent déjà une ligne de la banque (elles affichent sinon le montant de cette ligne)
            const sourceTxId = this.autopilotContext?.txId || this.currentTxId;
            let candidates;
            if (sourceTxId) {
                let url = `/api/autopilot/link-candidates/${sourceTxId}`;
                if (query) url += `?search=${encodeURIComponent(query)}`;
                candidates = await API.get<Entry[]>(url) || [];
            } else {
                let url = `/api/transactions/?limit=100&unreconciled_only=true&order=asc`;
                if (fromAcc) url += `&account_id=${fromAcc}`;
                if (query) url += `&search=${encodeURIComponent(query)}`;
                candidates = (await API.get<Entry[]>(url) || []).filter(tx => !tx.is_skipped);
            }

            if (candidates.length === 0) {
                resultsEl.innerHTML = `<div style="text-align: center; padding: 14px; color: var(--text-muted); font-size: 11.5px;">${window.i18n ? (window.i18n.t('ghost_link_no_results') || 'Aucune opération non pointée trouvée.') : 'Aucune opération non pointée trouvée.'}</div>`;
                return;
            }

            resultsEl.innerHTML = candidates.map(c => {
                const isSelected = (this._selectedLinkTarget?.id === c.id);
                const shownAmount = c.planned_amount != null ? c.planned_amount : c.amount;
                const amt = Number(shownAmount || 0).toFixed(2);
                const heldChip = c.holds_bank_line ? `<span title="${window.i18n ? window.i18n.t('link_candidate_held_tip') : ''}" style="font-size: 10.5px; font-weight: 600; color: #f59e0b; background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.3); border-radius: 4px; padding: 1px 5px; margin-left: 6px; white-space: nowrap;">${window.i18n ? window.i18n.tp('link_candidate_held', { amount: Number(c.amount || 0).toFixed(2) + ' €' }) : ''}</span>` : '';
                const dateStr = c.date_operation ? String(c.date_operation).substring(0, 10) : '—';
                const catStr = c.category || (window.i18n ? window.i18n.t('no_category') : 'Sans catégorie');
                const safeJson = JSON.stringify({
                    id: c.id,
                    description: c.description || '',
                    amount: shownAmount || 0,
                    category: c.category || '',
                    date_operation: c.date_operation || ''
                }).replace(/"/g, '&quot;');

                return `
                    <div class="candidate-link-card" style="display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-radius: 6px; border: 1px solid ${isSelected ? 'var(--accent)' : 'var(--border-color)'}; background: ${isSelected ? 'rgba(99,102,241,0.12)' : 'var(--bg-surface)'}; cursor: pointer; transition: all 0.15s ease;" onclick="window.FormView.selectLinkCandidate(${safeJson})">
                        <div style="flex: 1; min-width: 0; padding-right: 10px;">
                            <div style="font-weight: 600; font-size: 12px; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${window.escapeHtml ? window.escapeHtml(c.description ?? '') : c.description}</div>
                            <div style="font-size: 10.5px; color: var(--text-muted); margin-top: 1px;">📅 ${dateStr} • 🏷️ ${window.escapeHtml ? window.escapeHtml(catStr) : catStr}${heldChip}</div>
                        </div>
                        <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
                            <span style="font-weight: 700; font-size: 12.5px; color: var(--accent);">${amt} €</span>
                            <button type="button" class="btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}" style="font-size: 11px; padding: 3px 8px; border-radius: 4px;">${isSelected ? '✓ Choisi' : 'Choisir'}</button>
                        </div>
                    </div>
                `;
            }).join('');
        } catch (e) {
            resultsEl.innerHTML = `<div style="text-align: center; padding: 12px; color: #ef4444; font-size: 11.5px;">Erreur de recherche</div>`;
        }
    },

    selectLinkCandidate(targetTx:Entry) {
        this._selectedLinkTarget = targetTx;
        const confirmBox = document.getElementById('op_link_confirm_box');
        const confirmDesc = document.getElementById('op_link_confirm_desc');
        if (!confirmBox || !confirmDesc) return;

        const currentDesc = document.querySelector<HTMLInputElement>('#op_desc')?.value || this.currentTxBase?.description || 'Écriture courante';
        const currentAmt = document.querySelector<HTMLInputElement>('#op_amount')?.value || this.currentTxBase?.amount || 0;
        const targetAmt = Number(targetTx.amount || 0).toFixed(2);

        confirmDesc.innerHTML = `
            Fusionner l'écriture bancaire <strong>« ${window.escapeHtml ? window.escapeHtml(currentDesc) : currentDesc} »</strong> (${currentAmt} €)
            avec la prévision <strong>« ${window.escapeHtml ? window.escapeHtml(targetTx.description ?? '') : targetTx.description} »</strong> (${targetAmt} €).<br>
            <span style="color: var(--text-muted); font-size: 11px;">L'écriture doublon créée par l'Auto-Pilote sera supprimée et les métadonnées bancaires rattachées à la prévision.</span>
        `;
        confirmBox.style.display = 'block';

        // Point 1 : Auto-scroll vers la boîte de confirmation
        setTimeout(() => {
            confirmBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 50);

        this.searchLinkCandidates();
    },

    cancelLinkSelection() {
        this._selectedLinkTarget = null;
        const confirmBox = document.getElementById('op_link_confirm_box');
        if (confirmBox) confirmBox.style.display = 'none';
        this.searchLinkCandidates();
    },

    async submitLink() {
        if (!this._selectedLinkTarget) return;
        const btn = document.querySelector<HTMLButtonElement>('#op_link_confirm_btn');
        const origText = btn ? btn.innerHTML : '🔗 Confirmer la liaison';
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Liaison en cours...';
        }

        const targetId = this._selectedLinkTarget.id;
        const adjustAmount = document.querySelector<HTMLInputElement>('#op_link_adjust_amount')?.checked ?? true;
        const learnRule = document.querySelector<HTMLInputElement>('#op_autopilot_learn_rule')?.checked ?? true;
        const currentAmt = parseFloat(document.querySelector<HTMLInputElement>('#op_amount')?.value ?? '');

        try {
            let res;
            if (this.autopilotContext?.decisionId) {
                res = await API.post<Saved>(`/api/autopilot/decisions/${this.autopilotContext.decisionId}/link`, {
                    target_forecast_id: targetId,
                    adjust_amount: adjustAmount,
                    learn_rule: learnRule,
                    amount: adjustAmount ? (isNaN(currentAmt) ? null : currentAmt) : this._selectedLinkTarget.amount
                });
            } else if (this.autopilotContext?.isReview && this.autopilotContext?.txId) {
                res = await API.post<Saved>(`/api/autopilot/review/${this.autopilotContext.txId}/link`, {
                    target_forecast_id: targetId,
                    adjust_amount: adjustAmount,
                    learn_rule: learnRule,
                    amount: adjustAmount ? (isNaN(currentAmt) ? null : currentAmt) : this._selectedLinkTarget.amount
                });
            } else if (this.currentTxId) {
                res = await API.post<Saved>(`/api/autopilot/review/${this.currentTxId}/link`, {
                    target_forecast_id: targetId,
                    adjust_amount: adjustAmount,
                    learn_rule: learnRule,
                    amount: adjustAmount ? (isNaN(currentAmt) ? null : currentAmt) : this._selectedLinkTarget.amount
                });
            } else {
                throw new Error("Opération source introuvable.");
            }

            const successMsg = res?.message || (window.i18n ? window.i18n.t('autopilot_toast_link_success') : 'Opération liée avec succès');
            showToast(successMsg, 'success');
            this.close();

            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));

            if (window.AutopilotView && typeof window.AutopilotView.refresh === 'function') {
                await window.AutopilotView.refresh();
            }
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            if (window.app && window.app.currentView === 'dashboard' && window.TimelineView?.loadData) {
                window.TimelineView.loadData();
            }
            if (window.app && window.app.currentView === 'all_operations' && window.AllOperationsView?.loadData) {
                window.AllOperationsView.loadData();
            }
            if (window.app && window.app.currentView === 'overview' && window.OverviewView?.loadData) {
                window.OverviewView.loadData();
            }
        } catch (e) {
            showToast(errorMessage(e) || (window.i18n ? window.i18n.t('autopilot_toast_link_error') : 'Erreur lors de la liaison'), 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origText;
            }
        }
    }
});
