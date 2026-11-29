window.FormView = {
    categories: [],
    accounts: [],
    descriptions: [],
    projectBudgets: [],
    currentTxId: null,
    currentTxBase: null,
    keepOpen: false,
    clearAfterSave: false,
    lastSavedId: null,
    _deleteMode: false,
    _pendingDelete: false,
    _pendingDeleteTimer: null,
    _ghostMode: false,
    _ghostCsvId: null,
    _ghostConnId: null,
    autopilotContext: null,
    _selectedLinkTarget: null,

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
        const cb = document.getElementById('op_keep_open');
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

    adjustDate(inputId, offset) {
        const input = document.getElementById(inputId);
        if (!input) return;
        let val = input.value;
        if (!val) {
            val = new Date().toISOString().split('T')[0];
        }
        const date = new Date(val);
        if (isNaN(date.getTime())) return;
        date.setDate(date.getDate() + offset);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        input.value = `${year}-${month}-${day}`;
    },

    updateCancelButtonText() {
        const cancelBtn = document.getElementById('op_cancel_btn');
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
            const all = await API.get('/api/budgets/');
            const projects = all.filter(b => b.is_project && !b.is_closed);
            const savings = all.filter(b => (b.envelope_type || 'spending') === 'savings' && !b.is_closed);
            this.projectBudgets = [...projects, ...savings];
            const container = document.getElementById('op_budget_container');
            const select = document.getElementById('op_budget_id');
            if (!container || !select) return;
            if (this.projectBudgets.length === 0) {
                container.style.display = 'none';
                return;
            }
            container.style.display = 'block';
            let optionsHtml = '<option value="">-- Aucune enveloppe --</option>';
            if (projects.length > 0) {
                optionsHtml += `<optgroup label="${window.i18n.t('budget_optgroup_projects')}">`;
                optionsHtml += projects.map(b => `<option value="${b.id}">${window.escapeHtml(b.name)}</option>`).join('');
                optionsHtml += '</optgroup>';
            }
            if (savings.length > 0) {
                optionsHtml += `<optgroup label="🏦 ${window.i18n.t('budget_optgroup_savings')}">`;
                optionsHtml += savings.map(b => `<option value="${b.id}">🏦 ${window.escapeHtml(b.name)}</option>`).join('');
                optionsHtml += '</optgroup>';
            }
            select.innerHTML = optionsHtml;
        } catch(e) { /* budgets endpoint not critical */ }
    },

    async open() {
        this._clearCategorySearch();
        this.currentTxId = null;
        this.currentTxBase = null;
        
        document.getElementById('op_desc').value = '';
        document.getElementById('op_amount').value = '';
        document.getElementById('op_date').value = new Date().toISOString().split('T')[0];
        document.getElementById('op_date_saisie').value = new Date().toISOString().split('T')[0];
        document.getElementById('op_recon_date').value = '';
        const alertEl = document.getElementById('op_recon_discrepancy_alert');
        if (alertEl) {
            alertEl.style.display = 'none';
            alertEl.innerHTML = '';
        }
        
        this._isSkipped = false;
        const skipBtn = document.getElementById('op_skip_btn');
        if (skipBtn) {
            skipBtn.style.display = 'none';
            this._updateSkipBtnUI();
        }
        const dupBtn = document.getElementById('op_dup_btn');
        if (dupBtn) dupBtn.style.display = 'none';
        
        document.getElementById('op_is_recurrent').checked = false;
        document.getElementById('op_is_recurrent').disabled = false;
        
        document.getElementById('op_from_account').value = '';
        document.getElementById('op_to_account').value = '';
        
        document.getElementById('op_check_slip').value = '';
        document.getElementById('op_attachments').value = '';
        document.getElementById('op_attachments_list').innerHTML = '';
        document.getElementById('op_rec_day_1').value = '';
        document.getElementById('op_rec_day_2').value = '';
        document.getElementById('op_rec_limit').value = '';
        const budgetSel = document.getElementById('op_budget_id');
        if (budgetSel) budgetSel.value = '';
        
        const cpToggle = document.getElementById('op_cross_profile_toggle');
        if (cpToggle) cpToggle.checked = false;
        await this.checkCrossProfileVisibility();
        this.toggleCrossProfile();

        this.applyConfigVisibility();
        
        this.toggleRecurrenceFields();
        document.getElementById('op_rec_edit_hint').style.display = 'none';
        const rawHintEl = document.getElementById('op_raw_desc_hint');
        if (rawHintEl) { rawHintEl.style.display = 'none'; rawHintEl.innerHTML = ''; }
        this.hideNewCatInput();
        
        // Always reload fresh data (accounts, categories, descriptions)
        await this.init();
        
        this.renderAccountsDropdowns(null, null);
        
        this.updateInferredType();
        this.updateCurrencySymbolUI();
        
        this.autopilotContext = null;
        this._selectedLinkTarget = null;
        this._applyAutopilotContextUI();

        document.getElementById('operationModal').style.display = 'flex';

        // Mode création : cacher le bouton undo/delete
        this._deleteMode = false;
        this._pendingDelete = false;
        const undoBtn = document.getElementById('op_undo_last_btn');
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
        this.keepOpen = document.getElementById('op_keep_open').checked;
        ProfileStorage.set('form_keep_open', this.keepOpen ? 'true' : 'false');
        this.updateCancelButtonText();
        this._updateClearBtnVisibility();
        if (!this.keepOpen) {
            // Cacher le bouton undo (mais conserver l'état de "Vider champs")
            this.lastSavedId = null;
            const undoBtn = document.getElementById('op_undo_last_btn');
            if (undoBtn) undoBtn.style.display = 'none';
        }
    },

    onClearAfterSaveToggle() {
        this.clearAfterSave = !this.clearAfterSave;
        ProfileStorage.set('form_clear_after_save', this.clearAfterSave ? 'true' : 'false');
        this._updateClearBtnStyle();
    },

    _updateClearBtnStyle() {
        const btn = document.getElementById('op_clear_after_save_container');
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
        const clearBtn = document.getElementById('op_clear_after_save_container');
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
            const undoBtn = document.getElementById('op_undo_last_btn');
            if (undoBtn) undoBtn.style.display = 'none';
            // PERF: Refresh sidebar and reload view data in parallel
            const refreshPromises = [window.app.refreshSidebar()];
            if (window.app.currentView === 'dashboard' && window.TimelineView.loadData) refreshPromises.push(window.TimelineView.loadData());
            if (window.app.currentView === 'all_operations' && window.AllOperationsView.loadData) refreshPromises.push(window.AllOperationsView.loadData());
            if (window.app.currentView === 'overview' && window.OverviewView) refreshPromises.push(window.OverviewView.loadData ? window.OverviewView.loadData() : window.OverviewView.init());
            await Promise.all(refreshPromises);
            showToast(window.i18n.t('form_undo_done') || 'Last entry deleted', 'success');
        } catch(e) {
            showInlineMessage(window.i18n.t('title_error'), e.message);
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
            const btn = document.getElementById('op_undo_last_btn');
            if (btn) {
                btn.textContent = '⚠️ Confirmer la suppression ?';
                btn.style.background = 'rgba(239,68,68,0.12)';
                btn.style.borderColor = 'rgba(239,68,68,0.5)';
                btn.style.color = '#ef4444';
            }
            // Auto-annulation après 3 secondes
            this._pendingDeleteTimer = setTimeout(() => {
                this._pendingDelete = false;
                this._pendingDeleteTimer = null;
                this._resetDeleteBtnStyle();
            }, 3000);
        } else {
            // Deuxième clic : suppression effective
            clearTimeout(this._pendingDeleteTimer);
            this._pendingDeleteTimer = null;
            this.deleteCurrentTx();
        }
    },

    _resetDeleteBtnStyle() {
        const btn = document.getElementById('op_undo_last_btn');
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
            const refreshPromises = [window.app.refreshSidebar()];
            if (window.app.currentView === 'dashboard' && window.TimelineView.loadData) refreshPromises.push(window.TimelineView.loadData());
            if (window.app.currentView === 'all_operations' && window.AllOperationsView.loadData) refreshPromises.push(window.AllOperationsView.loadData());
            if (window.app.currentView === 'overview' && window.OverviewView) refreshPromises.push(window.OverviewView.loadData ? window.OverviewView.loadData() : window.OverviewView.init());
            await Promise.all(refreshPromises);
            showToast(window.i18n.t('form_tx_deleted') || 'Opération supprimée', 'success');
        } catch(e) {
            showInlineMessage(window.i18n.t('title_error'), e.message);
        }
    },
    
    // Helper: fetch the most recently created transaction id for undo support
    async _getLastCreatedId() {
        try {
            const txs = await API.get('/api/transactions/?limit=1&sort=desc');
            return (txs && txs.length > 0) ? txs[0].id : null;
        } catch(e) { return null; }
    },

    async openEdit(tx, options = {}) {
        this._clearCategorySearch();
        this.currentTxId = tx.id;
        this.currentTxBase = tx;
        this._pendingRecId = tx.recurrence_id || null;
        this.autopilotContext = options?.autopilotContext || null;
        this._selectedLinkTarget = null;

        // Auto-détection automatique si l'opération est issue ou liée à l'Auto-Pilote
        if (!this.autopilotContext && tx?.id) {
            try {
                const decInfo = await API.get(`/api/autopilot/transaction-decision/${tx.id}`);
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
        
        document.getElementById('op_desc').value = tx.description;
        document.getElementById('op_amount').value = tx.amount;
        this.updateCurrencySymbolUI();
        document.getElementById('op_date').value = tx.date_operation;
        document.getElementById('op_date_saisie').value = tx.date_saisie || new Date().toISOString().split('T')[0];
        document.getElementById('op_recon_date').value = tx.reconciliation_date || '';
        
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
        const isSalaryCheckbox = document.getElementById('op_is_salary');
        if (isSalaryCheckbox) {
            isSalaryCheckbox.checked = tx.is_salary === true;
        }
        
        // Determine if recurrent
        // Seule une récurrence existante compte : une marque « mensuelle » restée sans récurrence ne mène nulle part
        const isRecurrent = !!tx.recurrence_id;
        document.getElementById('op_is_recurrent').checked = isRecurrent;
        // Déjà dans une série : on la gère depuis Récurrences ; sinon l'interrupteur crée la série à partir d'elle
        document.getElementById('op_is_recurrent').disabled = isRecurrent;
        
        await this.init();
        
        this.renderAccountsDropdowns(tx.from_account_id, tx.to_account_id);
        
        document.getElementById('op_from_account').value = tx.from_account_id || '';
        document.getElementById('op_to_account').value = tx.to_account_id || '';
        
        document.getElementById('op_check_slip').value = tx.check_slip_number || '';
        document.getElementById('op_attachments').value = tx.attachments || '';
        this.renderAttachmentsList(tx.attachments);
        
        if (tx.is_bimonthly) {
            document.getElementById('op_rec_freq').value = 'Bi-Monthly';
            document.getElementById('op_rec_day_1').value = tx.recurrence_day_1 || '';
            document.getElementById('op_rec_day_2').value = tx.recurrence_day_2 || '';
        } else if (tx.is_monthly) {
            document.getElementById('op_rec_freq').value = 'Monthly';
        } else if (tx.is_yearly) {
            document.getElementById('op_rec_freq').value = 'Yearly';
        } else if (!isRecurrent) {
            document.getElementById('op_rec_freq').value = 'Monthly'; // valeur proposée si l'utilisateur la rend récurrente
        }

        // Reset limit field — fetch from template if exists
        document.getElementById('op_rec_limit').value = '';
        if (tx.recurrence_id) {
            try {
                const templates = await API.get('/api/recurrences/');
                const tpl = templates.find(t => t.id === tx.recurrence_id);
                if (tpl && tpl.max_occurrences) {
                    document.getElementById('op_rec_limit').value = tpl.max_occurrences;
                }
            } catch(e) { /* non-critical */ }
        }
        
        this._isSkipped = tx.is_skipped === true;
        const skipBtn = document.getElementById('op_skip_btn');
        if (skipBtn) {
            skipBtn.style.display = tx.recurrence_id ? 'inline-flex' : 'none';
        }
        const dupBtn = document.getElementById('op_dup_btn');
        if (dupBtn) dupBtn.style.display = 'inline-flex';

        const foreignBox = document.getElementById('op_foreign_currency_box');
        if (foreignBox) {
            if (tx.original_amount) {
                foreignBox.style.display = 'block';
                document.getElementById('op_original_amount').value = tx.original_amount;
                document.getElementById('op_original_currency').value = tx.original_currency || 'USD';
            } else {
                foreignBox.style.display = 'none';
                document.getElementById('op_original_amount').value = '';
            }
        }
        this._updateSkipBtnUI();

        this.applyConfigVisibility();
        this.toggleRecurrenceFields();
        const rawHintEl = document.getElementById('op_raw_desc_hint');
        if (rawHintEl) {
            const rawDesc = tx.raw_description;
            if (rawDesc && rawDesc !== tx.description) {
                const escapedRaw = (window.escapeHtml ? window.escapeHtml(rawDesc) : rawDesc).replace(/"/g, '&quot;');
                const origLabel = window.i18n ? window.i18n.t('smart_label_orig_bank') || 'En banque :' : 'En banque :';
                const restoreLabel = window.i18n ? window.i18n.t('smart_label_restore') || 'Restaurer' : 'Restaurer';
                const reviewItem = (window.AutopilotView?._reviewQueue || []).find(item => item.id === tx.id);
                const bankAmount = reviewItem && reviewItem.bank_amount != null && typeof formatCurrency === 'function'
                    ? ` <strong class="privacy-blur" style="color:var(--text-main); font-style:normal;">${formatCurrency(reviewItem.bank_amount)}</strong>`
                    : '';
                rawHintEl.innerHTML = `🏦 ${origLabel} <strong style="color:var(--text-main); font-style:normal;">${escapedRaw}</strong>${bankAmount} <button type="button" onclick="document.getElementById('op_desc').value=${window.jsArg(rawDesc)}; window.FormView.onDescriptionInput();" style="background:none; border:none; color:var(--accent, #6366f1); font-size:11px; cursor:pointer; text-decoration:underline; padding:0 4px;" title="${restoreLabel}">(${restoreLabel})</button>`;
                rawHintEl.style.display = 'block';
            } else {
                rawHintEl.style.display = 'none';
                rawHintEl.innerHTML = '';
            }
        }
        document.getElementById('op_rec_edit_hint').style.display = isRecurrent ? 'flex' : 'none';
        // Une opération pointée rangée par erreur dans une série peut en sortir (pas une prévision : elle se saute)
        const detachBtn = document.getElementById('op_rec_detach_btn');
        if (detachBtn) detachBtn.style.display = (isRecurrent && tx.reconciliation_date) ? '' : 'none';
        this.hideNewCatInput();
        
        // This will update the type listbox and filter categories
        this.updateInferredType();
        
        if (tx.category) {
            document.getElementById('op_category').value = tx.category;
        }

        // Pre-fill project budget if assigned
        const budgetSel = document.getElementById('op_budget_id');
        if (budgetSel) budgetSel.value = tx.budget_id || '';

        this._applyAutopilotContextUI();

        document.getElementById('operationModal').style.display = 'flex';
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

    async openDuplicate(tx) {
        this._clearCategorySearch();
        const dupBtn = document.getElementById('op_dup_btn');
        if (dupBtn) dupBtn.style.display = 'none';
        // Similar to openEdit but resets transaction ID and overrides operation dates to today
        this.currentTxId = null;
        this.currentTxBase = null;
        this._pendingRecId = null;
        
        document.getElementById('op_desc').value = tx.description;
        document.getElementById('op_amount').value = tx.amount;
        
        const todayStr = new Date().toISOString().split('T')[0];
        document.getElementById('op_date').value = todayStr;
        document.getElementById('op_date_saisie').value = todayStr;
        document.getElementById('op_recon_date').value = '';
        
        // is_salary flag
        const isSalaryCheckbox = document.getElementById('op_is_salary');
        if (isSalaryCheckbox) {
            isSalaryCheckbox.checked = tx.is_salary === true;
        }
        
        // Duplicating disables recurrence copy to prevent duplicate schedules by accident
        document.getElementById('op_is_recurrent').checked = false;
        document.getElementById('op_is_recurrent').disabled = false;
        
        await this.init();
        
        this.renderAccountsDropdowns(tx.from_account_id, tx.to_account_id);
        
        document.getElementById('op_from_account').value = tx.from_account_id || '';
        document.getElementById('op_to_account').value = tx.to_account_id || '';
        
        document.getElementById('op_check_slip').value = '';
        document.getElementById('op_attachments').value = '';
        this.renderAttachmentsList('');
        
        this.applyConfigVisibility();
        this.toggleRecurrenceFields();
        document.getElementById('op_rec_edit_hint').style.display = 'none';
        this.hideNewCatInput();
        
        this.updateInferredType();
        
        if (tx.category) {
            document.getElementById('op_category').value = tx.category;
        }

        const budgetSel = document.getElementById('op_budget_id');
        if (budgetSel) budgetSel.value = tx.budget_id || '';

        document.getElementById('operationModal').style.display = 'flex';
    },

    async openGhost(ghostTx) {
        await this.open();
        this._ghostMode = true;
        this._ghostCsvId = ghostTx.csv_id || null;
        this._ghostConnId = ghostTx.connection_id || null;
        this._ghostRawDesc = ghostTx.raw_description || ghostTx.description || null;

        document.getElementById('op_desc').value = ghostTx.description || '';
        const rawAmt = typeof ghostTx.raw_amount !== 'undefined' ? parseFloat(ghostTx.raw_amount) : (parseFloat(ghostTx.amount) || 0);
        const absAmt = Math.abs(parseFloat(ghostTx.amount) || rawAmt || 0);
        document.getElementById('op_amount').value = absAmt ? absAmt.toFixed(2) : '';

        const opDate = ghostTx.date_operation ? String(ghostTx.date_operation).substring(0, 10) : new Date().toISOString().split('T')[0];
        document.getElementById('op_date').value = opDate;
        this._ghostIsComing = ghostTx.is_coming === true;
        document.getElementById('op_recon_date').value = this._ghostIsComing ? '' : new Date().toISOString().split('T')[0];
        const alertEl = document.getElementById('op_recon_discrepancy_alert');
        if (alertEl) {
            alertEl.style.display = 'none';
            alertEl.innerHTML = '';
        }

        const accId = ghostTx.account_id ? String(ghostTx.account_id) : '';
        if (rawAmt < 0) {
            document.getElementById('op_from_account').value = accId;
            document.getElementById('op_to_account').value = '';
        } else {
            document.getElementById('op_from_account').value = '';
            document.getElementById('op_to_account').value = accId;
        }

        this.updateInferredType();
        this.renderCategories(ghostTx.category || null);

        if (ghostTx.category) {
            document.getElementById('op_category').value = ghostTx.category;
        }

        const rawHintEl = document.getElementById('op_raw_desc_hint');
        if (rawHintEl) {
            const rawDesc = ghostTx.raw_description || ghostTx.description;
            if (rawDesc && rawDesc !== ghostTx.description) {
                const escapedRaw = (window.escapeHtml ? window.escapeHtml(rawDesc) : rawDesc).replace(/"/g, '&quot;');
                const origLabel = window.i18n ? window.i18n.t('smart_label_orig_bank') || 'En banque :' : 'En banque :';
                const restoreLabel = window.i18n ? window.i18n.t('smart_label_restore') || 'Restaurer' : 'Restaurer';
                rawHintEl.innerHTML = `🏦 ${origLabel} <strong style="color:var(--text-main); font-style:normal;">${escapedRaw}</strong> <button type="button" onclick="document.getElementById('op_desc').value=${window.jsArg(rawDesc)}; window.FormView.onDescriptionInput();" style="background:none; border:none; color:var(--accent, #6366f1); font-size:11px; cursor:pointer; text-decoration:underline; padding:0 4px;" title="${restoreLabel}">(${restoreLabel})</button>`;
                rawHintEl.style.display = 'block';
            } else {
                rawHintEl.style.display = 'none';
                rawHintEl.innerHTML = '';
            }
        }

        const modalTitle = document.getElementById('operationModalTitle') || document.querySelector('#operationModal h3');
        if (modalTitle) {
            if (!modalTitle.dataset.origText) {
                modalTitle.dataset.origText = modalTitle.innerHTML;
            }
            modalTitle.innerHTML = `👻 ${window.i18n ? window.i18n.t('ghost_validation_header') || 'Validation d\'une opération en ligne' : 'Validation d\'une opération en ligne'}`;
        }
    },

    close() {
        document.getElementById('operationModal').style.display = 'none';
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

        const rawHintEl = document.getElementById('op_raw_desc_hint');
        if (rawHintEl) {
            rawHintEl.style.display = 'none';
            rawHintEl.innerHTML = '';
        }

        const modalTitle = document.getElementById('operationModalTitle') || document.querySelector('#operationModal h3');
        if (modalTitle && modalTitle.dataset.origText) {
            modalTitle.innerHTML = modalTitle.dataset.origText;
            delete modalTitle.dataset.origText;
        }

        // Reset delete pending state
        this._pendingDelete = false;
        if (this._pendingDeleteTimer) { clearTimeout(this._pendingDeleteTimer); this._pendingDeleteTimer = null; }
    },


    toggleRecurrenceFields() {
        const isRecurrent = document.getElementById('op_is_recurrent').checked;
        document.getElementById('op_rec_options').style.display = isRecurrent ? 'flex' : 'none';
        this.onFreqChange();
        this.updateInferredType();
    },

    onFreqChange() {
        const isRecurrent = document.getElementById('op_is_recurrent').checked;
        const freq = document.getElementById('op_rec_freq').value;
        const showDays = isRecurrent && freq === 'Bi-Monthly';
        document.getElementById('op_bimonthly_days_container').style.display = showDays ? 'block' : 'none';
    },

    calculateDay2() {
        const day1 = parseInt(document.getElementById('op_rec_day_1').value);
        if (!isNaN(day1) && day1 >= 1 && day1 <= 31) {
            let day2 = day1 + 15;
            if (day2 > 30) day2 = day2 - 30;
            document.getElementById('op_rec_day_2').value = day2;
        }
    },

    applyConfigVisibility() {
        const cfg = window.app.config || {};
        
        // Dynamically add/remove Bi-Monthly option
        const selectFreq = document.getElementById('op_rec_freq');
        let optBimonthly = Array.from(selectFreq.options).find(o => o.value === 'Bi-Monthly');
        
        if (cfg.enable_bimonthly === 'true' || cfg.enable_bimonthly === true) {
            if (!optBimonthly) {
                optBimonthly = document.createElement('option');
                optBimonthly.value = 'Bi-Monthly';
                optBimonthly.textContent = window.i18n.t('opt_freq_bimonthly');
                selectFreq.insertBefore(optBimonthly, selectFreq.firstChild);
            }
        } else {
            if (optBimonthly) {
                if (selectFreq.value === 'Bi-Monthly') selectFreq.value = 'Monthly';
                optBimonthly.remove();
            }
        }
        
        if (cfg.enable_check_slips === 'true' || cfg.enable_check_slips === true) {
            document.getElementById('op_check_slip_container').style.display = 'block';
        } else {
            document.getElementById('op_check_slip_container').style.display = 'none';
        }
        
        // Des fichiers déjà joints restent accessibles même si l'option a été désactivée depuis
        if (cfg.enable_attachments === 'true' || cfg.enable_attachments === true || document.getElementById('op_attachments').value) {
            document.getElementById('op_attachments_container').style.display = 'block';
        } else {
            document.getElementById('op_attachments_container').style.display = 'none';
        }

        const aiBtn = document.getElementById('op_autocat_btn');
        if (aiBtn) {
            aiBtn.style.display = (cfg.enable_ai === 'true' || cfg.enable_ai === true) ? 'inline-block' : 'none';
        }
    },
    
    async uploadFile(input) {
        if (!input.files || input.files.length === 0) return;
        const file = input.files[0];
        
        const fd = new FormData();
        fd.append("file", file);
        
        try {
            const res = await fetch('/api/upload', { method: 'POST', body: fd });
            const data = await res.json();
            if (res.ok && data.path) {
                let current = document.getElementById('op_attachments').value;
                let paths = current ? current.split(',') : [];
                paths.push(data.path);
                const newVal = paths.join(',');
                document.getElementById('op_attachments').value = newVal;
                this.renderAttachmentsList(newVal);
            } else {
                showInlineMessage(window.i18n.t('title_error'), window.i18n.t('msg_upload_failed'));
            }
        } catch(e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_error'), window.i18n.t('msg_upload_network_error'));
        }
        input.value = '';
    },
    
    renderAttachmentsList(attachmentsStr) {
        const list = document.getElementById('op_attachments_list');
        list.innerHTML = '';
        if (!attachmentsStr) return;
        
        const paths = attachmentsStr.split(',');
        paths.forEach((p, idx) => {
            const name = p.split('/').pop().split('\\').pop();
            const div = document.createElement('div');
            div.style.display = 'flex';
            div.style.gap = '10px';
            div.style.alignItems = 'center';

            const link = document.createElement('a');
            link.href = API.fileUrl(p);
            link.textContent = name;
            link.style.cssText = 'color:var(--accent);text-decoration:none;flex:1;';

            link.addEventListener('click', (e) => {
                e.preventDefault();
                API.openFile(p);
            });

            const removeBtn = document.createElement('span');
            removeBtn.textContent = '❌';
            removeBtn.style.cssText = 'cursor:pointer;color:var(--color-expense);';
            removeBtn.onclick = () => window.FormView.removeAttachment(idx);

            div.appendChild(document.createTextNode('📄 '));
            div.appendChild(link);
            div.appendChild(removeBtn);
            list.appendChild(div);
        });
    },

    removeAttachment(idx) {
        let current = document.getElementById('op_attachments').value;
        if (!current) return;
        let paths = current.split(',');
        paths.splice(idx, 1);
        const newVal = paths.join(',');
        document.getElementById('op_attachments').value = newVal;
        this.renderAttachmentsList(newVal);
    },

    async loadAccounts() {
        try {
            this.accounts = await API.get('/api/accounts/');
            this.renderAccountsDropdowns(null, null);
        } catch (e) {
            console.error('Failed to load accounts', e);
        }
    },

    renderAccountsDropdowns(currentFrom, currentTo) {
        const renderAcc = (selectId, currentVal) => {
            const select = document.getElementById(selectId);
            if (!select) return;
            // Mobile shows a dropdown, which needs an explicit "no account" choice
            const blank = window.MobileOpForm && window.MobileOpForm.isMobile() ? '<option value="">—</option>' : '';
            select.innerHTML = blank + this.accounts
                .filter(a => !a.is_closed || a.id == currentVal)
                .map(a => `<option value="${a.id}">${window.escapeHtml(a.name)}${a.is_closed ? (window.i18n.t('acc_closed_suffix') || ' (Fermé)') : ''}</option>`).join('');
            select.value = currentVal || '';
        };
        renderAcc('op_from_account', currentFrom);
        renderAcc('op_to_account', currentTo);
    },
    
    async loadDescriptions() {
        try {
            this.descriptions = await API.get('/api/transactions/descriptions');
            const dataList = document.getElementById('descList');
            // descriptions is now a dictionary: { "Desc": {category, from_account_id, to_account_id}, ... }
            dataList.innerHTML = Object.keys(this.descriptions).map(d => `<option value="${window.escapeHtml(d)}">`).join('');
            this._initCustomDescSuggest();
        } catch (e) {
            console.error('Failed to load descriptions', e);
        }
    },

    // Firefox Android ne sait pas afficher <datalist> : on le remplace par une liste de suggestions maison.
    _useCustomDescSuggest: /Android/i.test(navigator.userAgent) && /Firefox/i.test(navigator.userAgent),

    _initCustomDescSuggest() {
        if (!this._useCustomDescSuggest) return;
        const input = document.getElementById('op_desc');
        if (!input || input._descSuggestReady) return;
        input._descSuggestReady = true;
        input.removeAttribute('list');
        const wrap = input.parentElement;
        if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
        const box = document.createElement('div');
        box.id = 'descSuggestBox';
        box.style.cssText = 'display:none; position:absolute; left:0; right:0; z-index:50; max-height:220px; overflow-y:auto; background:var(--bg-surface); border:1px solid var(--border-color); border-radius:8px; box-shadow:var(--shadow-sm); margin-top:2px;';
        input.insertAdjacentElement('afterend', box);
        input.addEventListener('blur', () => { box.style.display = 'none'; });
        input.addEventListener('keydown', (e) => { if (e.key === 'Escape') box.style.display = 'none'; });
    },

    _renderDescSuggestions() {
        const input = document.getElementById('op_desc');
        const box = document.getElementById('descSuggestBox');
        if (!input || !box) return;
        const q = input.value.trim().toLowerCase();
        const matches = q ? Object.keys(this.descriptions || {})
            .filter(d => d.toLowerCase().includes(q) && d.toLowerCase() !== q)
            .sort((x, y) => (y.toLowerCase().startsWith(q) - x.toLowerCase().startsWith(q)) || x.localeCompare(y))
            .slice(0, 8) : [];
        box.replaceChildren();
        if (!matches.length) { box.style.display = 'none'; return; }
        matches.forEach(d => {
            const item = document.createElement('div');
            item.textContent = d;
            item.style.cssText = 'padding:10px 12px; font-size:14px; color:var(--text-main); cursor:pointer; border-bottom:1px solid var(--border-color);';
            // pointerdown (et non click) : se déclenche avant le blur de l'input, qui masquerait la liste
            item.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                input.value = d;
                this._pickedDesc = d;
                box.style.display = 'none';
                this.onDescriptionInput();
            });
            box.appendChild(item);
        });
        box.style.display = 'block';
    },

    onDescriptionInput() {
        const desc = document.getElementById('op_desc').value;
        // Pas de nouvelle liste tant que le texte est celui qu'on vient de choisir (évite la réouverture
        // par d'autres entrées contenant ce texte, ou par un évènement de saisie tardif du clavier).
        if (this._useCustomDescSuggest && desc !== this._pickedDesc) this._renderDescSuggestions();
        if (this.descriptions && this.descriptions[desc]) {
            const data = this.descriptions[desc];
            
            if (data.from_account_id !== null) {
                document.getElementById('op_from_account').value = data.from_account_id;
            } else {
                document.getElementById('op_from_account').value = '';
            }
            
            if (data.to_account_id !== null) {
                document.getElementById('op_to_account').value = data.to_account_id;
            } else {
                document.getElementById('op_to_account').value = '';
            }
            
            this.updateInferredType();
            
            if (data.category) {
                document.getElementById('op_category').value = data.category;
            }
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
        const fromAcc = document.getElementById('op_from_account').value;
        const toAcc = document.getElementById('op_to_account').value;
        const isRecurrent = document.getElementById('op_is_recurrent').checked;
        const limitStr = document.getElementById('op_rec_limit').value;
        const isLimited = limitStr && parseInt(limitStr) > 0;
        const isCrossProfile = document.getElementById('op_cross_profile_toggle')?.checked;
        const targetAcc = document.getElementById('op_target_account')?.value;
        
        let type = 'neutral';
        if ((isCrossProfile && fromAcc && targetAcc) || (fromAcc && toAcc)) {
            type = 'transfer';
        } else if (!fromAcc && toAcc) {
            type = 'income';
        } else if (fromAcc && !toAcc) {
            type = (isRecurrent && !isLimited) ? 'expense_fixed' : 'expense_var';
        } else {
            type = 'neutral';
        }
        
        // Update hidden input and display badge
        document.getElementById('op_tx_type').value = type;
        document.getElementById('op_inferred_type_display').textContent = window.app.getTypeLabel(type);
        
        // Change badge color based on type
        const badge = document.getElementById('op_inferred_type_display');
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
        
        // Update recurrence limit badge
        const badgeEl = document.getElementById('op_rec_limit_badge');
        if (badgeEl) {
            if (isRecurrent) {
                badgeEl.style.display = 'inline-block';
                if (isLimited) {
                    badgeEl.setAttribute('data-i18n', 'rec_limit_limited');
                    badgeEl.textContent = window.i18n.t('rec_limit_limited') || 'Limited in time';
                    badgeEl.style.backgroundColor = 'rgba(245,158,11,0.15)';
                    badgeEl.style.color = '#f59e0b';
                    badgeEl.style.borderColor = 'rgba(245,158,11,0.25)';
                } else {
                    badgeEl.setAttribute('data-i18n', 'rec_limit_unlimited');
                    badgeEl.textContent = window.i18n.t('rec_limit_unlimited') || 'Unlimited in time';
                    badgeEl.style.backgroundColor = 'rgba(16,185,129,0.15)';
                    badgeEl.style.color = '#10b981';
                    badgeEl.style.borderColor = 'rgba(16,185,129,0.25)';
                }
            } else {
                badgeEl.style.display = 'none';
            }
        }
        
        this.renderCategories();
    },

    // ── Cross-profile transfer helpers ──────────────────────────────

    async checkCrossProfileVisibility() {
        try {
            const res = await API.get('/api/profiles/');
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
        const toggle = document.getElementById('op_cross_profile_toggle');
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

            const selectProf = document.getElementById('op_target_profile');
            if (selectProf) {
                selectProf.innerHTML = (this.profilesList || []).map(p =>
                    `<option value="${p.id}">${window.escapeHtml(p.icon || '👤')} ${window.escapeHtml(p.name)}</option>`
                ).join('');
            }
            this.onTargetProfileChange();
        } else {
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

    async onTargetProfileChange() {
        const selectProf = document.getElementById('op_target_profile');
        const targetProfileId = selectProf?.value;
        const selectAcc = document.getElementById('op_target_account');
        const warning = document.getElementById('op_cross_profile_warning');

        if (warning && selectProf && selectProf.selectedIndex >= 0) {
            const rawText = selectProf.options[selectProf.selectedIndex]?.text || '';
            const profName = rawText.replace(/^[^\w\s\u00C0-\u024F]+/u, '').trim() || rawText;
            if (profName && window.i18n && window.i18n.tp) {
                warning.textContent = window.i18n.tp('cross_profile_pending_warning', { name: profName });
            }
        }

        if (!targetProfileId || !selectAcc) return;

        try {
            const accounts = await API.get(`/api/cross-profile/${targetProfileId}/accounts`);
            selectAcc.innerHTML = (accounts || []).map(a =>
                `<option value="${a.id}">${window.escapeHtml(a.name)} (${window.escapeHtml(a.type)})</option>`
            ).join('');
        } catch(e) {
            selectAcc.innerHTML = '<option value="">-- Erreur --</option>';
            console.error('Échec chargement comptes profil distant', e);
        }
        this.updateInferredType();
    },

    async checkPendingCrossTransfers() {
        if (window.app && window.app.loadNotifications) {
            await window.app.loadNotifications();
        }
    },

    async openPendingModal() {
        try {
            const list = await API.get('/api/cross-profile/pending');
            const container = document.getElementById('pendingCrossList');
            const modal = document.getElementById('pendingCrossModal');
            if (!container || !modal) return;

            const emptyMsg = (window.i18n && window.i18n.t('cross_profile_pending_empty')) || 'Aucun virement en attente';
            const acceptTxt = (window.i18n && window.i18n.t('cross_profile_accept')) || 'Accepter';
            const rejectTxt = (window.i18n && window.i18n.t('cross_profile_reject')) || 'Refuser';

            if (!list || list.length === 0) {
                container.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:20px 0;">${emptyMsg}</div>`;
            } else {
                container.innerHTML = list.map(tx => {
                    const fmtAmt = typeof formatCurrency === 'function' ? formatCurrency(tx.amount) : `${tx.amount} €`;
                    const origSub = (tx.original_amount && tx.original_currency) ? `<div style="font-size: 11px; font-weight: 500; color: var(--accent); margin-top: 2px;">🌐 ${typeof formatCurrency === 'function' ? formatCurrency(tx.original_amount, tx.original_currency) : `${tx.original_amount} ${tx.original_currency}`}</div>` : '';
                    return `
                    <div style="background:var(--bg-base); border:1px solid var(--border-color); border-radius:10px; padding:12px; display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <div style="font-weight:700; font-size:13px; color:var(--text-main); margin-bottom:2px;">
                                ↔ ${window.escapeHtml(tx.cross_profile_label || 'Virement inter-profil')}
                            </div>
                            <div style="font-size:12px; color:var(--text-muted);">
                                ${window.escapeHtml(tx.description)} • ${tx.date_operation}
                            </div>
                            <div style="font-size:14px; font-weight:800; color:#10b981; margin-top:4px;">
                                +${fmtAmt}
                            </div>
                            ${origSub}
                        </div>
                        <div style="display:flex; gap:6px;">
                            <button class="btn btn-primary" style="padding:6px 10px; font-size:12px;" onclick="window.FormView.validatePendingTransfer('${tx.cross_profile_link_id}', 'accept')">
                                ${acceptTxt}
                            </button>
                            <button class="btn btn-secondary" style="padding:6px 10px; font-size:12px; color:#ef4444;" onclick="window.FormView.validatePendingTransfer('${tx.cross_profile_link_id}', 'reject')">
                                ${rejectTxt}
                            </button>
                        </div>
                    </div>
                `;}).join('');
            }

            modal.style.display = 'flex';
        } catch(e) {
            console.error('Échec ouverture modale virements en attente', e);
        }
    },

    async validatePendingTransfer(linkId, action) {
        try {
            const res = await API.post(`/api/cross-profile/validate/${linkId}`, { action });
            
            if (res && (res.status === 'accepted' || res.action === 'accept') && res.transaction_id) {
                const targetId = res.transaction_id;
                if (window.TimelineView) window.TimelineView._pendingHighlightTxId = targetId;
                if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = targetId;
                if (window.OverviewView) window.OverviewView._pendingHighlightTxId = targetId;
            }

            if (document.getElementById('pendingCrossModal')?.style.display === 'flex') {
                await this.openPendingModal();
            }
            if (window.app) {
                if (window.app.loadNotifications) {
                    await window.app.loadNotifications();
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
                showInlineMessage('Erreur', e.message || 'Impossible de valider le virement');
            }
        }
    },

    // La recherche de catégorie d'une opération précédente ne doit pas filtrer la suivante
    _clearCategorySearch() {
        const searchInput = document.getElementById('op_category_search');
        if (searchInput) searchInput.value = '';
    },

    renderCategories(forceCategoryName = null) {
        const currentType = document.getElementById('op_tx_type').value;
        const select = document.getElementById('op_category');
        if (!select) return;
        
        // Check for search input
        const searchInput = document.getElementById('op_category_search');
        const search = searchInput ? window.cleanStringForSearch(searchInput.value) : '';
        
        const currentVal = forceCategoryName || select.value;
        
        // Determine allowed types based on inferred type:
        // - 'income' -> only 'income'
        // - 'transfer' -> only 'transfer'
        // - 'expense_fixed' -> 'expense_fixed'
        // - 'expense_var' -> 'expense_var'
        // - 'neutral' or empty -> all types allowed
        const isStrictType = currentType && currentType !== 'neutral';
        
        // Check if currentVal is valid for currentType
        const currentCatObj = this.categories.find(c => c.name === currentVal);
        const isCurrentValValid = !isStrictType || (currentCatObj && currentCatObj.type === currentType);
        const validSelectedVal = isCurrentValValid ? currentVal : '';

        let html = '<option value="">-- Sans catégorie --</option>';
        this.categories.forEach(c => {
            if (c.is_closed && c.name !== validSelectedVal) return;
            // Strict type matching: no more `|| isSelected` bypass!
            const typeMatch = !isStrictType || c.type === currentType;
            if (typeMatch) {
                const isSelected = (c.name === validSelectedVal);
                if (!search || window.permissiveMatch(c.name, search) || isSelected) {
                    html += `<option value="${window.escapeHtml(c.name)}" ${isSelected ? 'selected' : ''}>${window.escapeHtml(c.name)}</option>`;
                }
            }
        });
        
        select.innerHTML = html;
        select.value = validSelectedVal;
    },

    showNewCatInput() {
        document.getElementById('newCatForm').style.display = 'flex';
        document.getElementById('new_cat_name').focus();
    },
    
    hideNewCatInput() {
        document.getElementById('newCatForm').style.display = 'none';
        document.getElementById('new_cat_name').value = '';
    },

    async createNewCategory() {
        const name = document.getElementById('new_cat_name').value;
        const type = document.getElementById('op_tx_type').value;
        
        if (!name) return;
        if (!type || type === 'neutral') {
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_select_accounts_first'));
            return;
        }

        try {
            const newCat = await API.post('/api/categories/', { name, type });
            await this.loadCategories();
            this.updateInferredType();
            document.getElementById('op_category').value = newCat.name;
            this.hideNewCatInput();
        } catch (e) {
            let isConflict = false;
            let msg = e.message || '';
            try {
                const parsed = JSON.parse(e.message);
                msg = parsed.detail || e.message;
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
                        const newCat = await API.post('/api/categories/', { name: suggestedName, type });
                        await this.loadCategories();
                        this.updateInferredType();
                        document.getElementById('op_category').value = newCat.name;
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
                        const newCat = await API.post('/api/categories/?force_move=true', { name, type });
                        await this.loadCategories();
                        this.updateInferredType();
                        document.getElementById('op_category').value = newCat.name;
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
        const desc = document.getElementById('op_desc').value;
        const amount = document.getElementById('op_amount').value;
        const txType = document.getElementById('op_tx_type').value;
        if (!desc) {
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_enter_desc_first'));
            return;
        }
        const btn = document.getElementById('op_autocat_btn');
        btn.disabled = true;
        btn.textContent = '⏳';
        try {
            const data = await API.post('/api/chat/autocategorize', {
                description: desc,
                amount: parseFloat(amount) || null,
                tx_type: txType
            });
            const cat = data.category;
            if (cat) {
                // Try to select existing
                const select = document.getElementById('op_category');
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
                        document.getElementById('op_category_search').value = cat;
                        this.renderCategories();
                        document.getElementById('new_cat_name').value = cat;
                        this.showNewCatInput();
                    }
                }
            } else {
                showInlineMessage(window.i18n.t('title_info') || 'Information', 'Aucune catégorie compatible suggérée par l\'IA pour cette opération.');
            }
        } catch(e) {
            let errorMsg = e.message;
            try {
                const parsed = JSON.parse(e.message);
                errorMsg = parsed.detail || e.message;
            } catch(err) {}
            showInlineMessage(window.i18n.t('title_info'), window.i18n.tp('msg_autocategorize_error', {error: errorMsg}));
        } finally {
            btn.disabled = false;
            btn.textContent = '✨ IA';
        }
    },

    async save() {
        const desc = document.getElementById('op_desc').value;
        const amount = parseFloat(document.getElementById('op_amount').value) || 0;
        const dateOp = document.getElementById('op_date').value;
        const reconDate = document.getElementById('op_recon_date').value;
        
        const type = document.getElementById('op_tx_type').value;
        const category = document.getElementById('op_category').value;
        
        const fromAcc = document.getElementById('op_from_account').value;
        const toAcc = document.getElementById('op_to_account').value;
        
        const isRecurrent = document.getElementById('op_is_recurrent').checked;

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
            check_slip_number: document.getElementById('op_check_slip').value || null,
            attachments: document.getElementById('op_attachments').value || null,
            budget_id: (() => { const v = document.getElementById('op_budget_id')?.value; return v ? parseInt(v) : null; })(),
            is_salary: (() => {
                const cb = document.getElementById('op_is_salary');
                if (cb && document.getElementById('op_is_salary_container').style.display !== 'none') {
                    return cb.checked;
                }
                return null;
            })(),
            is_skipped: this._isSkipped === true,
            original_amount: (() => {
                const box = document.getElementById('op_foreign_currency_box');
                if (box && box.style.display !== 'none') {
                    const v = parseFloat(document.getElementById('op_original_amount')?.value);
                    return isNaN(v) ? null : v;
                }
                return null;
            })(),
            original_currency: (() => {
                const box = document.getElementById('op_foreign_currency_box');
                if (box && box.style.display !== 'none') {
                    return document.getElementById('op_original_currency')?.value || null;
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
            if (isRecurrent && !document.getElementById('op_is_recurrent').disabled) {
                // Opération existante rendue récurrente : la série est créée après l'enregistrement
                const limitVal = parseInt(document.getElementById('op_rec_limit').value);
                this._newRecurrence = {
                    frequency: document.getElementById('op_rec_freq').value,
                    max_occurrences: limitVal > 0 ? limitVal : null,
                    type: type
                };
                this.executeSave(false);
            } else if (isRecurrent || (this.currentTxBase && this.currentTxBase.recurrence_id)) {
                // Show propagate modal
                const newSeriesBtn = document.getElementById('btnPropagateNewSeries');
                if (newSeriesBtn) newSeriesBtn.style.display = this.currentTxBase?.recurrence_id ? '' : 'none';
                document.getElementById('propagateConfirmModal').style.display = 'flex';
                return; // Pauses save until confirmation
            } else {
                this.executeSave(false);
            }
        } else {
            // Create Mode
            if (isRecurrent) {
                const freq = document.getElementById('op_rec_freq').value;
                const dateObj = new Date(dateOp);
                this.pendingSaveData.frequency = freq;
                this.pendingSaveData.is_monthly = (freq === 'Monthly');
                this.pendingSaveData.is_yearly = (freq === 'Yearly');
                this.pendingSaveData.is_bimonthly = (freq === 'Bi-Monthly');
                
                const limitStr = document.getElementById('op_rec_limit').value;
                if (limitStr) {
                    const limitVal = parseInt(limitStr);
                    if (!isNaN(limitVal) && limitVal > 0) {
                        this.pendingSaveData.max_occurrences = limitVal;
                    }
                }
                
                if (freq === 'Bi-Monthly') {
                    this.pendingSaveData.recurrence_day_1 = parseInt(document.getElementById('op_rec_day_1').value) || dateObj.getDate();
                    this.pendingSaveData.recurrence_day_2 = parseInt(document.getElementById('op_rec_day_2').value) || null;
                    this.pendingSaveData.day_of_month = this.pendingSaveData.recurrence_day_1;
                } else {
                    this.pendingSaveData.day_of_month = dateObj.getDate();
                }
            }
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

    confirmPropagate(propagate) {
        document.getElementById('propagateConfirmModal').style.display = 'none';
        this.executeSave(propagate);
    },

    /** L'opération quitte sa série et en démarre une nouvelle ; l'ancienne série et ses occurrences restent telles quelles. */
    confirmNewSeries() {
        document.getElementById('propagateConfirmModal').style.display = 'none';
        this.executeSave(false, { newSeries: true });
    },

    async executeSave(propagate, { newSeries = false } = {}) {
        const saveBtn = document.getElementById('op_save_btn');
        return window.withButtonLoading(saveBtn, async () => {
            try {
                let actionId = null;

                if (this.autopilotContext) {
                    const apCtx = this.autopilotContext;
                    const learnRule = document.getElementById('op_autopilot_learn_rule')?.checked ?? true;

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
                const res = await API.post('/api/bank-sync/commit-ghost', ghostPayload);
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
                const res = await API.put(`/api/transactions/${this.currentTxId}?propagate=${propagate}${newSeries ? '&new_series=true' : ''}`, this.pendingSaveData);
                actionId = res.action_id;
                await this._createRecurrenceFromEdit();

                
                // If propagating and recurrence limit changed, update template and regenerate
                if (propagate && this.currentTxBase && this.currentTxBase.recurrence_id) {
                    const limitStr = document.getElementById('op_rec_limit').value;
                    const newLimit = limitStr ? parseInt(limitStr) : null;
                    if (!isNaN(newLimit) && newLimit > 0) {
                        // Update template max_occurrences via PATCH-like PUT
                        const templates = await API.get('/api/recurrences/');
                        const tpl = templates.find(t => t.id === this.currentTxBase.recurrence_id);
                        if (tpl && tpl.max_occurrences !== newLimit) {
                            tpl.max_occurrences = newLimit;
                            await API.put(`/api/recurrences/${tpl.id}`, tpl);
                            await API.post(`/api/recurrences/generate_to_end_of_year?template_id=${tpl.id}`, {});
                        }
                    }
                }
            } else if (document.getElementById('op_cross_profile_toggle')?.checked) {
                // CROSS-PROFILE TRANSFER CREATE
                const targetProfId = document.getElementById('op_target_profile')?.value;
                const targetAccId = parseInt(document.getElementById('op_target_account')?.value);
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

                const newTx = await API.post('/api/cross-profile/transfer', payload);
                actionId = newTx.action_id;
                this._recentlyCreatedId = (newTx && newTx.id) ? newTx.id : null;
            } else {
                if (document.getElementById('op_is_recurrent').checked) {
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
                    const newTpl = await API.post('/api/recurrences/', tplData);
                    
                    const txData = { ...this.pendingSaveData, date_saisie: new Date().toISOString().split('T')[0] };
                    delete txData.frequency; delete txData.day_of_month;
                    txData.recurrence_id = newTpl.id;
                    
                    const newTx = await API.post('/api/transactions/', txData);
                    actionId = newTx.action_id;
                    if (newTx && newTx.id) createdTxId = newTx.id;
                    await API.post(`/api/recurrences/generate_to_end_of_year?template_id=${newTpl.id}`, {});
                    
                    this._recentlyCreatedId = createdTxId;
                } else {
                    const txData = { ...this.pendingSaveData, date_saisie: new Date().toISOString().split('T')[0] };
                    const newTx = await API.post('/api/transactions/', txData);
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
                const saveBtn = document.getElementById('op_save_btn');
                if (saveBtn) {
                    saveBtn.classList.add('btn-save-confirm');
                    setTimeout(() => saveBtn.classList.remove('btn-save-confirm'), 700);
                }
                if (isCreate) {
                    // Store last saved id for undo (création uniquement)
                    this.lastSavedId = savedRes;
                    const undoBtn = document.getElementById('op_undo_last_btn');
                    if (undoBtn) undoBtn.style.display = 'inline-flex';
                    // Vider les champs si l'option est activée
                    if (this.clearAfterSave) {
                        document.getElementById('op_desc').value = '';
                        document.getElementById('op_amount').value = '';
                        document.getElementById('op_category').value = '';
                        document.getElementById('op_check_slip').value = '';
                        document.getElementById('op_attachments').value = '';
                        document.getElementById('op_attachments_list').innerHTML = '';
                        const budgetSel = document.getElementById('op_budget_id');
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
            const res = await API.post(`/api/recurrences/transactions/${tx.id}/detach`);
            const msg = (window.i18n.t('form_detach_recurrence_done') || 'Opération retirée de la série « {name} »').replace('{name}', res.template_description || '');
            this.close();
            showUndoToast(msg, res.action_id);
            Promise.all([
                window.app.refreshSidebar(),
                window.app.refreshActiveView ? window.app.refreshActiveView({ highlightTxId: tx.id }) : Promise.resolve()
            ]).catch(e => console.error('[Form] Erreur refresh arrière-plan:', e));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showInlineMessage(window.i18n.t('title_error'), e.message);
        }
    },

    toggleSkipState() {
        this._isSkipped = !this._isSkipped;
        this._updateSkipBtnUI();
    },

    _updateSkipBtnUI() {
        const btn = document.getElementById('op_skip_btn');
        if (!btn) return;
        
        // Dynamic localized tooltips
        const label = window.i18n.t('form_skip_label') || "Ignorer cette échéance";
        const desc = window.i18n.t('form_skip_hint') || "Le montant sera mis à 0 € et la transaction sera rapprochée automatiquement.";
        btn.title = `${label}\n(${desc})`;

        if (this._isSkipped) {
            btn.style.background = 'rgba(99, 102, 241, 0.2)';
            btn.style.borderColor = 'var(--accent)';
            btn.style.color = 'var(--accent)';
            btn.querySelector('[data-i18n="form_skip_btn_label"]').textContent = window.i18n.t('form_skip_btn_label') + ' ✅';
        } else {
            btn.style.background = '';
            btn.style.borderColor = '';
            btn.style.color = '';
            btn.querySelector('[data-i18n="form_skip_btn_label"]').textContent = window.i18n.t('form_skip_btn_label') || 'Ignorer';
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
        const btn = document.getElementById('op_rate_refresh_btn');
        if (btn) { btn.disabled = true; btn.textContent = '⏳...'; }
        try {
            const res = await API.post('/api/config/exchange-rates/fetch-online', {});
            await this.convertForeignAmount(false);
            showToast(window.i18n.tp('toast_rates_updated', { count: res.updated || 1 }) || 'Taux de change actualisés', 'success');
        } catch (e) {
            console.error('Error fetching rate online', e);
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = window.i18n.t('op_btn_refresh_rate') || '🔄 Actualiser le taux'; }
        }
    },

    onCustomRateInput() {
        const origAmount = parseFloat(document.getElementById('op_original_amount')?.value);
        const customRate = parseFloat(document.getElementById('op_custom_rate')?.value);
        if (isNaN(origAmount) || isNaN(customRate) || customRate <= 0) return;

        document.getElementById('op_amount').value = (origAmount * customRate).toFixed(2);
    },

    async convertForeignAmount(autoFetch = false) {
        const origCurr = document.getElementById('op_original_currency')?.value || 'USD';
        
        // Get target currency
        let targetCurr = window.appBaseCurrency || 'EUR';
        const fromAccId = document.getElementById('op_from_account')?.value;
        if (fromAccId) {
            const acc = this.accounts.find(a => a.id == fromAccId);
            if (acc && acc.currency) targetCurr = acc.currency;
        }

        const labelFrom = document.getElementById('op_rate_custom_label');
        const labelTo = document.getElementById('op_rate_target_label');
        if (labelFrom) labelFrom.textContent = `1 ${origCurr} =`;
        if (labelTo) labelTo.textContent = targetCurr;

        if (origCurr === targetCurr) {
            document.getElementById('op_custom_rate').value = '1.0000';
            const origAmount = parseFloat(document.getElementById('op_original_amount')?.value);
            if (!isNaN(origAmount)) document.getElementById('op_amount').value = origAmount.toFixed(2);
            document.getElementById('op_rate_info_text').textContent = 'Même devise';
            return;
        }

        try {
            let rates = await API.get('/api/config/exchange-rates');
            let rateObj = rates.find(r => r.from_currency === origCurr && r.to_currency === targetCurr);

            if (!rateObj && autoFetch) {
                try {
                    await API.post('/api/config/exchange-rates/fetch-online', {});
                    rates = await API.get('/api/config/exchange-rates');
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
                    const pad = n => n < 10 ? '0'+n : n;
                    updatedAtStr = `${pad(d.getDate())}/${pad(d.getMonth()+1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
                }
            } else {
                const revRateObj = rates.find(r => r.from_currency === targetCurr && r.to_currency === origCurr);
                if (revRateObj && revRateObj.rate) {
                    effectiveRate = 1.0 / revRateObj.rate;
                }
            }

            if (effectiveRate) {
                const customRateInput = document.getElementById('op_custom_rate');
                // Fill custom rate input if empty or auto-updating
                customRateInput.value = effectiveRate.toFixed(4);
                
                const infoEl = document.getElementById('op_rate_info_text');
                if (infoEl) {
                    infoEl.textContent = updatedAtStr ? `Taux officiel (MàJ : ${updatedAtStr})` : 'Taux local';
                }

                const origAmount = parseFloat(document.getElementById('op_original_amount')?.value);
                if (!isNaN(origAmount)) {
                    document.getElementById('op_amount').value = (origAmount * effectiveRate).toFixed(2);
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
        const clearAfterSave = document.getElementById('op_clear_after_save_container');
        const skipBtn = document.getElementById('op_skip_btn');
        const undoBtn = document.getElementById('op_undo_last_btn');
        const toggleBtn = document.getElementById('op_autopilot_toggle_btn');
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
                const learnCb = document.getElementById('op_autopilot_learn_rule');
                if (learnCb) learnCb.checked = true;
                if (window.GatewayHint) {
                    window.GatewayHint.apply(this.currentTxBase?.raw_description, learnCb,
                        document.getElementById('op_autopilot_learn_card'), document.getElementById('op_autopilot_gateway_note'));
                }
            }
            if (linkContainer) {
                linkContainer.style.display = 'block';
                const linkPanel = document.getElementById('op_link_panel');
                if (linkPanel) linkPanel.style.display = 'none';
                const confirmBox = document.getElementById('op_link_confirm_box');
                if (confirmBox) confirmBox.style.display = 'none';
                const searchInput = document.getElementById('op_link_search_input');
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
                const searchInput = document.getElementById('op_link_search_input');
                if (searchInput) searchInput.focus();
            }, 100);
        } else {
            if (toggleIcon) toggleIcon.textContent = '🔍';
            if (toggleText) toggleText.textContent = window.i18n ? (window.i18n.t('op_btn_find_existing') || 'Rechercher en base') : 'Rechercher en base';
            this.cancelLinkSelection();
        }
    },

    _linkSearchDebounce: null,
    onLinkSearchInput() {
        if (this._linkSearchDebounce) clearTimeout(this._linkSearchDebounce);
        this._linkSearchDebounce = setTimeout(() => {
            this.searchLinkCandidates();
        }, 250);
    },

    async searchLinkCandidates() {
        const resultsEl = document.getElementById('op_link_results');
        if (!resultsEl) return;
        resultsEl.innerHTML = `<div style="text-align: center; padding: 12px; color: var(--text-muted); font-size: 11.5px;">Chargement des opérations non pointées...</div>`;

        const query = document.getElementById('op_link_search_input')?.value?.trim() || '';
        const fromAcc = document.getElementById('op_from_account')?.value || this.currentTxBase?.from_account_id;

        try {
            // Opération connue : le serveur trie par proximité de date et donne le montant prévu des prévisions
            // qui portent déjà une ligne de la banque (elles affichent sinon le montant de cette ligne)
            const sourceTxId = this.autopilotContext?.txId || this.currentTxId;
            let candidates;
            if (sourceTxId) {
                let url = `/api/autopilot/link-candidates/${sourceTxId}`;
                if (query) url += `?search=${encodeURIComponent(query)}`;
                candidates = await API.get(url) || [];
            } else {
                let url = `/api/transactions/?limit=100&unreconciled_only=true&order=asc`;
                if (fromAcc) url += `&account_id=${fromAcc}`;
                if (query) url += `&search=${encodeURIComponent(query)}`;
                candidates = (await API.get(url) || []).filter(tx => !tx.is_skipped);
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
                            <div style="font-weight: 600; font-size: 12px; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${window.escapeHtml ? window.escapeHtml(c.description) : c.description}</div>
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

    selectLinkCandidate(targetTx) {
        this._selectedLinkTarget = targetTx;
        const confirmBox = document.getElementById('op_link_confirm_box');
        const confirmDesc = document.getElementById('op_link_confirm_desc');
        if (!confirmBox || !confirmDesc) return;

        const currentDesc = document.getElementById('op_desc')?.value || this.currentTxBase?.description || 'Écriture courante';
        const currentAmt = document.getElementById('op_amount')?.value || this.currentTxBase?.amount || 0;
        const targetAmt = Number(targetTx.amount || 0).toFixed(2);

        confirmDesc.innerHTML = `
            Fusionner l'écriture bancaire <strong>« ${window.escapeHtml ? window.escapeHtml(currentDesc) : currentDesc} »</strong> (${currentAmt} €) 
            avec la prévision <strong>« ${window.escapeHtml ? window.escapeHtml(targetTx.description) : targetTx.description} »</strong> (${targetAmt} €).<br>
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
        const btn = document.getElementById('op_link_confirm_btn');
        const origText = btn ? btn.innerHTML : '🔗 Confirmer la liaison';
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Liaison en cours...';
        }

        const targetId = this._selectedLinkTarget.id;
        const adjustAmount = document.getElementById('op_link_adjust_amount')?.checked ?? true;
        const learnRule = document.getElementById('op_autopilot_learn_rule')?.checked ?? true;
        const currentAmt = parseFloat(document.getElementById('op_amount')?.value);

        try {
            let res;
            if (this.autopilotContext?.decisionId) {
                res = await API.post(`/api/autopilot/decisions/${this.autopilotContext.decisionId}/link`, {
                    target_forecast_id: targetId,
                    adjust_amount: adjustAmount,
                    learn_rule: learnRule,
                    amount: adjustAmount ? (isNaN(currentAmt) ? null : currentAmt) : this._selectedLinkTarget.amount
                });
            } else if (this.autopilotContext?.isReview && this.autopilotContext?.txId) {
                res = await API.post(`/api/autopilot/review/${this.autopilotContext.txId}/link`, {
                    target_forecast_id: targetId,
                    adjust_amount: adjustAmount,
                    learn_rule: learnRule,
                    amount: adjustAmount ? (isNaN(currentAmt) ? null : currentAmt) : this._selectedLinkTarget.amount
                });
            } else if (this.currentTxId) {
                res = await API.post(`/api/autopilot/review/${this.currentTxId}/link`, {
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
            showToast(e.message || (window.i18n ? window.i18n.t('autopilot_toast_link_error') : 'Erreur lors de la liaison'), 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origText;
            }
        }
    }
};

