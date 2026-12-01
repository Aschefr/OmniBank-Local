import {requiredElement} from '../layout/requiredElement';
import {controllerMethods} from '../controllerMethods';
import type {SeriesEditorHost, Series, Occurrence} from './series';
import type {Category} from '../categories/types';
// static/js/views/recurrences/recurrences_modals.js — Modales d'ajout, édition, clôture mid-year et réouverture
export const seriesDialogs = controllerMethods<SeriesEditorHost>()({
    async showCloseModal(templateId: number) {
        const tpl = this.lastDisplayTemplates?.find(t => t.id === templateId) ?? this.templates?.find(t => t.id === templateId);
        if (!tpl) {
            showToast("Récurrence introuvable", "error");
            return;
        }

        const now = new Date();
        const y = now.getFullYear();
        const m = now.getMonth();
        const lastDayNum = new Date(y, m + 1, 0).getDate();
        const todayStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const endOfMonthStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`;

        const modal = document.createElement('div');
        modal.id = 'closeSubscriptionModal';
        modal.className = 'modal-overlay';
        modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; overflow-y: auto; padding: clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px); box-sizing: border-box;';

        modal.onclick = (e) => {
            if (e.target === modal) modal.remove();
        };

        const escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                modal.remove();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);

        const title = window.i18n.t('rec_close_title') || "Clôturer l'abonnement";
        const explanation = window.i18n.t('rec_close_explanation') || "L'abonnement sera marqué comme clôturé et conservé dans vos archives. Les échéances futures non rapprochées strictement après la date choisie seront automatiquement supprimées.";
        const dateLabel = window.i18n.t('rec_close_date_label') || "Date d'effet de la clôture";
        const optToday = (window.i18n.t('rec_close_option_today') || "Aujourd'hui ({date})").replace('{date}', todayStr);
        const optEndMonth = (window.i18n.t('rec_close_option_end_month') || "Fin du mois en cours ({date})").replace('{date}', endOfMonthStr);
        const optCustom = window.i18n.t('rec_close_option_custom') || "Date personnalisée";
        const confirmBtnText = window.i18n.t('rec_close_confirm_btn') || "Clôturer l'abonnement";

        modal.innerHTML = `
            <div class="modal" style="width: 100%; max-width: 520px; min-width: 0; max-height: calc(100dvh - 32px); overflow-y: auto; box-sizing: border-box; background: var(--bg-surface); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,0.3); padding: clamp(16px, 3.5vw, 24px); display: flex; flex-direction: column; gap: 18px; animation: modalFadeIn 0.3s ease;">
                <div class="modal-header" style="background: linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(239, 68, 68, 0.02) 100%), var(--bg-surface);">
                    <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0;">
                        <div class="modal-header-icon-badge badge-danger">
                            🛑
                        </div>
                        <div class="modal-header-info">
                            <h3 class="modal-header-title">${title}</h3>
                            <div class="modal-header-desc">${escapeHtml(tpl.description)} (${formatCurrency(tpl.displayAmount || tpl.amount)})</div>
                        </div>
                    </div>
                    <button type="button" class="modal-close-btn" onclick="document.getElementById('closeSubscriptionModal')?.remove()" aria-label="${window.i18n?.t('btn_close') || 'Fermer'}" title="${window.i18n?.t('btn_close') || 'Fermer'}">✕</button>
                </div>
                
                <div style="font-size: 13px; color: var(--text-main); line-height: 1.5; background: rgba(245, 158, 11, 0.08); border-left: 4px solid #f59e0b; padding: 12px; border-radius: 6px;">
                    ${explanation}
                </div>

                <form id="closeSubscriptionForm" style="display: flex; flex-direction: column; gap: 15px;" onsubmit="event.preventDefault(); window.RecurrenceView.submitCloseModal(${tpl.id})">
                    <div style="display: flex; flex-direction: column; gap: 8px;">
                        <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${dateLabel}</label>
                        
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; font-size: 13px; padding: 10px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base);">
                            <input type="radio" name="close_date_type" value="today" checked onchange="window.RecurrenceView.toggleCloseCustomDate(false)">
                            <span>${optToday}</span>
                        </label>
                        
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; font-size: 13px; padding: 10px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base);">
                            <input type="radio" name="close_date_type" value="end_month" onchange="window.RecurrenceView.toggleCloseCustomDate(false)">
                            <span>${optEndMonth}</span>
                        </label>
                        
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; font-size: 13px; padding: 10px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base);">
                            <input type="radio" name="close_date_type" value="custom" onchange="window.RecurrenceView.toggleCloseCustomDate(true)">
                            <span>${optCustom}</span>
                        </label>

                        <div id="close_custom_date_container" style="display: none; margin-top: 5px; padding-left: 28px;">
                            <input type="date" id="close_custom_date_input" value="${todayStr}" class="inline-input" style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit; width: 100%;">
                        </div>
                    </div>

                    <div class="modal-footer-pinned">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('closeSubscriptionModal')?.remove()">${window.i18n.t('btn_cancel') || 'Annuler'}</button>
                        <button type="submit" class="btn btn-danger" style="background: var(--danger, #ff5630); color: #ffffff;">${confirmBtnText}</button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);
    },

    toggleCloseCustomDate(showCustom: boolean) {
        const container = document.getElementById('close_custom_date_container');
        if (container) {
            container.style.display = showCustom ? 'block' : 'none';
        }
    },

    async submitCloseModal(templateId: number) {
        const selectedType = document.querySelector<HTMLInputElement>('input[name="close_date_type"]:checked')?.value || 'today';
        const now = new Date();
        const y = now.getFullYear();
        const m = now.getMonth();
        let closureDate = `${y}-${String(m + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        
        if (selectedType === 'end_month') {
            const lastDayNum = new Date(y, m + 1, 0).getDate();
            closureDate = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`;
        } else if (selectedType === 'custom') {
            closureDate = document.querySelector<HTMLInputElement>('#close_custom_date_input')?.value || closureDate;
        }

        const formBtn = document.querySelector<HTMLButtonElement>('#closeSubscriptionForm button[type="submit"]');
        const originalText = formBtn ? formBtn.textContent : '';

        try {
            if (formBtn) {
                formBtn.disabled = true;
                formBtn.textContent = '⏳ ...';
            }

            const res = await API.post<{action_id?: number; deleted_count?: number}>(`/api/recurrences/${templateId}/close`, { closure_date: closureDate });
            
            document.getElementById('closeSubscriptionModal')?.remove();

            await window.app.refreshSidebar();
            await this.loadData();
            showUndoToast(window.i18n.t('rec_closed_success') || 'Abonnement clôturé avec succès !', res.action_id, () => this.loadData());
        } catch (e) {
            console.error(e);
            showToast("Erreur lors de la clôture de l'abonnement", "error");
            if (formBtn) {
                formBtn.disabled = false;
                formBtn.textContent = originalText;
            }
        }
    },

    async reopenTemplate(templateId: number) {
        const confirmed = await showInlineConfirm(
            window.i18n.t('rec_reopen_confirm_title') || "Rouvrir l'abonnement",
            window.i18n.t('rec_reopen_confirm_msg') || "Voulez-vous rouvrir cet abonnement ? Les échéances futures récurrentes seront régénérées."
        );
        if (!confirmed) return;

        try {
            const res = await API.post<{action_id?: number; deleted_count?: number}>(`/api/recurrences/${templateId}/reopen`);
            await window.app.refreshSidebar();
            await this.loadData();
            showUndoToast(window.i18n.t('rec_reopened_success') || 'Abonnement rouvert avec succès !', res.action_id, () => this.loadData());
        } catch (e) {
            console.error(e);
            showToast("Erreur lors de la réouverture de l'abonnement", "error");
        }
    },
    

    async openEditModal(templateId: number, forceIsClosedState?: boolean) {
        if (!this.templates || this.templates.length === 0 || !this.allTransactions || this.allTransactions.length === 0) {
            try {
                this.templates = await API.get<Series[]>('/api/recurrences/?include_closed=true');
                this.categories = await API.get<Category[]>('/api/categories/');
                this.allTransactions = await API.get<Occurrence[]>('/api/transactions/?has_recurrence=true&limit=5000');
            } catch (e) {
                console.error("Failed to load dependency data for edit modal", e);
            }
        }
        const tpl = this.lastDisplayTemplates?.find(t => t.id === templateId) ?? this.templates?.find(t => t.id === templateId);
        if (!tpl) {
            showToast("Récurrence introuvable", "error");
            return;
        }

        const initialIsClosed = (forceIsClosedState !== undefined) ? forceIsClosedState : (tpl.is_closed || false);

        // Auto-infer month_of_year from existing transactions if not set
        if (tpl.month_of_year == null && ['Yearly', 'Semi-Annually'].includes(tpl.frequency)) {
            const tplTxs = (this.allTransactions || []).filter(tx => tx.recurrence_id === templateId && tx.date_operation);
            if (tplTxs.length > 0) {
                // Use the month from the most recent transaction
                const sorted = tplTxs.sort((a, b) => b.date_operation.localeCompare(a.date_operation));
                const dateStr = sorted[0].date_operation;
                const inferredMonth = parseInt(dateStr.substring(5, 7)); // 1-12
                tpl.month_of_year = inferredMonth;
            }
        }

        // Fetch accounts
        let accounts: {id:number; name:string}[] = [];
        try {
            accounts = await API.get('/api/accounts/');
        } catch (e) {
            console.error("Failed to load accounts", e);
        }

        // Create modal element
        const modal = document.createElement('div');
        modal.id = 'editRecurrenceModal';
        modal.className = 'modal-overlay';
        modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; overflow-y: auto; padding: clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px); box-sizing: border-box;';

        modal.onclick = (e) => {
            if (e.target === modal) modal.remove();
        };

        const escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                modal.remove();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);

        const categoryOptions = (this.categories || [])
            .filter(c => (!c.is_closed || c.name === tpl.category) && (!tpl.type || c.type === tpl.type))
            .map(c => `<option value="${escapeHtml(c.name)}" ${tpl.category === c.name ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
            .join('');

        const freqOptions = [
            ['Weekly', 'rec_weekly', 'Hebdomadaire'],
            ['Monthly', 'rec_monthly', 'Mensuelle'],
            ['Quarterly', 'rec_quarterly', 'Trimestrielle'],
            ['Semi-Annually', 'rec_semi-annually', 'Semestrielle'],
            ['Yearly', 'rec_yearly', 'Annuelle'],
            ['Bi-Weekly', 'rec_biweekly', 'Toutes les 2 semaines'],
            ['Bi-Monthly', 'rec_bimonthly', 'Tous les 2 mois']
        ].map(([val, key, fallback]) => `<option value="${val}" ${tpl.frequency === val ? 'selected' : ''}>${window.i18n.t(key) || fallback}</option>`).join('');

        const fromAccOptions = `<option value="">-- Aucun --</option>` + accounts.map(a => `<option value="${a.id}" ${tpl.from_account_id === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');
        const toAccOptions = `<option value="">-- Aucun --</option>` + accounts.map(a => `<option value="${a.id}" ${tpl.to_account_id === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');

        const monthOptions = Array.from({length: 12}, (_, i) => i + 1)
            .map(m => `<option value="${m}" ${tpl.month_of_year == m ? 'selected' : ''}>${new Date(2000, m - 1, 1).toLocaleDateString('fr-FR', {month: 'long'})}</option>`)
            .join('');

        modal.innerHTML = `
            <div class="modal" style="width: 100%; max-width: 650px; min-width: 0; max-height: calc(100dvh - 32px); overflow-y: auto; box-sizing: border-box; background: var(--bg-surface); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,0.3); padding: clamp(16px, 3.5vw, 24px); display: flex; flex-direction: column; gap: 18px; animation: modalFadeIn 0.3s ease;">
                <div class="modal-header" style="background: linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(99, 102, 241, 0.02) 100%), var(--bg-surface);">
                    <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0;">
                        <div class="modal-header-icon-badge badge-accent">
                            ✏️
                        </div>
                        <div class="modal-header-info">
                            <h3 class="modal-header-title">${window.i18n.t('edit_recurrence_title') || 'Modifier la récurrence'}</h3>
                            <div class="modal-header-desc">${escapeHtml(tpl.description)} (${formatCurrency(tpl.displayAmount || tpl.amount)})</div>
                        </div>
                    </div>
                    <button type="button" class="modal-close-btn" onclick="document.getElementById('editRecurrenceModal')?.remove()" aria-label="${window.i18n?.t('btn_close') || 'Fermer'}" title="${window.i18n?.t('btn_close') || 'Fermer'}">✕</button>
                </div>
                
                <form id="editRecurrenceForm" style="display: flex; flex-direction: column; gap: 15px;" onsubmit="event.preventDefault(); window.RecurrenceView.saveEditModal(${tpl.id})">
                    <!-- Line 1: Description & Montant -->
                    <div class="op-form-grid-2" style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                        <div style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('col_description')}</label>
                            <input type="text" id="edit_desc" class="inline-input" value="${escapeHtml(tpl.description || '')}" required style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit;">
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('col_amount')}</label>
                            <input type="number" id="edit_amount" class="inline-input" value="${tpl.amount || 0}" step="0.01" required style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit;">
                            <span style="font-size: 12px; color: var(--text-muted); font-style: italic;">${window.i18n.t('edit_amount_hint') || 'Le nouveau montant sera appliqué pour toutes les futures occurrences.'}</span>
                        </div>
                    </div>

                    <!-- Line 2: Type & Catégorie -->
                    <div class="op-form-grid-2" style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                        <div style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('col_type') || "Type d'opération"}</label>
                            <select id="edit_type" class="inline-input" onchange="window.RecurrenceView.onEditTypeChange()" style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit; cursor: pointer;">
                                <option value="expense_fixed" ${tpl.type === 'expense_fixed' ? 'selected' : ''}>${window.i18n.t('edit_type_option_expense_fixed') || 'Dépense fixe'}</option>
                                <option value="expense_var" ${tpl.type === 'expense_var' ? 'selected' : ''}>${window.i18n.t('edit_type_option_expense_var') || 'Dépense variable'}</option>
                                <option value="income" ${tpl.type === 'income' ? 'selected' : ''}>${window.i18n.t('edit_type_option_income') || 'Revenu'}</option>
                                <option value="transfer" ${tpl.type === 'transfer' ? 'selected' : ''}>${window.i18n.t('edit_type_option_transfer') || 'Virement'}</option>
                            </select>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('col_category')}</label>
                            <select id="edit_category" class="inline-input" style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit; cursor: pointer;">
                                <option value="">${window.i18n.t('edit_category_option_none') || '-- Sans catégorie --'}</option>
                                ${categoryOptions}
                            </select>
                        </div>
                    </div>

                    <!-- Line 3: Fréquence & Jour du mois -->
                    <div class="op-form-grid-2" style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                        <div style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('wizard_th_frequency') || 'Fréquence'}</label>
                            <select id="edit_freq" class="inline-input" onchange="window.RecurrenceView.onEditFreqChange()" style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit; cursor: pointer;">
                                ${freqOptions}
                            </select>
                            <span style="font-size: 12px; color: #ff5630; font-weight: 500;">${window.i18n.t('edit_freq_hint') || "Changer la fréquence régénérera toutes les occurrences futures non rapprochées de l'année."}</span>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('wizard_th_day') || 'Jour du mois'}</label>
                            <input type="number" id="edit_day" class="inline-input" value="${tpl.day_of_month || 1}" min="1" max="31" required style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit;">
                            <span style="font-size: 12px; color: #ff5630; font-weight: 500;">${window.i18n.t('edit_day_hint') || "Changer le jour régénérera également les dates des futures occurrences."}</span>
                        </div>
                    </div>

                    <!-- Line 4: Mois de l'année (only active if Yearly or Semi-Annually) & Max Occurrences -->
                    <div class="op-form-grid-2" style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                        <div id="edit_month_container" style="display: flex; flex-direction: column; gap: 5px; opacity: ${['Yearly', 'Semi-Annually'].includes(tpl.frequency) ? '1' : '0.5'};">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('col_month_of_year') || "Mois de l'année"}</label>
                            <select id="edit_month" class="inline-input" ${['Yearly', 'Semi-Annually'].includes(tpl.frequency) ? '' : 'disabled'} style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit; cursor: pointer;">
                                <option value="">${window.i18n.t('edit_month_option_none') || '-- Aucun --'}</option>
                                ${monthOptions}
                            </select>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('col_max_occurrences') || 'Occurrences Max (Optionnel)'}</label>
                            <input type="number" id="edit_max_occurrences" class="inline-input" value="${tpl.max_occurrences || ''}" min="1" placeholder="${window.i18n ? window.i18n.t('recurrence_unlimited') : 'Illimité'}" style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit;">
                        </div>
                    </div>

                    <!-- Line 5: Depuis & Vers -->
                    <div class="op-form-grid-2" style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                        <div id="edit_from_acc_container" style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('label_from') || 'Depuis'}</label>
                            <select id="edit_from_acc" class="inline-input" style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit; cursor: pointer;">
                                ${fromAccOptions}
                            </select>
                        </div>
                        <div id="edit_to_acc_container" style="display: flex; flex-direction: column; gap: 5px;">
                            <label style="font-size: 13px; font-weight: 600; color: var(--text-muted);">${window.i18n.t('label_to') || 'Vers'}</label>
                            <select id="edit_to_acc" class="inline-input" style="padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-base); color: inherit; cursor: pointer;">
                                ${toAccOptions}
                            </select>
                        </div>
                    </div>

                    <!-- Line 6: Closed Switch -->
                    <label style="display: flex; align-items: center; justify-content: space-between; border-top: 1px solid var(--border-color); padding-top: 15px; margin-top: 5px; cursor: pointer; user-select: none; gap: 12px;">
                        <div style="display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0;">
                            <span style="font-size: 14px; font-weight: 600; color: var(--text-main);">${window.i18n.t('edit_close_recurrence_label') || "Clôturer l'abonnement / récurrence"}</span>
                            <span style="font-size: 12px; color: var(--text-muted); line-height: 1.3;">${window.i18n.t('edit_close_recurrence_hint') || 'Activer cette option désactive définitivement la génération future de cette récurrence. Les transactions existantes seront conservées.'}</span>
                        </div>
                        <input type="checkbox" id="edit_is_closed" ${initialIsClosed ? 'checked' : ''} style="width: 22px; height: 22px; flex-shrink: 0; cursor: pointer;">
                    </label>

                    <!-- Real-time Preview Container -->
                    <div id="edit_preview_dates_container" style="display: flex; flex-direction: column; gap: 8px; margin-top: 5px; padding: 12px; background: rgba(99, 102, 241, 0.05); border-radius: 8px; border: 1px solid var(--border-color);">
                        <span id="edit_preview_dates_title" style="font-size: 13px; font-weight: 600; color: var(--text-muted);" data-i18n="recurrence_preview_dates_title">${window.i18n.t('recurrence_preview_dates_title') || 'Aperçu des 6 prochaines dates :'}</span>
                        <div id="edit_preview_dates_list" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(85px, 1fr)); gap: 8px; font-size: 12.5px; font-weight: 500; text-align: center;"></div>
                    </div>

                    <div class="modal-footer-pinned">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('editRecurrenceModal')?.remove()">${window.i18n.t('btn_cancel') || 'Annuler'}</button>
                        <button type="submit" class="btn btn-primary" style="background: var(--primary-color, #6366f1); color: #ffffff;">${window.i18n.t('btn_save') || 'Enregistrer'}</button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);
        this.onEditTypeChange(); // align accounts field on start

        // Bind preview listeners
        document.querySelector<HTMLSelectElement>('#edit_freq')?.addEventListener('change', () => {
            this.onEditFreqChange();
            this.updateEditPreviewDates();
        });
        document.querySelector<HTMLInputElement>('#edit_day')?.addEventListener('input', () => this.updateEditPreviewDates());
        document.querySelector<HTMLSelectElement>('#edit_month')?.addEventListener('change', () => this.updateEditPreviewDates());
        document.querySelector<HTMLInputElement>('#edit_amount')?.addEventListener('input', () => this.updateEditPreviewDates());
        document.querySelector<HTMLInputElement>('#edit_max_occurrences')?.addEventListener('input', () => this.updateEditPreviewDates());
        document.querySelector<HTMLInputElement>('#edit_is_closed')?.addEventListener('change', (e) => {
            const container = document.getElementById('edit_preview_dates_container');
            if (container) {
                container.style.display = (e.target as HTMLInputElement).checked ? 'none' : 'flex';
            }
        });

        const isClosed = requiredElement<HTMLInputElement>('#edit_is_closed').checked;
        requiredElement<HTMLElement>('#edit_preview_dates_container').style.display = isClosed ? 'none' : 'flex';

        this.updateEditPreviewDates(); // initial preview draw
    },

    onEditFreqChange() {
        const freq = requiredElement<HTMLSelectElement>('#edit_freq').value;
        const monthContainer = document.getElementById('edit_month_container');
        const monthSelect = document.querySelector<HTMLSelectElement>('#edit_month');
        if (!monthContainer || !monthSelect) return;
        if (['Yearly', 'Semi-Annually'].includes(freq)) {
            monthContainer.style.opacity = '1';
            monthSelect.disabled = false;
        } else {
            monthContainer.style.opacity = '0.5';
            monthSelect.disabled = true;
            monthSelect.value = '';
        }
    },

    onEditTypeChange() {
        const type = document.querySelector<HTMLSelectElement>('#edit_type')?.value;
        const catSelect = document.querySelector<HTMLSelectElement>('#edit_category');
        if (!catSelect || !type) return;

        const currentCat = catSelect.value;
        const matchingCats = (this.categories || []).filter(c => !c.is_closed && c.type === type);
        const isCurrentValid = matchingCats.some(c => c.name === currentCat);

        const noCatText = window.i18n.t('edit_category_option_none') || '-- Sans catégorie --';
        catSelect.innerHTML = `<option value="">${noCatText}</option>` +
            matchingCats.map(c => `<option value="${escapeHtml(c.name)}" ${c.name === currentCat ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('');

        if (!isCurrentValid) {
            catSelect.value = '';
        }
    },

    async saveEditModal(templateId: number) {
        const desc = requiredElement<HTMLInputElement>('#edit_desc').value.trim();
        const amount = parseFloat(requiredElement<HTMLInputElement>('#edit_amount').value) || 0;
        const type = requiredElement<HTMLSelectElement>('#edit_type').value;
        const category = requiredElement<HTMLSelectElement>('#edit_category').value || null;
        const frequency = requiredElement<HTMLSelectElement>('#edit_freq').value;
        const day_of_month = parseInt(requiredElement<HTMLInputElement>('#edit_day').value) || 1;
        const month_val = requiredElement<HTMLSelectElement>('#edit_month').value;
        const month_of_year = month_val ? parseInt(month_val) : null;
        const max_occ_val = requiredElement<HTMLInputElement>('#edit_max_occurrences').value;
        const max_occurrences = max_occ_val ? parseInt(max_occ_val) : null;
        const from_acc_val = requiredElement<HTMLSelectElement>('#edit_from_acc').value;
        const from_account_id = from_acc_val ? parseInt(from_acc_val) : null;
        const to_acc_val = requiredElement<HTMLSelectElement>('#edit_to_acc').value;
        const to_account_id = to_acc_val ? parseInt(to_acc_val) : null;
        const is_closed = requiredElement<HTMLInputElement>('#edit_is_closed').checked;

        const payload = {
            description: desc,
            amount: amount,
            type: type,
            category: category,
            frequency: frequency,
            day_of_month: day_of_month,
            month_of_year: month_of_year,
            max_occurrences: max_occurrences,
            from_account_id: from_account_id,
            to_account_id: to_account_id,
            is_closed: is_closed
        };

        const formBtn = document.querySelector<HTMLButtonElement>('#editRecurrenceForm button[type="submit"]');
        const originalText = formBtn ? formBtn.textContent : '';

        try {
            if (formBtn) {
                formBtn.disabled = true;
                formBtn.textContent = '⏳ ...';
            }

            // 1. Put updates to DB
            const res = await API.put<{action_id?: number}>(`/api/recurrences/${templateId}`, payload);

            // 2. Trigger automatic recurrence generation to regenerate future instances
            await API.post('/api/recurrences/generate_to_end_of_year');

            // Remove modal
            document.getElementById('editRecurrenceModal')?.remove();

            // Refresh UI
            window.app.refreshSidebar();
            await this.loadData();
            
            // Notification réactive globale (Règle Zero F5)
            window.dispatchEvent(new CustomEvent('transactions:refresh'));
            window.dispatchEvent(new CustomEvent('timeline:refresh'));
            window.dispatchEvent(new CustomEvent('budgets:refresh'));
            window.dispatchEvent(new CustomEvent('recurrences:updated'));
            if (window.BankSyncView && typeof window.BankSyncView.refreshActiveViews === 'function') {
                window.BankSyncView.refreshActiveViews();
            }

            showUndoToast(window.i18n.t('msg_saved') || 'Enregistré avec succès !', res.action_id, () => {
                this.loadData();
                window.dispatchEvent(new CustomEvent('transactions:refresh'));
                window.dispatchEvent(new CustomEvent('timeline:refresh'));
                if (window.BankSyncView && typeof window.BankSyncView.refreshActiveViews === 'function') {
                    window.BankSyncView.refreshActiveViews();
                }
            });
        } catch (e) {
            console.error(e);
            showToast("Erreur lors de la mise à jour de la récurrence", "error");
            if (formBtn) {
                formBtn.disabled = false;
                formBtn.textContent = originalText;
            }
        }
    },

    updateEditPreviewDates() {
        const freq = requiredElement<HTMLSelectElement>('#edit_freq').value;
        const day = parseInt(requiredElement<HTMLInputElement>('#edit_day').value) || 1;
        const monthVal = requiredElement<HTMLSelectElement>('#edit_month').value;
        const month = monthVal ? parseInt(monthVal) - 1 : null;
        const maxOccVal = document.querySelector<HTMLInputElement>('#edit_max_occurrences')?.value;
        const maxOcc = (maxOccVal && parseInt(maxOccVal, 10) > 0) ? parseInt(maxOccVal, 10) : null;
        const limit = maxOcc ? Math.min(maxOcc, 6) : 6;
        
        const list = document.getElementById('edit_preview_dates_list');
        if (!list) return;

        // Show active amount in the preview header
        const amountEl = document.querySelector<HTMLInputElement>('#edit_amount');
        const amountVal = amountEl ? parseFloat(amountEl.value) || 0 : 0;
        const titleEl = document.getElementById('edit_preview_dates_title');
        if (titleEl) {
            const formattedAmt = `<span style="color: var(--accent, #6366f1); font-weight: 700;">${amountVal.toFixed(2).replace('.', ',')} €</span>`;
            const baseTitle = window.i18n.t('edit_preview_title') || 'Aperçu des 6 prochaines échéances (Montant : {amount}) :';
            titleEl.innerHTML = baseTitle.replace('6', String(limit)).replace('{amount}', formattedAmt);
        }
        
        const dates = [];
        let base = new Date();
        
        if (freq === 'Monthly') {
            let y = base.getFullYear();
            let m = base.getMonth();
            if (base.getDate() > day) {
                m++;
            }
            for (let i = 0; i < limit; i++) {
                let d = new Date(y, m + i, day);
                dates.push(d);
            }
        } else if (freq === 'Yearly') {
            let y = base.getFullYear();
            let targetM = month !== null ? month : 0;
            if (base.getMonth() > targetM || (base.getMonth() === targetM && base.getDate() > day)) {
                y++;
            }
            for (let i = 0; i < limit; i++) {
                let d = new Date(y + i, targetM, day);
                dates.push(d);
            }
        } else if (freq === 'Weekly') {
            for (let i = 0; i < limit; i++) {
                let temp = new Date();
                temp.setDate(base.getDate() + (i + 1) * 7);
                dates.push(temp);
            }
        } else if (freq === 'Quarterly') {
            let y = base.getFullYear();
            let m = base.getMonth();
            if (base.getDate() > day) {
                m++;
            }
            for (let i = 0; i < limit; i++) {
                let d = new Date(y, m + i * 3, day);
                dates.push(d);
            }
        } else if (freq === 'Semi-Annually') {
            let y = base.getFullYear();
            let startMonth = month !== null ? month : base.getMonth();
            let m1 = startMonth;
            let m2 = (startMonth + 6) % 12;
            
            let possibleDates = [];
            for (let i = -1; i < 4; i++) {
                possibleDates.push(new Date(y + i, m1, day));
                possibleDates.push(new Date(y + i, m2, day));
            }
            let future = possibleDates.filter(d => {
                const compDate = new Date(base.getFullYear(), base.getMonth(), base.getDate());
                return d >= compDate;
            });
            future.sort((a, b) => a.getTime() - b.getTime());
            for (let i = 0; i < limit; i++) {
                if (future[i]) dates.push(future[i]);
            }
        } else if (freq === 'Bi-Weekly') {
            for (let i = 0; i < limit; i++) {
                let temp = new Date();
                temp.setDate(base.getDate() + (i + 1) * 14);
                dates.push(temp);
            }
        } else if (freq === 'Bi-Monthly') {
            let y = base.getFullYear();
            let m = base.getMonth();
            if (base.getDate() > day) {
                m++;
            }
            for (let i = 0; i < limit; i++) {
                let d = new Date(y, m + i * 2, day);
                dates.push(d);
            }
        }
        
        list.innerHTML = dates.map(d => {
            const formatted = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
            return `<div style="padding: 6px; background: rgba(99, 102, 241, 0.08); color: var(--accent, #6366f1); border-radius: 6px; border: 1px solid rgba(99, 102, 241, 0.15); font-weight: 600;">${formatted}</div>`;
        }).join('');
    },

    async openAutomationsModal() {
        const existing = document.getElementById('recurrenceAutomationsModal');
        if (existing) existing.remove();

        let cfg: Record<string,string> = {};
        try {
            cfg = await API.get<Record<string,string>>('/api/config/');
        } catch (err) {
            console.error('Erreur chargement config automatismes:', err);
        }

        const isAutopilotActive = (cfg.auto_pilot_enabled ?? 'false') === 'true';
        const isPromote = (cfg.auto_promote_recurrences ?? 'false') === 'true';
        let promoteSince = cfg.auto_promote_recurrences_since || '';
        if (!promoteSince) {
            const d = new Date();
            d.setDate(d.getDate() - 45);
            promoteSince = d.toISOString().split('T')[0];
        }
        const isDeviant = (cfg.auto_link_deviant_recurrences ?? 'false') === 'true';
        const isHike = (cfg.auto_propagate_recurrence_hikes ?? 'false') === 'true';
        const isSkip = (cfg.auto_skip_unreconciled_recurrences ?? 'false') === 'true';
        const isClose = (cfg.auto_close_unreconciled_recurrences ?? 'false') === 'true';

        const isPromoteAp = isAutopilotActive && isPromote;
        const isDeviantAp = isAutopilotActive && isDeviant;
        const isHikeAp = isAutopilotActive && isHike;
        const isSkipAp = isAutopilotActive && isSkip;
        const isCloseAp = isAutopilotActive && isClose;

        const apBadgeHtml = `
            <span class="badge" title="${window.i18n?.t('autopilot_badge_driven_hint') || 'Cet automatisme est actuellement actif sous le contrôle de l\'Auto-Pilote.'}" style="font-size: 12px; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); display: inline-flex; align-items: center; gap: 4px;">
                🤖 ${window.i18n?.t('autopilot_badge_driven') || 'Auto-Pilote'}
            </span>
        `;

        const modal = document.createElement('div');
        modal.id = 'recurrenceAutomationsModal';
        modal.className = 'modal-overlay';
        modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; overflow-y: auto; padding: clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px); box-sizing: border-box;';

        modal.onclick = (e) => {
            if (e.target === modal) modal.remove();
        };

        const escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                modal.remove();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);

        const title = window.i18n.t('rec_automations_title', 'Automatismes du cycle de vie des récurrences');
        const desc = window.i18n.t('rec_automations_desc', 'Configurez les comportements autonomes de détection, ajustement et clôture des récurrences.');

        modal.innerHTML = `
            <div class="modal rec-automations-modal" style="width: 96%; max-width: 640px; min-width: 0; max-height: min(90vh, 90dvh); display: flex; flex-direction: column; background: var(--bg-surface); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 14px; box-shadow: var(--shadow-md); padding: 0; overflow: hidden; animation: modalFadeIn 0.3s ease;">
                
                <!-- Pinned Header -->
                <div class="automations-modal-header">
                    <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0;">
                        <div class="modal-header-icon-badge">
                            ⚙️
                        </div>
                        <div class="modal-header-info">
                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <h3 class="modal-header-title">${title}</h3>
                                ${isAutopilotActive ? apBadgeHtml : ''}
                            </div>
                            <div class="modal-header-desc">${desc}</div>
                        </div>
                    </div>
                    <button type="button" class="modal-close-btn" onclick="document.getElementById('recurrenceAutomationsModal')?.remove()" aria-label="${window.i18n?.t('btn_close') || 'Fermer'}" title="${window.i18n?.t('btn_close') || 'Fermer'}">✕</button>
                </div>
                
                <!-- Form wrapping scrollable body + pinned footer -->
                <form id="recurrenceAutomationsForm" onsubmit="event.preventDefault(); window.RecurrenceView.saveAutomationsConfig();" style="display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: hidden; margin: 0;">
                    
                    <!-- Scrollable Body -->
                    <div class="automations-body" style="flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: clamp(14px, 3vw, 20px) clamp(16px, 3.5vw, 24px); display: flex; flex-direction: column; gap: 14px; scrollbar-width: thin;">
                        
                        <!-- Option : Promotion automatique N>=3 avec date d'effet verrouillée -->
                        <div style="padding: 12px; border-radius: 8px; border: ${isPromoteAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isPromoteAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isPromoteAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_auto_promote_recurrences" ${isPromote ? 'checked' : ''} onchange="window.RecurrenceView.updateAutomationsDependencies()" style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isPromoteAp ? '#10b981' : 'var(--primary-color, #6366f1)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>🔄</span> <span>${window.i18n.t('rec_auto_promote_title', 'Promotion automatique des abonnements réguliers (N≥3)')}</span></span>
                                        ${isPromoteAp ? apBadgeHtml : ''}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n.t('rec_auto_promote_desc', 'Détecte et officialise automatiquement en modèle actif les abonnements observés sur au moins 3 échéances consécutives.')}
                                    </div>
                                    <div style="margin-top: 10px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                        <label for="cfg_auto_promote_recurrences_since" style="font-size: 12px; font-weight: 600; color: var(--text-muted); margin: 0;">
                                            📅 ${window.i18n.t('rec_auto_promote_since_label', 'Analyser à partir du :')}
                                        </label>
                                        <input type="date" id="cfg_auto_promote_recurrences_since" value="${promoteSince}" style="padding: 4px 8px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-main); transition: all 0.2s ease;">
                                        <span id="cfg_auto_promote_since_hint" style="font-size: 12px; color: var(--text-muted); font-style: italic;"></span>
                                    </div>
                                </div>
                            </label>
                        </div>

                        <!-- Option Racine : Déviations & Hors-forfait -->
                        <div style="padding: 12px; border-radius: 8px; border: ${isDeviantAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isDeviantAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isDeviantAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_auto_link_deviant_recurrences" ${isDeviant ? 'checked' : ''} onchange="window.RecurrenceView.updateAutomationsDependencies()" style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isDeviantAp ? '#10b981' : 'var(--primary-color, #6366f1)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>⚡</span> <span>${window.i18n.t('rec_auto_link_deviant_title', 'Auto-liaison des déviations et hors-forfait')}</span></span>
                                        <div style="display: flex; align-items: center; gap: 6px;">
                                            ${isDeviantAp ? apBadgeHtml : ''}
                                            <span style="font-size: 12px; font-weight: 600; padding: 2px 7px; border-radius: 4px; background: rgba(99, 102, 241, 0.15); color: #6366f1; white-space: nowrap;">${window.i18n.t('rec_auto_master_badge', 'Option principale')}</span>
                                        </div>
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n.t('rec_auto_link_deviant_desc', 'Lie automatiquement l’opération du Sas à l’échéance prévue si le montant diffère dans une tolérance de ratio (1/3 à 3x), sans altérer le montant du modèle.')}
                                    </div>
                                </div>
                            </label>
                        </div>

                        <!-- Branche Hiérarchique Conditionnée par l'Auto-Liaison -->
                        <div id="subAutomationsBranch" style="margin-left: clamp(6px, 2vw, 16px); border-left: 2px solid ${isDeviantAp ? '#10b981' : 'var(--primary-color, #6366f1)'}; padding-left: clamp(6px, 1.8vw, 12px); display: flex; flex-direction: column; gap: 12px; transition: opacity 0.2s ease, border-color 0.2s ease;">
                            
                            <!-- Sous-Option 1 : Hausse tarifaire pérenne N=3 -->
                            <div id="box_auto_propagate_recurrence_hikes" style="padding: 11px 12px; border-radius: 8px; border: ${isHikeAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isHikeAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isHikeAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                                <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                    <input type="checkbox" id="cfg_auto_propagate_recurrence_hikes" ${isHike ? 'checked' : ''} style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isHikeAp ? '#10b981' : 'var(--primary-color, #6366f1)'}; cursor: pointer;">
                                    <div style="flex: 1; min-width: 0;">
                                        <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                            <span style="display: flex; align-items: center; gap: 6px;"><span>📈</span> <span>${window.i18n.t('rec_auto_propagate_hikes_title', 'Actualisation auto sur hausse pérenne (N=3)')}</span></span>
                                            ${isHikeAp ? apBadgeHtml : ''}
                                        </div>
                                        <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                            ${window.i18n.t('rec_auto_propagate_hikes_desc', 'Met à jour automatiquement le modèle de récurrence et les prévisions futures après 3 mois consécutifs au même nouveau montant.')}
                                        </div>
                                    </div>
                                </label>
                            </div>

                            <!-- Sous-Option 2 : Auto-saut des échéances non prélevées -->
                            <div id="box_auto_skip_unreconciled_recurrences" style="padding: 11px 12px; border-radius: 8px; border: ${isSkipAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isSkipAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isSkipAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                                <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                    <input type="checkbox" id="cfg_auto_skip_unreconciled_recurrences" ${isSkip ? 'checked' : ''} onchange="window.RecurrenceView.updateAutomationsDependencies()" style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isSkipAp ? '#10b981' : 'var(--primary-color, #6366f1)'}; cursor: pointer;">
                                    <div style="flex: 1; min-width: 0;">
                                        <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                            <span style="display: flex; align-items: center; gap: 6px;"><span>⏭️</span> <span>${window.i18n.t('rec_auto_skip_title', 'Auto-saut des échéances non prélevées')}</span></span>
                                            ${isSkipAp ? apBadgeHtml : ''}
                                        </div>
                                        <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                            ${window.i18n.t('rec_auto_skip_desc', 'Marque comme sautée une échéance dépassée (période + 3 jours) si le solde bancaire est strictement conforme au centime près et le Sas vide.')}
                                        </div>
                                    </div>
                                </label>

                                <!-- Sous-Sous-Option : Auto-clôture après 3 sauts consécutifs -->
                                <div id="box_auto_close_unreconciled_recurrences" style="margin-top: 10px; margin-left: clamp(6px, 1.8vw, 14px); border-left: 2px dashed var(--border-color); padding-left: clamp(6px, 1.5vw, 10px); transition: opacity 0.2s ease;">
                                    <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer; margin: 0;">
                                        <input type="checkbox" id="cfg_auto_close_unreconciled_recurrences" ${isClose ? 'checked' : ''} style="margin-top: 3px; width: 17px; height: 17px; flex-shrink: 0; accent-color: ${isCloseAp ? '#10b981' : 'var(--primary-color, #6366f1)'}; cursor: pointer;">
                                        <div style="flex: 1; min-width: 0;">
                                            <div style="font-size: 12.5px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                                <span style="display: flex; align-items: center; gap: 6px;"><span>🛑</span> <span>${window.i18n.t('rec_auto_close_title', 'Auto-clôture après 3 échéances consécutives sautées')}</span></span>
                                                ${isCloseAp ? apBadgeHtml : ''}
                                            </div>
                                            <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px; line-height: 1.35;">
                                                ${window.i18n.t('rec_auto_close_desc', 'Clôture définitivement le modèle récurrent si 3 échéances successives n\'ont pas été prélevées (contrats résiliés ou abandonnés).')}
                                            </div>
                                        </div>
                                    </label>
                                </div>
                            </div>

                        </div>

                    </div>

                    <!-- Pinned Footer -->
                    <div class="modal-footer-pinned">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('recurrenceAutomationsModal')?.remove()">
                            ${window.i18n.t('btn_cancel', 'Annuler')}
                        </button>
                        <button type="submit" class="btn btn-primary" style="font-weight: 600;">
                            ${window.i18n.t('btn_save', 'Enregistrer')}
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);
        this.updateAutomationsDependencies();
    },

    updateAutomationsDependencies() {
        const promoteChk = document.querySelector<HTMLInputElement>('#cfg_auto_promote_recurrences');
        const sinceInput = document.querySelector<HTMLInputElement>('#cfg_auto_promote_recurrences_since');
        const sinceHint = document.getElementById('cfg_auto_promote_since_hint');
        if (promoteChk && sinceInput) {
            const isPromoteActive = !!promoteChk.checked;
            sinceInput.disabled = isPromoteActive;
            sinceInput.style.opacity = isPromoteActive ? '0.6' : '1';
            sinceInput.style.cursor = isPromoteActive ? 'not-allowed' : 'pointer';
            if (sinceHint) {
                sinceHint.textContent = isPromoteActive 
                    ? window.i18n.t('rec_auto_promote_since_locked', '(Verrouillé à l\'activation)')
                    : window.i18n.t('rec_auto_promote_since_editable', '(Modifiable avant activation)');
            }
        }

        const linkChk = document.querySelector<HTMLInputElement>('#cfg_auto_link_deviant_recurrences');
        const hikeChk = document.querySelector<HTMLInputElement>('#cfg_auto_propagate_recurrence_hikes');
        const skipChk = document.querySelector<HTMLInputElement>('#cfg_auto_skip_unreconciled_recurrences');
        const closeChk = document.querySelector<HTMLInputElement>('#cfg_auto_close_unreconciled_recurrences');

        const branch = document.getElementById('subAutomationsBranch');
        const hikeBox = document.getElementById('box_auto_propagate_recurrence_hikes');
        const skipBox = document.getElementById('box_auto_skip_unreconciled_recurrences');
        const closeBox = document.getElementById('box_auto_close_unreconciled_recurrences');

        const isLinkActive = !!(linkChk && linkChk.checked);

        if (branch) {
            branch.style.borderColor = isLinkActive ? 'var(--primary-color, #6366f1)' : 'var(--border-color)';
        }

        // 1. Branche Hausses pérennes (dépend de l'auto-liaison)
        if (hikeChk && hikeBox) {
            hikeChk.disabled = !isLinkActive;
            hikeBox.style.opacity = isLinkActive ? '1' : '0.45';
            hikeBox.style.pointerEvents = isLinkActive ? 'auto' : 'none';
        }

        // 2. Branche Auto-saut (dépend de l'auto-liaison)
        if (skipChk && skipBox) {
            skipChk.disabled = !isLinkActive;
            skipBox.style.opacity = isLinkActive ? '1' : '0.45';
            skipBox.style.pointerEvents = isLinkActive ? 'auto' : 'none';
        }

        // 3. Sous-branche Auto-clôture (dépend de l'auto-liaison ET de l'auto-saut)
        const isSkipActive = isLinkActive && !!(skipChk && skipChk.checked);
        if (closeChk && closeBox) {
            closeChk.disabled = !isSkipActive;
            closeBox.style.opacity = isSkipActive ? '1' : '0.45';
            closeBox.style.pointerEvents = isSkipActive ? 'auto' : 'none';
        }
    },

    async saveAutomationsConfig() {
        const promoteChk = document.querySelector<HTMLInputElement>('#cfg_auto_promote_recurrences');
        const isPromoteActive = !!(promoteChk && promoteChk.checked);
        const sinceInput = document.querySelector<HTMLInputElement>('#cfg_auto_promote_recurrences_since');
        const promoteSinceVal = sinceInput?.value || '';

        const linkChk = document.querySelector<HTMLInputElement>('#cfg_auto_link_deviant_recurrences');
        const isLinkActive = !!(linkChk && linkChk.checked);

        const skipChk = document.querySelector<HTMLInputElement>('#cfg_auto_skip_unreconciled_recurrences');
        const isSkipActive = isLinkActive && !!(skipChk && skipChk.checked);

        const promote = isPromoteActive ? 'true' : 'false';
        const deviant = isLinkActive ? 'true' : 'false';
        const hike = (isLinkActive && document.querySelector<HTMLInputElement>('#cfg_auto_propagate_recurrence_hikes')?.checked) ? 'true' : 'false';
        const skip = isSkipActive ? 'true' : 'false';
        const close = (isSkipActive && document.querySelector<HTMLInputElement>('#cfg_auto_close_unreconciled_recurrences')?.checked) ? 'true' : 'false';

        try {
            await API.post('/api/config/', {
                auto_promote_recurrences: promote,
                auto_promote_recurrences_since: promoteSinceVal,
                auto_link_deviant_recurrences: deviant,
                auto_propagate_recurrence_hikes: hike,
                auto_skip_unreconciled_recurrences: skip,
                auto_close_unreconciled_recurrences: close
            });
            const m = document.getElementById('recurrenceAutomationsModal');
            if (m) m.remove();
            showToast(window.i18n.t('rec_toast_automations_saved', 'Paramètres des automatismes enregistrés avec succès'), 'success');
        } catch (err) {
            console.error('Erreur sauvegarde config automatismes:', err);
            showToast(window.i18n.t('rec_toast_automations_error', (err instanceof Error ? err.message : String(err)) || 'Erreur de sauvegarde'), 'error');
        }
    }
});
