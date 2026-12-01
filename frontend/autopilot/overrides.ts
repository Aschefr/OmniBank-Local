import {controllerMethods} from '../controllerMethods';
import {gatewayHint} from '../banking/gatewayHint';
import {categoryPicker} from '../categories/categoryPicker';
import {iconMarkup} from '../icons/iconMarkup';
import type {LedgerTransaction} from '../transactions/TransactionRow';
import {decisionTransactionId,notifyDecisionChanges,type Decision} from './feed';
import type {ReviewItem} from './ReviewQueue';

interface Host {
    _decisions:Decision[];_reviewQueue:ReviewItem[];refresh():Promise<void>;
}
function input(id:string) {return document.getElementById(id) as HTMLInputElement | null;}

export const pilotOverrides = controllerMethods<Host>()({
    _icons: {link:iconMarkup('link',14)},
    _currentOverrideTxType: 'expense_var' as string,
    _overrideEscHandler:null as ((event:KeyboardEvent)=>void) | null,
    async editDecision(decisionId:number) {
        const d = (this._decisions || []).find(x => x.id === decisionId);
        const txId = decisionTransactionId(d);
        if (txId && window.FormView) {
            try {
                const tx = await API.get<LedgerTransaction>(`/api/transactions/${txId}`);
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
        const amount = Number(d?.amount) || 0;
        this.openOverrideModal(decisionId, label, category, amount);
    },

    async openOverrideModal(decisionId:number,label:string,category:string,amount:number) {
        const modal = document.getElementById('apOverrideModal');
        if (!modal) return;

        const modeInput = input('overrideMode');
        const txIdInput = input('overrideTxId');
        const decIdInput = input('overrideDecisionId');
        const tfInput = input('overrideTargetForecastId');
        if (modeInput) modeInput.value = 'decision';
        if (decIdInput) decIdInput.value = String(decisionId);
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

        input('overrideDescription')!.value = label || '';
        input('overrideAmount')!.value = String(Math.abs(amount || 0));

        const checkEl = input('overrideLearnRule');
        if (checkEl) checkEl.checked = true;
        if (gatewayHint) {
            gatewayHint.apply((this._decisions || []).find(x => x.id === Number(decisionId))?.raw_label ?? null, checkEl,
                document.getElementById('overrideLearnCard'), document.getElementById('overrideGatewayNote'));
        }

        await this.showOverrideInputs(modal,category,amount < 0);
    },

    onCandidateCardClick(cardEl:HTMLElement) {
        if (!cardEl) return;
        const forecastId = parseInt(cardEl.dataset.forecastId || '', 10);
        const desc = cardEl.dataset.desc || '';
        const cat = cardEl.dataset.cat || '';
        const amount = parseFloat(cardEl.dataset.amount || '') || 0;
        this.selectCandidateForecastForOverride(forecastId, desc, cat, amount, cardEl);
    },

    selectCandidateForecastForOverride(forecastId:number,desc:string,cat:string,amount:number,cardEl:HTMLElement) {
        const tfInput = input('overrideTargetForecastId');
        if (tfInput) tfInput.value = String(forecastId);
        const descInput = input('overrideDescription');
        if (descInput) descInput.value = desc;
        if (cat && categoryPicker) {
            categoryPicker.setValue('overrideCategory', cat, true);
        }

        const allCards = document.querySelectorAll<HTMLElement>('.candidate-forecast-card');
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

    async openReviewModal(txId:number,label?:string,category?:string,amount?:number) {
        if (txId && window.FormView) {
            try {
                const tx = await API.get<LedgerTransaction>(`/api/transactions/${txId}`);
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
                this._reviewQueue = await API.get<ReviewItem[]>('/api/autopilot/review-queue') || [];
            } catch (e) {
                // ignore
            }
        }
        let item = (this._reviewQueue || []).find(x => x.id === txId);
        if (!item && (!label || category === undefined || amount === undefined)) {
            try {
                const res = await API.get<LedgerTransaction>(`/api/transactions/${txId}`);
                if (res) {
                    item = {
                        id: res.id, date_operation:res.date_operation,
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

        const modeInput = input('overrideMode');
        const txIdInput = input('overrideTxId');
        const decIdInput = input('overrideDecisionId');
        const tfInput = input('overrideTargetForecastId');
        if (modeInput) modeInput.value = 'review';
        if (txIdInput) txIdInput.value = String(txId);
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

        input('overrideDescription')!.value = finalLabel || '';
        input('overrideAmount')!.value = String(Math.abs(finalAmount || 0));

        const checkEl = input('overrideLearnRule');
        if (checkEl) checkEl.checked = true;
        if (gatewayHint) {
            gatewayHint.apply(item?.raw_description ?? null, checkEl,
                document.getElementById('overrideLearnCard'), document.getElementById('overrideGatewayNote'));
        }

        // Update modal title for review
        const titleEl = modal.querySelector('.ap-override-title');
        const subTitleEl = modal.querySelector('.ap-override-subtitle');
        if (titleEl) titleEl.textContent = window.i18n ? (window.i18n.t('autopilot_review_modal_title') || 'Vérifier / Corriger l\'opération') : 'Vérifier / Corriger l\'opération';
        if (subTitleEl) subTitleEl.textContent = window.i18n ? (window.i18n.t('autopilot_review_modal_subtitle') || 'Ajustez le libellé et la catégorie avant de valider l\'intégration.') : 'Ajustez le libellé et la catégorie avant de valider.';

        await this.showOverrideInputs(modal,finalCategory || '',(item && item.type) ? (item.type !== 'income') : ((item && item.amount !== undefined) ? (item.amount < 0) : ((amount !== undefined && amount !== 0) ? (amount < 0) : true)));
    },

    async showOverrideInputs(modal:HTMLElement, category:string, isDebit:boolean) {
        // Ensure categories list is loaded for CategoryPicker
        if (!window.app?.categoriesList || window.app.categoriesList.length === 0) {
            try {
                window.app.categoriesList = await API.get('/api/categories/');
            } catch (e) {
                window.app.categoriesList = [];
            }
        }

        // Determine direction and allowed types

        if (categoryPicker && typeof categoryPicker._findCategory === 'function') {
            const catObj = categoryPicker._findCategory(category);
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
        if (catContainer && categoryPicker) {
            catContainer.innerHTML = categoryPicker.renderTriggerHtml({
                id: 'overrideCategory',
                value: category || '',
                allowedTypes: allowedTypes,
                direction: direction,
                inputClass: 'input-styled',
                placeholder: window.i18n ? (window.i18n.t('cat_picker_select') || '-- Catégorie --') : '-- Catégorie --'
            });
            categoryPicker.setValue('overrideCategory', category || '', false);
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
            const description = input('overrideDescription');
            if (description) {
                description.focus();
                description.select();
            }
        }, 50);
    },

    closeOverrideModal() {
        const modal = document.getElementById('apOverrideModal');
        if (modal) modal.style.display = 'none';
        if (categoryPicker) {
            categoryPicker.close();
        }
        if (this._overrideEscHandler) {
            window.removeEventListener('keydown', this._overrideEscHandler);
            this._overrideEscHandler = null;
        }
    },

    async classifyOverrideWithAI(btnEl:HTMLButtonElement) {
        const descInput = input('overrideDescription');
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

        const amountInput = input('overrideAmount');
        const amountVal = amountInput ? parseFloat(amountInput.value) : null;

        try {
            const res = await API.post<{category?:string;source?:string;clean_label?:string}>('/api/smart-labels/simulate', {
                raw_label: rawLabel,
                use_ai_fallback: true,
                tx_type: this._currentOverrideTxType || 'expense_var',
                amount: amountVal !== null && !isNaN(amountVal) ? amountVal : null
            });

            if (res) {
                const targetTxType = this._currentOverrideTxType || 'expense_var';
                const catObj = res.category ? (categoryPicker?._findCategory(res.category) || (window.app?.categoriesList || []).find(c => c.name.toLowerCase() === res.category?.toLowerCase())) : null;

                // Strict validation: category must be compatible with targetTxType
                const isIncomeType = (targetTxType === 'income');
                const isExpenseType = (targetTxType === 'expense_var' || targetTxType === 'expense_fixed');
                const isIncompatible = catObj && ((isIncomeType && catObj.type !== 'income') || (isExpenseType && catObj.type === 'income'));

                if (isIncompatible) {
                    showToast(`Catégorie « ${res.category} » incompatible avec une ${isIncomeType ? 'recette' : 'dépense'}`, 'warning');
                } else if (res.category && categoryPicker) {
                    categoryPicker.setValue('overrideCategory', res.category, true);
                    const isAiSource = (res.source === 'ai');
                    const successMsg = isAiSource
                        ? (window.i18n ? (window.i18n.t('smart_label_ai_suggested') || 'Classification IA appliquée') : 'Classification IA appliquée')
                        : (window.i18n ? (window.i18n.t('smart_label_suggested_success') || 'Catégorie suggérée appliquée') : 'Catégorie suggérée appliquée');
                    showToast(successMsg, 'success');
                } else if (res.category) {
                    const catInput = input('overrideCategory');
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
        const mode = input('overrideMode')?.value || 'decision';
        const decisionId = input('overrideDecisionId')?.value;
        const txId = input('overrideTxId')?.value;
        const newDescription = input('overrideDescription')!.value.trim();
        const newCategory = input('overrideCategory')!.value.trim();
        const newAmount = parseFloat(input('overrideAmount')!.value);
        const learnRule = input('overrideLearnRule')?.checked ?? true;
        const submitBtn = document.querySelector<HTMLButtonElement>('#btnSubmitOverride');

        if (mode === 'review') {
            if (!txId) return;
            const targetForecastId = input('overrideTargetForecastId')?.value ? parseInt(input('overrideTargetForecastId')!.value, 10) : null;
            try {
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.classList.add('is-loading');
                }
                const res = await API.post<{propagated:number;message?:string}>(`/api/autopilot/review/${txId}/update`, {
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
                notifyDecisionChanges();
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
            const res = await API.post<{propagated:number;message?:string}>(`/api/autopilot/decisions/${decisionId}/override`, {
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
            notifyDecisionChanges();
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_override_error') : 'Erreur lors de la modification', 'error');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.classList.remove('is-loading');
            }
        }
    },
});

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
