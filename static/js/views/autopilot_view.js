// static/js/views/autopilot_view.js — Centre de Contrôle Auto-Pilote (Étape 6)
// Dashboard temps-réel, Decision Feed avec rollback sémantique, curseur de tolérance et atelier de règles.

Object.assign(window.AutopilotView, {
    _decisions: [],
    _totalDecisions: null,
    _batches: null,
    _feedQuery: { page: 0, filter: '', showUndone: true },
    _pageSize: 25,
    _feedRequest: 0,
    _reviewRequest: 0,
    _autoRefreshTimer: null,

    _icons: {
        link: window.Icon('link', 14),
    },

    async loadReviewQueue() {
        const container = document.getElementById('apReviewListContainer');
        if (!container) return;

        const request = ++this._reviewRequest;
        try {
            const res = await API.get('/api/autopilot/review-queue');
            if (!container.isConnected || request !== this._reviewRequest) return;
            this._reviewQueue = Array.isArray(res) ? res : (res && res.items ? res.items : []);
            window.app.mountedScreen.updateReview(this._reviewQueue);
            this.updateSummaryPills();
            // L'IA complète des opérations en arrière-plan : la liste se met à jour d'elle-même pendant ce temps
            clearTimeout(this._aiPendingTimer);
            if (this._reviewQueue.some(i => i.ai_pending)) {
                this._aiPendingTimer = setTimeout(() => this.loadReviewQueue(), 4000);
            }
        } catch (e) {
            console.warn('[AutopilotView] Erreur chargement file de revue:', e);
            if (container.isConnected && request === this._reviewRequest) window.app.mountedScreen.updateReview([], true);
        }
    },

    async validateReviewItem(txId) {
        try {
            await API.post(`/api/autopilot/review/${txId}/validate?force_keep_current=true`, {});
            showToast(window.i18n ? (window.i18n.t('autopilot_review_validated') || 'Opération confirmée avec succès') : 'Opération confirmée avec succès', 'success');
            await this.refresh();
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_validate_error') : 'Erreur lors de la validation', 'error');
        }
    },

    promptInlineLinkConfirm(btn, txId, forecastId) {
        const parent = btn.closest('.candidate-forecast-btn-wrap') || btn.closest('.candidate-forecast-action') || btn.parentElement;
        if (!parent) return;
        if (!parent._origHtml) {
            parent._origHtml = parent.innerHTML;
        }
        const promptText = window.i18n ? (window.i18n.t('autopilot_review_prompt_link_q') || 'Lier à la prévision ?') : 'Lier à la prévision ?';
        parent.innerHTML = `
            <div style="display: inline-flex; align-items: center; justify-content: center; gap: 5px; background: rgba(16, 185, 129, 0.12); padding: 2px 7px; border-radius: 6px; border: 1px solid rgba(16, 185, 129, 0.3); flex-shrink: 0; white-space: nowrap;" onclick="event.stopPropagation();">
                <span style="font-size: 12px; font-weight: 600; color: #10b981; white-space: nowrap;">${promptText}</span>
                <button type="button" class="btn btn-success btn-sm" style="font-size: 12px; font-weight: 700; padding: 2px 7px; background: #10b981; color: white; border: none; border-radius: 4px; cursor: pointer; line-height: 1.2; white-space: nowrap;" onclick="event.stopPropagation(); window.AutopilotView.linkReviewItem(${txId}, ${forecastId}, this)">${window.i18n.t('autopilot_review_btn_link_confirm')}</button>
                <button type="button" class="btn btn-secondary btn-sm" style="font-size: 12px; padding: 2px 6px; border-radius: 4px; cursor: pointer; line-height: 1.2; white-space: nowrap;" onclick="event.stopPropagation(); window.AutopilotView.cancelInlineLinkConfirm(this)">✕</button>
            </div>
        `;
    },

    cancelInlineLinkConfirm(btn) {
        const container = btn.closest('.candidate-forecast-btn-wrap') || btn.closest('.candidate-forecast-action') || btn.parentElement?.parentElement;
        if (container && container._origHtml) {
            container.innerHTML = container._origHtml;
            delete container._origHtml;
        }
    },

    async linkReviewItem(txId, targetForecastId, btn) {
        try {
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '...';
            }
            const res = await API.post(`/api/autopilot/review/${txId}/link`, {
                target_forecast_id: targetForecastId,
                learn_rule: true
            });
            this.closeOverrideModal();
            showToast(res.message || (window.i18n ? window.i18n.t('autopilot_toast_link_success') : 'Opération liée à la prévision avec succès'), 'success');
            await this.refresh();
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_link_error') : 'Erreur lors de la liaison avec la prévision', 'error');
            if (btn) {
                btn.disabled = false;
                const linkBtnText = window.i18n ? (window.i18n.t('autopilot_review_btn_link_short') || 'Lier') : 'Lier';
                btn.innerHTML = `${this._icons.link} <span>${linkBtnText}</span>`;
            }
        }
    },

    async loadDecisions() {
        const feed = document.getElementById('apDecisionsFeed');
        if (!feed) return;

        const request = ++this._feedRequest;
        try {
            const params = window.OmniBankReact.decisionParams(this._feedQuery, this._pageSize);
            const [res, points] = await Promise.all([
                API.get(`/api/autopilot/decisions?${params.toString()}`),
                API.get('/api/autopilot/restore-points').catch(() => [])
            ]);
            if (!feed.isConnected || request !== this._feedRequest) return;
            this._restorePoints = points || [];
            this._decisions = res.items || [];
            this._totalDecisions = res.total || 0;
            this._batches = window.OmniBankReact.decisionBatches(this._decisions, this._restorePoints,
                item => window.OmniBankReact.decisionRow(item, window.i18n.currentLang, key => window.i18n.t(key), formatCurrency));
            this.updateFeedControls();
        } catch (e) {
            if (!feed.isConnected || request !== this._feedRequest) return;
            this._batches = 'failed';
            this.updateFeedControls();
        }
    },

    inspectDecisionEntity(decisionId) {
        const d = this._decisions.find(x => x.id === decisionId);
        if (!d) return;

        const snap = d.details || {};
        const entityType = d.entity_type;
        const decisionType = d.decision_type;

        if (entityType === 'transaction' || decisionType === 'reconciliation' || decisionType === 'new_entry' || decisionType === 'transfer_link') {
            const txId = d.entity_id || snap.created_tx_id || snap.matched_db_id || (snap.bank_tx && snap.bank_tx.matched_db_id);
            if (!txId) {
                showToast(window.i18n.t('autopilot_inspect_tx_not_found') || 'Identifiant de transaction introuvable.', 'warning');
                return;
            }
            if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = txId;
            if (window.TimelineView) window.TimelineView._pendingHighlightTxId = txId;
            if (window.OverviewView) window.OverviewView._pendingHighlightTxId = txId;
            if (window.app && typeof window.app.loadView === 'function') {
                window.app.loadView('all_operations');
            }
        } else if (entityType === 'budget' || (decisionType && decisionType.startsWith('budget_'))) {
            const budgetId = d.entity_id || snap.budget_id || snap.target_budget_id;
            const budgetName = snap.budget_name || snap.target_budget_name || d.label;
            if (window.BudgetsView) {
                window.BudgetsView._pendingHighlightId = budgetId;
                window.BudgetsView._pendingHighlightName = budgetName;
            }
            if (window.app && typeof window.app.loadView === 'function') {
                window.app.loadView('budgets');
            }
        } else if (entityType === 'recurrence' || entityType === 'recurrence_template' || (decisionType && decisionType.startsWith('recurrence_'))) {
            const templateId = d.entity_id || snap.template_id;
            if (window.RecurrenceView) {
                window.RecurrenceView._pendingHighlightTemplateId = templateId;
            }
            if (window.app && typeof window.app.loadView === 'function') {
                window.app.loadView('recurrences');
                setTimeout(() => {
                    if (window.RecurrenceView && typeof window.RecurrenceView.scrollToAndHighlightTemplate === 'function') {
                        window.RecurrenceView.scrollToAndHighlightTemplate(templateId);
                    }
                }, 250);
            }
        } else {
            showToast(window.i18n.t('autopilot_inspect_unknown') || 'Type d\'élément non navigable directement.', 'info');
        }
    },

    feedProps() {
        return {
            query: this._feedQuery, pageSize: this._pageSize, total: this._totalDecisions,
            batches: this._batches, lang: window.i18n.currentLang, t: key => window.i18n.t(key),
            restore: id => this.openRestoreDialog(id),
            rollback: (id, button) => this.rollbackCycle(id, button),
            runDecision: (command, id) => this[command](id),
            openTransaction: id => {
                if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = id;
                window.app.loadView('all_operations');
            },
            change: query => {
                this._feedQuery = query;
                this.updateFeedControls();
                this.loadDecisions();
            },
        };
    },

    updateFeedControls() {
        window.app.mountedScreen?.updateFeed?.(this.feedProps());
    },

    async rollbackDecision(decisionId, btn) {
        const title = window.i18n ? window.i18n.t('title_confirmation') : 'Confirmation';
        const msg = window.i18n ? window.i18n.t('autopilot_confirm_rollback_decision') : 'Confirmer l\'annulation de cette décision ?';
        if (await showInlineConfirm(title, msg)) {
            try {
                const res = await API.post(`/api/autopilot/decisions/${decisionId}/rollback`, {});
                // Une opération acceptée revient dans « Opérations à vérifier » pour y être corrigée ; une liaison
                // défaite y envoie la ligne de la banque qu'elle libère
                const line = res.line_to_review;
                const doneMsg = line
                    ? window.i18n.t('autopilot_toast_line_to_review')
                        .replace('{desc}', line.description || '').replace('{amount}', formatCurrency(line.income ? line.amount : -line.amount))
                    : res.sent_to_review
                        ? window.i18n.t('autopilot_toast_sent_to_review')
                        : (res.message || (window.i18n ? window.i18n.t('autopilot_toast_decision_undone') : 'Décision annulée'));
                showToast(doneMsg, 'success', line ? 6000 : undefined);
                await this.refresh();
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_rollback_error') : 'Échec de l\'annulation', 'error');
            }
        }
    },

    async unlinkManualForecast(decisionId, btn) {
        const title = window.i18n ? window.i18n.t('title_confirmation') : 'Confirmation';
        const msg = window.i18n ? (window.i18n.t('autopilot_confirm_unlink_forecast') || 'Délier cette opération et rétablir l\'écriture d\'origine ?') : 'Délier cette opération et rétablir l\'écriture d\'origine ?';
        if (await showInlineConfirm(title, msg)) {
            try {
                const res = await API.post(`/api/autopilot/decisions/${decisionId}/unlink-forecast`, {});
                showToast(res.message || (window.i18n ? window.i18n.t('autopilot_toast_decision_undone') : 'Opération déliée et écriture d\'origine rétablie'), 'success');
                await this.refresh();
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_rollback_error') : 'Échec du déliement de l\'opération', 'error');
            }
        }
    },

    async unpointDecision(decisionId, btn) {
        const title = window.i18n ? window.i18n.t('title_confirmation') : 'Confirmation';
        const msg = window.i18n ? window.i18n.t('autopilot_confirm_unpoint') : 'Dépointer cette transaction et rétablir la prévision ?';
        if (await showInlineConfirm(title, msg)) {
            try {
                const res = await API.post(`/api/autopilot/decisions/${decisionId}/unpoint`, {});
                showToast(res.message || (window.i18n ? window.i18n.t('autopilot_toast_unpoint_success') : 'Transaction dépointée'), 'success');
                await this.refresh();
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_unpoint_error') : 'Échec du dépointage', 'error');
            }
        }
    },

    async rollbackCycle(batchId, btn) {
        const title = window.i18n ? window.i18n.t('title_confirmation') : 'Confirmation';
        const msg = window.i18n ? (window.i18n.t('autopilot_confirm_rollback_batch') || "Annuler l'intégralité du lot {batchId} et le renvoyer dans le Sas d'attente ?").replace('{batchId}', batchId.substring(0, 8)) : `Annuler l'intégralité du lot ${batchId.substring(0, 8)} et le renvoyer dans le Sas d'attente ?`;
        if (await showInlineConfirm(title, msg)) {
            try {
                const res = await API.post(`/api/autopilot/rollback-cycle/${batchId}`, {});
                showToast(res.message || (window.i18n ? window.i18n.t('autopilot_toast_batch_rollback_success') : 'Lot annulé et renvoyé dans le Sas'), 'success');
                await this.refresh();
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_batch_rollback_error') : 'Échec du rollback de lot', 'error');
            }
        }
    },

    async openRestoreDialog(preselectId = null) {
        const screenAtOpen = window.app.mountedScreen;
        let points = this._restorePoints;
        try {
            points = await API.get('/api/autopilot/restore-points');
            this._restorePoints = points;
        } catch (e) { /* liste déjà chargée */ }
        if (window.app.mountedScreen !== screenAtOpen) return;
        const title = window.i18n.t('autopilot_restore_title');
        if (!points || points.length === 0) {
            await showInlineMessage(title, window.i18n.t('autopilot_restore_none'));
            return;
        }
        const container = document.createElement('div');
        const selected = { pointId: preselectId || points[0].id, replay: true };
        let choice = selected;
        const screen = window.OmniBankReact.mountRestoreOptions(container, {
            points, selected, change: next => { choice = next; },
            t: key => window.i18n.t(key), tp: (key, params) => window.i18n.tp(key, params),
        });
        try {
            if (!(await showInlineConfirm(title, container))) return;
        } finally {
            screen.unmount();
        }
        const { pointId, replay } = choice;
        try {
            const res = await API.post(`/api/autopilot/restore-points/${encodeURIComponent(pointId)}/restore`, { replay });
            const when = res.restored_at ? new Date(res.restored_at).toLocaleString() : '';
            const msg = res.replayed
                ? window.i18n.tp('autopilot_restore_done_replay', { date: when, count: res.replayed.lines })
                : window.i18n.tp('autopilot_restore_done', { date: when });
            sessionStorage.setItem('omnibank_restore_notice', msg);
            window.location.reload();
        } catch (e) {
            showToast(window.i18n.t('autopilot_restore_error'), 'error');
        }
    },

    async editDecision(decisionId) {
        const d = (this._decisions || []).find(x => x.id === decisionId);
        let txId = d ? d.entity_id : null;
        if (!txId && d && d.details) {
            txId = d.details.created_tx_id || d.details.matched_db_id || (d.details.bank_tx && d.details.bank_tx.matched_db_id);
        }

        if (txId && window.FormView) {
            try {
                const tx = await API.get(`/api/transactions/${txId}`);
                if (tx) {
                    await window.FormView.openEdit(tx, {
                        autopilotContext: {
                            decisionId: decisionId,
                            batchId: d?.batch_id,
                            label: d?.label,
                            category: d?.category
                        }
                    });
                    return;
                }
            } catch (e) {
                console.warn('[AutopilotView] Erreur chargement transaction unifiée:', e);
            }
        }

        // Fallback historique si transaction introuvable
        const label = d?.label || '';
        const category = d?.category || '';
        const amount = parseFloat(d?.amount) || 0;
        this.openOverrideModal(decisionId, label, category, amount);
    },

    async openOverrideModal(decisionId, label, category, amount) {
        const modal = document.getElementById('apOverrideModal');
        if (!modal) return;

        const modeInput = document.getElementById('overrideMode');
        const txIdInput = document.getElementById('overrideTxId');
        const decIdInput = document.getElementById('overrideDecisionId');
        const tfInput = document.getElementById('overrideTargetForecastId');
        if (modeInput) modeInput.value = 'decision';
        if (decIdInput) decIdInput.value = decisionId;
        if (txIdInput) txIdInput.value = '';
        if (tfInput) tfInput.value = '';

        const candContainer = document.getElementById('overrideCandidateForecastsContainer');
        if (candContainer) {
            candContainer.style.display = 'none';
            candContainer.innerHTML = '';
        }

        const titleEl = modal.querySelector('.ap-override-title');
        const subTitleEl = modal.querySelector('.ap-override-subtitle');
        if (titleEl) titleEl.textContent = window.i18n ? (window.i18n.t('autopilot_override_modal_title') || 'Corriger la décision Auto-Pilote') : 'Corriger la décision Auto-Pilote';
        if (subTitleEl) subTitleEl.textContent = window.i18n ? (window.i18n.t('autopilot_override_modal_subtitle') || 'Ajustez le libellé, la catégorie ou le montant retenus par le moteur') : 'Ajustez le libellé, la catégorie ou le montant retenus par le moteur';

        document.getElementById('overrideDescription').value = label || '';
        document.getElementById('overrideAmount').value = Math.abs(amount || 0);
        
        const checkEl = document.getElementById('overrideLearnRule');
        if (checkEl) checkEl.checked = true;
        if (window.GatewayHint) {
            window.GatewayHint.apply(((this._decisions || []).find(x => x.id === Number(decisionId)) || {}).raw_label, checkEl,
                document.getElementById('overrideLearnCard'), document.getElementById('overrideGatewayNote'));
        }

        // Ensure categories list is loaded for CategoryPicker
        if (!window.app?.categoriesList || window.app.categoriesList.length === 0) {
            try {
                window.app = window.app || {};
                window.app.categoriesList = await API.get('/api/categories/');
            } catch (e) {
                window.app.categoriesList = [];
            }
        }

        // Determine direction and allowed types
        let isDebit = (amount < 0);
        if (window.CategoryPicker && typeof window.CategoryPicker._findCategory === 'function') {
            const catObj = window.CategoryPicker._findCategory(category);
            if (catObj) {
                if (catObj.type === 'expense_var' || catObj.type === 'expense_fixed') isDebit = true;
                else if (catObj.type === 'income') isDebit = false;
            }
        }
        this._currentOverrideTxType = isDebit ? 'expense_var' : 'income';
        const allowedTypes = isDebit ? ['expense_var', 'expense_fixed'] : ['income'];
        const direction = isDebit ? 'debit' : 'credit';

        // Render CategoryPicker trigger into container
        const catContainer = document.getElementById('overrideCategoryContainer');
        if (catContainer && window.CategoryPicker) {
            catContainer.innerHTML = window.CategoryPicker.renderTriggerHtml({
                id: 'overrideCategory',
                value: category || '',
                allowedTypes: allowedTypes,
                direction: direction,
                inputClass: 'input-styled',
                placeholder: window.i18n ? (window.i18n.t('cat_picker_select') || '-- Catégorie --') : '-- Catégorie --'
            });
            window.CategoryPicker.setValue('overrideCategory', category || '', false);
        } else if (catContainer) {
            catContainer.innerHTML = `
                <input type="text" id="overrideCategory" class="input-styled" value="${escapeHtml(category || '')}" placeholder="${window.i18n ? window.i18n.t('autopilot_override_category_placeholder') : 'Catégorie'}">
            `;
        }

        modal.style.display = 'flex';

        const aiBtn = document.getElementById('btnOverrideAiClassify');
        const isAiActive = Boolean(window.app?.config?.enable_ai === 'true' || window.app?.config?.enable_ai === true);
        if (aiBtn) {
            aiBtn.title = isAiActive
                ? (window.i18n ? (window.i18n.t('smart_label_ai_suggest_cat_tooltip') || 'Suggérer la catégorie avec l\'IA') : 'Suggérer la catégorie avec l\'IA')
                : (window.i18n ? (window.i18n.t('smart_label_auto_classify_tooltip') || 'Suggérer la catégorie automatiquement') : 'Suggérer la catégorie automatiquement');
        }

        // Keyboard handler (Escape to close)
        if (this._overrideEscHandler) {
            window.removeEventListener('keydown', this._overrideEscHandler);
        }
        this._overrideEscHandler = (e) => {
            const catPop = document.getElementById('categoryPickerPopover');
            if (catPop && catPop.style.display !== 'none') {
                return;
            }
            if (e.key === 'Escape') {
                this.closeOverrideModal();
            }
        };
        window.addEventListener('keydown', this._overrideEscHandler);

        // Autofocus and select description
        setTimeout(() => {
            const input = document.getElementById('overrideDescription');
            if (input) {
                input.focus();
                input.select();
            }
        }, 50);
    },

    onCandidateCardClick(cardEl) {
        if (!cardEl) return;
        const forecastId = parseInt(cardEl.dataset.forecastId, 10);
        const desc = cardEl.dataset.desc || '';
        const cat = cardEl.dataset.cat || '';
        const amount = parseFloat(cardEl.dataset.amount) || 0;
        this.selectCandidateForecastForOverride(forecastId, desc, cat, amount, cardEl);
    },

    selectCandidateForecastForOverride(forecastId, desc, cat, amount, cardEl) {
        const tfInput = document.getElementById('overrideTargetForecastId');
        if (tfInput) tfInput.value = forecastId;
        const descInput = document.getElementById('overrideDescription');
        if (descInput) descInput.value = desc;
        if (cat && window.CategoryPicker) {
            window.CategoryPicker.setValue('overrideCategory', cat, true);
        }

        const allCards = document.querySelectorAll('.candidate-forecast-card');
        allCards.forEach(c => {
            c.style.borderColor = 'var(--border-color)';
            c.style.background = 'var(--bg-surface)';
        });
        if (cardEl) {
            cardEl.style.borderColor = 'var(--accent)';
            cardEl.style.background = 'rgba(99, 102, 241, 0.08)';
        }

        showToast(window.i18n ? window.i18n.t('autopilot_toast_forecast_selected').replace('{desc}', desc) : `Prévision '${desc}' sélectionnée pour fusion (cliquez sur "🔗 Lier" ou "Enregistrer")`, 'info');
    },

    async openReviewModal(txId, label, category, amount) {
        if (txId && window.FormView) {
            try {
                const tx = await API.get(`/api/transactions/${txId}`);
                if (tx) {
                    await window.FormView.openEdit(tx, {
                        autopilotContext: {
                            txId: txId,
                            isReview: true,
                            label: label || tx.description,
                            category: category !== undefined ? category : tx.category
                        }
                    });
                    return;
                }
            } catch (e) {
                console.warn('[AutopilotView] Erreur ouverture FormView pour revue:', e);
            }
        }

        if (!this._reviewQueue || this._reviewQueue.length === 0) {
            try {
                this._reviewQueue = await API.get('/api/autopilot/review-queue') || [];
            } catch (e) {
                // ignore
            }
        }
        let item = (this._reviewQueue || []).find(x => x.id === txId);
        if (!item && (!label || category === undefined || amount === undefined)) {
            try {
                const res = await API.get(`/api/transactions/${txId}`);
                if (res) {
                    item = {
                        id: res.id,
                        description: res.description,
                        category: res.category,
                        amount: res.amount,
                        type: res.type
                    };
                }
            } catch (e) {
                console.warn('[AutopilotView] Impossible de charger transaction:', e);
            }
        }

        const modal = document.getElementById('apOverrideModal');
        if (!modal) return;

        const modeInput = document.getElementById('overrideMode');
        const txIdInput = document.getElementById('overrideTxId');
        const decIdInput = document.getElementById('overrideDecisionId');
        const tfInput = document.getElementById('overrideTargetForecastId');
        if (modeInput) modeInput.value = 'review';
        if (txIdInput) txIdInput.value = txId;
        if (decIdInput) decIdInput.value = '';
        if (tfInput) tfInput.value = '';

        // Render candidate forecasts if available
        const candContainer = document.getElementById('overrideCandidateForecastsContainer');
        if (candContainer) {
            if (item && item.candidate_forecasts && item.candidate_forecasts.length > 0) {
                candContainer.style.display = 'block';
                candContainer.innerHTML = `
                    <div style="background: rgba(99,102,241,0.06); border: 1px solid rgba(99,102,241,0.25); border-radius: 10px; padding: 12px 14px; margin-bottom: 14px;">
                        <div style="font-size: 12px; font-weight: 700; color: var(--accent); margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                            <span style="display: inline-flex; align-items: center; color: var(--accent);">${this._icons.link}</span> <span data-i18n="autopilot_override_forecast_candidates_title">${window.i18n ? window.i18n.t('autopilot_override_forecast_candidates_title') : 'Prévision(s) récurrente(s) suggérée(s) pour fusion :'}</span>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 8px;">
                            ${item.candidate_forecasts.map(cf => `
                                <div class="candidate-forecast-card" data-forecast-id="${cf.id}" data-desc="${escapeHtml(cf.description)}" data-cat="${escapeHtml(cf.category || '')}" data-amount="${cf.amount}" style="padding: 10px 14px; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 8px; display: flex; justify-content: space-between; align-items: center; cursor: pointer; transition: all 0.15s ease; gap: 14px;" onclick="window.AutopilotView.onCandidateCardClick(this)" title="${window.i18n ? window.i18n.t('autopilot_override_forecast_select_title') : 'Sélectionner pour fusionner avec cette prévision'}">
                                    <div style="flex: 1; min-width: 0;">
                                        <div style="font-weight: 600; font-size: 13px; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(cf.description)}</div>
                                        <div style="font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px;">${window.i18n ? window.i18n.t('autopilot_override_forecast_candidate_due').replace('{date}', cf.date_operation || cf.date || '—').replace('{category}', escapeHtml(cf.category || '—')) : `Prévu le ${cf.date_operation || cf.date || '—'} • Catégorie : ${escapeHtml(cf.category || '—')}`}</div>
                                    </div>
                                    <div class="candidate-forecast-action" style="display: flex; align-items: center; gap: 10px; flex-shrink: 0;">
                                        <span class="privacy-blur" style="font-weight: 700; font-size: 13px; color: var(--accent); white-space: nowrap;">${Number(cf.amount).toFixed(2)} €</span>
                                        <span class="candidate-forecast-btn-wrap" style="display: inline-flex; align-items: center;">
                                            <button type="button" class="btn btn-primary btn-sm" style="font-size: 12px; font-weight: 700; padding: 5px 12px; display: inline-flex; align-items: center; gap: 4px; background: var(--accent); color: white; border: none; border-radius: 6px; cursor: pointer;" onclick="event.stopPropagation(); window.AutopilotView.promptInlineLinkConfirm(this, ${txId}, ${cf.id})">
                                                ${this._icons.link} <span>Lier</span>
                                            </button>
                                        </span>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            } else {
                candContainer.style.display = 'none';
                candContainer.innerHTML = '';
            }
        }

        const finalLabel = label || (item ? item.description : '');
        const finalCategory = category !== undefined ? category : (item ? item.category : '');
        const finalAmount = amount !== undefined ? amount : (item ? item.amount : 0);

        document.getElementById('overrideDescription').value = finalLabel || '';
        document.getElementById('overrideAmount').value = Math.abs(finalAmount || 0);

        const checkEl = document.getElementById('overrideLearnRule');
        if (checkEl) checkEl.checked = true;
        if (window.GatewayHint) {
            window.GatewayHint.apply(item ? item.raw_description : '', checkEl,
                document.getElementById('overrideLearnCard'), document.getElementById('overrideGatewayNote'));
        }

        // Update modal title for review
        const titleEl = modal.querySelector('.ap-override-title');
        const subTitleEl = modal.querySelector('.ap-override-subtitle');
        if (titleEl) titleEl.textContent = window.i18n ? (window.i18n.t('autopilot_review_modal_title') || 'Vérifier / Corriger l\'opération') : 'Vérifier / Corriger l\'opération';
        if (subTitleEl) subTitleEl.textContent = window.i18n ? (window.i18n.t('autopilot_review_modal_subtitle') || 'Ajustez le libellé et la catégorie avant de valider l\'intégration.') : 'Ajustez le libellé et la catégorie avant de valider.';

        // Ensure categories list is loaded for CategoryPicker
        if (!window.app?.categoriesList || window.app.categoriesList.length === 0) {
            try {
                window.app = window.app || {};
                window.app.categoriesList = await API.get('/api/categories/');
            } catch (e) {
                window.app.categoriesList = [];
            }
        }

        let isDebit = (item && item.type) ? (item.type !== 'income') : ((item && item.amount !== undefined) ? (item.amount < 0) : ((amount !== undefined && amount !== 0) ? (amount < 0) : true));
        if (window.CategoryPicker && typeof window.CategoryPicker._findCategory === 'function') {
            const catObj = window.CategoryPicker._findCategory(finalCategory);
            if (catObj) {
                if (catObj.type === 'expense_var' || catObj.type === 'expense_fixed') isDebit = true;
                else if (catObj.type === 'income') isDebit = false;
            }
        }
        this._currentOverrideTxType = isDebit ? 'expense_var' : 'income';
        const allowedTypes = isDebit ? ['expense_var', 'expense_fixed'] : ['income'];
        const direction = isDebit ? 'debit' : 'credit';

        const catContainer = document.getElementById('overrideCategoryContainer');
        if (catContainer && window.CategoryPicker) {
            catContainer.innerHTML = window.CategoryPicker.renderTriggerHtml({
                id: 'overrideCategory',
                value: finalCategory || '',
                allowedTypes: allowedTypes,
                direction: direction,
                inputClass: 'input-styled',
                placeholder: window.i18n ? (window.i18n.t('cat_picker_select') || '-- Catégorie --') : '-- Catégorie --'
            });
            window.CategoryPicker.setValue('overrideCategory', finalCategory || '', false);
        } else if (catContainer) {
            catContainer.innerHTML = `
                <input type="text" id="overrideCategory" class="input-styled" value="${escapeHtml(finalCategory || '')}" placeholder="${window.i18n ? window.i18n.t('autopilot_override_category_placeholder') : 'Catégorie'}">
            `;
        }

        modal.style.display = 'flex';

        const aiBtn = document.getElementById('btnOverrideAiClassify');
        const isAiActive = Boolean(window.app?.config?.enable_ai === 'true' || window.app?.config?.enable_ai === true);
        if (aiBtn) {
            aiBtn.title = isAiActive
                ? (window.i18n ? (window.i18n.t('smart_label_ai_suggest_cat_tooltip') || 'Suggérer la catégorie avec l\'IA') : 'Suggérer la catégorie avec l\'IA')
                : (window.i18n ? (window.i18n.t('smart_label_auto_classify_tooltip') || 'Suggérer la catégorie automatiquement') : 'Suggérer la catégorie automatiquement');
        }

        if (this._overrideEscHandler) {
            window.removeEventListener('keydown', this._overrideEscHandler);
        }
        this._overrideEscHandler = (e) => {
            const catPop = document.getElementById('categoryPickerPopover');
            if (catPop && catPop.style.display !== 'none') return;
            if (e.key === 'Escape') this.closeOverrideModal();
        };
        window.addEventListener('keydown', this._overrideEscHandler);

        setTimeout(() => {
            const input = document.getElementById('overrideDescription');
            if (input) {
                input.focus();
                input.select();
            }
        }, 50);
    },

    closeOverrideModal() {
        const modal = document.getElementById('apOverrideModal');
        if (modal) modal.style.display = 'none';
        if (window.CategoryPicker) {
            window.CategoryPicker.close();
        }
        if (this._overrideEscHandler) {
            window.removeEventListener('keydown', this._overrideEscHandler);
            this._overrideEscHandler = null;
        }
    },

    async classifyOverrideWithAI(btnEl) {
        const descInput = document.getElementById('overrideDescription');
        const rawLabel = descInput ? descInput.value.trim() : '';
        if (!rawLabel) {
            showToast(window.i18n ? (window.i18n.t('smart_label_enter_name_first') || 'Veuillez saisir un libellé à classifier') : 'Veuillez saisir un libellé à classifier', 'warning');
            return;
        }

        const origHtml = btnEl ? btnEl.innerHTML : window.Icon('sparkle', 14);
        if (btnEl) {
            btnEl.innerHTML = window.Icon('hourglass', 14);
            btnEl.disabled = true;
        }

        const amountInput = document.getElementById('overrideAmount');
        const amountVal = amountInput ? parseFloat(amountInput.value) : null;

        try {
            const res = await API.post('/api/smart-labels/simulate', {
                raw_label: rawLabel,
                use_ai_fallback: true,
                tx_type: this._currentOverrideTxType || 'expense_var',
                amount: !isNaN(amountVal) ? amountVal : null
            });

            if (res) {
                const targetTxType = this._currentOverrideTxType || 'expense_var';
                const catObj = res.category ? (window.CategoryPicker?._findCategory(res.category) || (window.app?.categoriesList || []).find(c => c.name.toLowerCase() === res.category.toLowerCase())) : null;
                
                // Strict validation: category must be compatible with targetTxType
                const isIncomeType = (targetTxType === 'income');
                const isExpenseType = (targetTxType === 'expense_var' || targetTxType === 'expense_fixed');
                const isIncompatible = catObj && ((isIncomeType && catObj.type !== 'income') || (isExpenseType && catObj.type === 'income'));

                if (isIncompatible) {
                    showToast(`Catégorie « ${res.category} » incompatible avec une ${isIncomeType ? 'recette' : 'dépense'}`, 'warning');
                } else if (res.category && window.CategoryPicker) {
                    window.CategoryPicker.setValue('overrideCategory', res.category, true);
                    const isAiSource = (res.source === 'ai');
                    const successMsg = isAiSource
                        ? (window.i18n ? (window.i18n.t('smart_label_ai_suggested') || 'Classification IA appliquée') : 'Classification IA appliquée')
                        : (window.i18n ? (window.i18n.t('smart_label_suggested_success') || 'Catégorie suggérée appliquée') : 'Catégorie suggérée appliquée');
                    showToast(successMsg, 'success');
                } else if (res.category) {
                    const catInput = document.getElementById('overrideCategory');
                    if (catInput) catInput.value = res.category;
                    showToast(window.i18n ? (window.i18n.t('smart_label_suggested_success') || 'Catégorie suggérée appliquée') : 'Catégorie suggérée appliquée', 'success');
                } else {
                    showToast(window.i18n ? (window.i18n.t('smart_label_no_category_found') || 'Aucune catégorie correspondante trouvée') : 'Aucune catégorie correspondante trouvée', 'info');
                }
            }
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_ai_error') : 'Erreur lors de la suggestion IA', 'error');
        } finally {
            if (btnEl) {
                btnEl.innerHTML = origHtml;
                btnEl.disabled = false;
            }
        }
    },

    async submitOverride() {
        const mode = document.getElementById('overrideMode')?.value || 'decision';
        const decisionId = document.getElementById('overrideDecisionId')?.value;
        const txId = document.getElementById('overrideTxId')?.value;
        const newDescription = document.getElementById('overrideDescription').value.trim();
        const newCategory = document.getElementById('overrideCategory').value.trim();
        const newAmount = parseFloat(document.getElementById('overrideAmount').value);
        const learnRule = document.getElementById('overrideLearnRule')?.checked ?? true;
        const submitBtn = document.getElementById('btnSubmitOverride');

        if (mode === 'review') {
            if (!txId) return;
            const targetForecastId = document.getElementById('overrideTargetForecastId')?.value ? parseInt(document.getElementById('overrideTargetForecastId').value, 10) : null;
            try {
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.classList.add('is-loading');
                }
                const res = await API.post(`/api/autopilot/review/${txId}/update`, {
                    description: newDescription || null,
                    category: newCategory || null,
                    amount: isNaN(newAmount) ? null : newAmount,
                    target_forecast_id: targetForecastId,
                    learn_rule: learnRule
                });
                if (res && res.propagated > 0) {
                    const n = res.propagated;
                    showToast(window.i18n && window.i18n.tp ? window.i18n.tp('autopilot_review_propagated', { count: n }) : `${n} opération(s) à vérifier ajustée(s) d'après votre correction`, 'info');
                }
                showToast(res.message || (window.i18n ? (window.i18n.t('autopilot_review_updated') || 'Opération corrigée avec succès') : 'Opération corrigée avec succès'), 'success');
                this.closeOverrideModal();
                await this.refresh();
                if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                    window.app.updateAutopilotBadge();
                }
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_update_error') : 'Erreur lors de la mise à jour de l\'opération', 'error');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.classList.remove('is-loading');
                }
            }
            return;
        }

        if (!decisionId) return;

        try {
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.classList.add('is-loading');
            }
            const res = await API.post(`/api/autopilot/decisions/${decisionId}/override`, {
                new_description: newDescription || null,
                new_category: newCategory || null,
                new_amount: isNaN(newAmount) ? null : newAmount,
                learn_rule: learnRule
            });
            showToast(res.message || (window.i18n ? window.i18n.t('autopilot_override_success') : 'Opération mise à jour et règle apprise'), 'success');
            if (res && res.propagated > 0) {
                const n = res.propagated;
                showToast(window.i18n && window.i18n.tp ? window.i18n.tp('autopilot_review_propagated', { count: n }) : `${n} opération(s) à vérifier ajustée(s) d'après votre correction`, 'info');
            }
            this.closeOverrideModal();
            await this.refresh();
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_override_error') : 'Erreur lors de la modification', 'error');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.classList.remove('is-loading');
            }
        }
    },

    async loadLearnedRules() {
        const screen = window.app.mountedScreen;
        if (!screen?.updateRules) return;
        try {
            const rules = await API.get('/api/smart-labels/mappings');
            if (window.app.mountedScreen === screen) screen.updateRules(rules || []);
        } catch (e) {
            if (window.app.mountedScreen === screen) screen.updateRules([], true);
        }
    },

    toggleReviewSection() {
        const section = document.getElementById('apReviewSection');
        if (!section) return;
        const collapsed = section.classList.toggle('collapsed');
        try { localStorage.setItem('autopilot_collapse_review', collapsed ? '1' : '0'); } catch (e) {}
    },

    initCollapsibleSections() {
        document.getElementById('apReviewSection')?.classList.toggle('collapsed', localStorage.getItem('autopilot_collapse_review') === '1');
        this.updateSummaryPills();
    },

    updateSummaryPills() {
        // Header Automatismes Badge
        const briquesBadge = document.getElementById('apActiveBriquesBadge');
        if (briquesBadge && this._status) {
            const subtoggles = this._status.managed_subtoggles || {};
            const vals = Object.values(subtoggles);
            const active = vals.filter(Boolean).length;
            const total = window.OmniBankReact.automationCount;
            briquesBadge.textContent = `${active}/${total}`;
            briquesBadge.title = window.i18n ? window.i18n.t('autopilot_header_briques_badge_tooltip').replace('{active}', active).replace('{total}', total) : `${active} sur ${total} automatismes actifs`;
        }

        // Review pill
        const revPill = document.getElementById('apReviewSummaryPill');
        if (revPill) {
            const count = (this._reviewQueue || []).length;
            revPill.textContent = window.i18n ? window.i18n.t('autopilot_review_count_badge').replace('{count}', count) : `${count} à vérifier`;
            revPill.style.background = count > 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.12)';
            revPill.style.color = count > 0 ? '#f59e0b' : '#10b981';
            revPill.style.borderColor = count > 0 ? 'rgba(245, 158, 11, 0.3)' : 'rgba(16, 185, 129, 0.3)';
        }

    },

});

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Message laissé par une restauration avant le rechargement de la page
window.addEventListener('load', () => {
    try {
        const notice = sessionStorage.getItem('omnibank_restore_notice');
        if (notice) {
            sessionStorage.removeItem('omnibank_restore_notice');
            setTimeout(() => showToast(notice, 'success'), 1200);
        }
    } catch (e) { /* stockage indisponible : pas de message */ }
});
