import type { Action } from './messageContent';
import {controllerMethods} from '../controllerMethods';
import {errorMessage} from '../banking/vault';

type Id = string | number;
interface Host {
    activeSessionId: number | null;
    pendingActions: Record<Id,Action>;
    resolveActionCurrentState(action:Action):Promise<Record<string, unknown> | undefined>;
    loadMessages():Promise<void>;
}
function showActionDetails(html: string, confirm: () => void) {
    const details = document.getElementById('aiActionDetails');
    const modal = document.getElementById('aiActionModal');
    const button = document.getElementById('aiActionConfirmBtn');
    if (!details || !modal || !button) return;
    details.innerHTML = html;
    modal.style.display = 'flex';
    button.onclick = confirm;
}

export async function submitChatAction(action:Action, actionId:Id | undefined, userName:string, token?:string | null) {
    const headers: Record<string,string> = {'Content-Type':'application/json'};
    if (userName) headers['X-User-Name'] = encodeURIComponent(userName);
    if (token) headers['X-OmniBank-Vault-Token'] = token;
    const response = await fetch('/api/chat/apply-action', {
        method: 'POST', headers,
        body: JSON.stringify({action:action.action, params:action.params, message_id:action._messageId,
            action_id:actionId, user_name:userName || undefined})
    });
    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || (action.action === 'trigger_bank_sync' ? 'Erreur lors de la synchronisation' : 'Erreur de validation'));
    }
    const result: {already_applied?:boolean} = await response.json().catch(() => ({}));
    return result;
}

export const chatActionControls = controllerMethods<Host>()({
    async openActionModal(txId:Id) {
        const actionObj = this.pendingActions[txId];
        if (!actionObj) return;

        // One-Click Direct Execution for safe/read-only actions like trigger_bank_sync
        if (actionObj.action === 'trigger_bank_sync') {
            await this.executeDirectAction(txId, actionObj);
            return;
        }

        if (typeof txId === 'string' && txId.startsWith('act_')) {
            const descEl = document.getElementById('aiActionModalDesc');
            if (descEl) descEl.textContent = window.i18n.t('chat_modal_ai_desc_generic') || "L'IA propose d'exécuter l'action suivante. Veuillez vérifier les changements avant de valider.";

            const actionNames: Record<string,string> = {
                create_budget_envelope: window.i18n.t('tool_create_budget_envelope_title') || 'Création d\'une enveloppe de budget',
                update_budget_envelope: window.i18n.t('tool_update_budget_envelope_title') || 'Modification d\'une enveloppe de budget',
                delete_budget_envelope: window.i18n.t('tool_delete_budget_envelope_title') || 'Suppression d\'une enveloppe de budget',
                allocate_savings_funds: window.i18n.t('tool_allocate_savings_funds_title') || 'Alimentation / Retrait de tirelire',
                create_recurrence_template: window.i18n.t('tool_create_recurrence_template_title') || 'Création d\'une charge récurrente',
                update_recurrence_template: window.i18n.t('tool_update_recurrence_template_title') || 'Modification d\'une charge récurrente',
                close_recurrence_template: window.i18n.t('tool_close_recurrence_template_title') || 'Clôture d\'une charge récurrente',
                delete_recurrence_template: window.i18n.t('tool_delete_recurrence_template_title') || 'Suppression d\'une charge récurrente',
                create_category: window.i18n.t('tool_create_category_title') || 'Création d\'une catégorie',
                delete_category: window.i18n.t('tool_delete_category_title') || 'Suppression d\'une catégorie',
                set_predicted_paycheck: window.i18n.t('tool_set_predicted_paycheck_title') || 'Définition du salaire prévisionnel',
                delete_transaction: window.i18n.t('tool_delete_transaction_title') || 'Suppression d\'une opération',
                apply_transaction_correction: window.i18n.t('tool_apply_transaction_correction_title') || 'Correction d\'une opération',
                store_financial_fact: window.i18n.t('tool_store_financial_fact_title') || 'Mémorisation d\'une information',
                forget_financial_fact: window.i18n.t('tool_forget_financial_fact_title') || 'Oubli d\'une information',
                create_planned_transfer: window.i18n.t('tool_create_planned_transfer_title') || 'Enregistrement d\'un virement prévisionnel',
                trigger_bank_sync: window.i18n.t('tool_trigger_bank_sync_title') || 'Lancement d\'un relevé bancaire en ligne'
            };
            const friendlyName = actionNames[actionObj.action ?? ''] || window.escapeHtml(actionObj.action ?? '');

            // Résolution de l'état actuel (partagée avec le mini-diff des cartes)
            const currentEntityState = await this.resolveActionCurrentState(actionObj);

            // For planned transfer, ensure user sees default label, system category and date if omitted
            if (actionObj.action === 'create_planned_transfer') {
                actionObj.params = actionObj.params || {};
                if (!actionObj.params.description) {
                    actionObj.params.description = `Virement prévisionnel ${actionObj.params.from_account || ''} ➔ ${actionObj.params.to_account || ''}`.trim();
                }
                if (!actionObj.params.category) {
                    actionObj.params.category = 'Virement interne';
                }
                if (!actionObj.params.date_operation) {
                    actionObj.params.date_operation = new Date().toISOString().split('T')[0];
                }
            }

            let subtitleHtml = '';
            if (currentEntityState) {
                const nameOrDesc = currentEntityState.name || currentEntityState.description || currentEntityState.category_name;
                if (nameOrDesc) {
                    subtitleHtml = ` — <span style="color: var(--accent); font-weight:600;">${window.escapeHtml(String(nameOrDesc))}</span>`;
                }
            } else if (actionObj.params && (actionObj.params.name || actionObj.params.description)) {
                const nameOrDesc = actionObj.params.name || actionObj.params.description;
                subtitleHtml = ` — <span style="color: var(--accent); font-weight:600;">${window.escapeHtml(String(nameOrDesc))}</span>`;
            }

            let detailsHtml = `<strong>${window.i18n.tp('chat_modal_recommended_action', { action: friendlyName })}${subtitleHtml}</strong>`;
            const showComparison = !!currentEntityState;

            detailsHtml += `<table style="width:100%; margin-top:12px; border-collapse:collapse; font-size:12px;">`;
            if (showComparison) {
                detailsHtml += `<thead><tr>
                    <th style="text-align:left; padding:4px 8px; color:var(--text-muted);">${window.i18n.t('chat_modal_parameter')}</th>
                    <th style="text-align:left; padding:4px 8px; color:var(--text-muted);">${window.i18n.t('chat_th_before') || 'Actuel'}</th>
                    <th style="text-align:left; padding:4px 8px; color:var(--text-muted);">${window.i18n.t('chat_th_after') || 'Proposé'}</th>
                </tr></thead><tbody>`;
            } else {
                detailsHtml += `<thead><tr>
                    <th style="text-align:left; padding:4px 8px; color:var(--text-muted);">${window.i18n.t('chat_modal_parameter')}</th>
                    <th style="text-align:left; padding:4px 8px; color:var(--text-muted);">${window.i18n.t('chat_modal_proposed_value')}</th>
                </tr></thead><tbody>`;
            }

            const paramLabels: Record<string,string> = {
                id: window.i18n.t('field_label_id') || 'Identifiant',
                budget_id: window.i18n.t('field_label_budget_id') || 'ID Enveloppe',
                template_id: window.i18n.t('field_label_template_id') || 'ID Récurrence',
                name: window.i18n.t('field_label_name') || 'Nom',
                monthly_amount: window.i18n.t('field_label_amount') || 'Montant mensuel',
                amount: window.i18n.t('field_label_amount') || 'Montant',
                period: window.i18n.t('field_label_period') || 'Période',
                categories: window.i18n.t('field_label_categories') || 'Catégories',
                is_project: window.i18n.t('field_label_is_project') || 'Est un projet',
                is_closed: window.i18n.t('field_label_is_closed') || 'Est clôturé',
                is_active: window.i18n.t('field_label_is_active') || 'Est actif',
                note: window.i18n.t('field_label_note') || 'Note / Description',
                description: window.i18n.t('field_label_description') || 'Description',
                frequency: window.i18n.t('field_label_frequency') || 'Fréquence',
                category: window.i18n.t('field_label_category') || 'Catégorie',
                type: window.i18n.t('field_label_type') || 'Type',
                day_of_month: window.i18n.t('field_label_day_of_month') || 'Jour du mois',
                date_override: window.i18n.t('field_label_date_override') || 'Date spécifique',
                new_limit: window.i18n.t('field_label_new_limit') || 'Nouvelle limite',
                transaction_id: window.i18n.t('field_label_transaction_id') || "ID de l'opération",
                key: window.i18n.t('field_label_key') || 'Clé de mémoire',
                value: window.i18n.t('field_label_value') || 'Valeur à mémoriser',
                private_to_session: window.i18n.t('field_label_private_to_session') || 'Privé à cette conversation',
                from_account: window.i18n.t('field_label_from_account') || 'Compte source',
                to_account: window.i18n.t('field_label_to_account') || 'Compte destination',
                date_operation: window.i18n.t('field_label_date') || 'Date de l\'opération'
            };

            const valueTranslations: Record<string,string> = {
                monthly: window.i18n.t('period_monthly') || 'Mensuel',
                weekly: window.i18n.t('period_weekly') || 'Hebdomadaire',
                bimonthly: window.i18n.t('period_bimonthly') || 'Bi-mensuel',
                indefinite: window.i18n.t('period_indefinite') || 'Indéterminé',
                true: window.i18n.t('val_true') || 'Oui',
                false: window.i18n.t('val_false') || 'Non',
                Monthly: window.i18n.t('rec_monthly') || 'Mensuelle',
                Weekly: window.i18n.t('rec_weekly') || 'Hebdomadaire',
                Bimonthly: window.i18n.t('rec_bimonthly') || 'Tous les 2 mois'
            };

            const translateVal = (v:unknown) => {
                if (v === null || v === undefined) return '—';
                const s = String(v);
                if (valueTranslations[s] !== undefined) return valueTranslations[s];
                if (valueTranslations[s.toLowerCase()] !== undefined) return valueTranslations[s.toLowerCase()];
                return s;
            };

            for (const [key, val] of Object.entries(actionObj.params || {})) {
                let displayVal = val;
                if (Array.isArray(val)) displayVal = val.join(', ');
                else if (typeof val === 'object' && val !== null) displayVal = JSON.stringify(val);
                displayVal = translateVal(displayVal);

                const label = paramLabels[key] || key;

                if (showComparison) {
                    let oldVal = currentEntityState[key];
                    if (oldVal === undefined && key === 'new_limit') oldVal = currentEntityState['monthly_amount']; // Fallback limit
                    if (Array.isArray(oldVal)) oldVal = oldVal.join(', ');
                    oldVal = translateVal(oldVal);

                    const isIdKey = key === 'id' || key === 'budget_id' || key === 'template_id' || key === 'transaction_id';
                    const hasChanged = String(oldVal) !== String(displayVal);
                    const strikeStyle = (isIdKey || !hasChanged) ? 'none' : 'line-through';

                    detailsHtml += `<tr>
                        <td style="padding:6px 8px; font-weight:600; width:30%;">${window.escapeHtml(label)}</td>
                        <td style="padding:6px 8px; color:var(--text-muted); text-decoration:${strikeStyle}; width:35%;">${window.escapeHtml(String(oldVal))}</td>
                        <td style="padding:6px 8px; color:var(--accent); font-weight:600; width:35%;">${window.escapeHtml(String(displayVal))}</td>
                    </tr>`;
                } else {
                    detailsHtml += `<tr>
                        <td style="padding:6px 8px; font-weight:600; width:40%;">${window.escapeHtml(label)}</td>
                        <td style="padding:6px 8px; color:var(--accent); font-weight:600;">${window.escapeHtml(String(displayVal))}</td>
                    </tr>`;
                }
            }
            detailsHtml += `</tbody></table>`;

            showActionDetails(detailsHtml, () => this.applyGenericAiAction(txId, actionObj));
            return;
        }

        const descEl = document.getElementById('aiActionModalDesc');
        if (descEl) descEl.textContent = window.i18n.t('modal_ai_desc') || "L'IA propose de modifier la transaction suivante. Veuillez vérifier les changements avant d'appliquer.";

        let currentTx: Record<string,unknown> | null = null;
        try {
            const resp = await fetch(`/api/transactions/${txId}`);
            if (resp.ok) currentTx = await resp.json();
        } catch(e) {}

        const fieldLabels: Record<string,string> = { category: window.i18n.t('field_label_category'), description: window.i18n.t('field_label_description'), amount: window.i18n.t('field_label_amount'), date_operation: window.i18n.t('field_label_date') };

        let detailsHtml = `<strong>Transaction #${window.escapeHtml(String(actionObj.id))}</strong>`;
        if (currentTx?.description) detailsHtml += ` — <em>${window.escapeHtml(String(currentTx.description))}</em>`;
        detailsHtml += `<table style="width:100%; margin-top:12px; border-collapse:collapse; font-size:12px;">`;
        detailsHtml += `<thead><tr>
            <th style="text-align:left; padding:4px 8px; color:var(--text-muted);" data-i18n="chat_th_field">${window.i18n.t('chat_th_field')}</th>
            <th style="text-align:left; padding:4px 8px; color:var(--text-muted);" data-i18n="chat_th_before">${window.i18n.t('chat_th_before')}</th>
            <th style="text-align:left; padding:4px 8px; color:var(--text-muted);" data-i18n="chat_th_after">${window.i18n.t('chat_th_after')}</th>
        </tr></thead><tbody>`;

        for (const [key, newVal] of Object.entries(actionObj.updates || {})) {
            const label = fieldLabels[key] || key;
            const oldVal = currentTx ? (currentTx[key] != null ? window.escapeHtml(String(currentTx[key])) : '<em>vide</em>') : '...';
            detailsHtml += `<tr>
                <td style="padding:6px 8px; font-weight:600;">${window.escapeHtml(label)}</td>
                <td style="padding:6px 8px; color:var(--text-muted); text-decoration:line-through;">${oldVal}</td>
                <td style="padding:6px 8px; color:var(--accent); font-weight:600;">${window.escapeHtml(String(newVal ?? ''))}</td>
            </tr>`;
        }
        detailsHtml += `</tbody></table>`;

        showActionDetails(detailsHtml, () => this.applyAiAction(actionObj, txId));
    },

    getActiveUserName() {
        return (window.ProfileSessionStorage ? window.ProfileSessionStorage.getItem('omni_current_user') : sessionStorage.getItem('omni_current_user')) || '';
    },

    closeActionModal() {
        const modal = document.getElementById('aiActionModal');
        if (modal) modal.style.display = 'none';
    },

    applyAiAction(action:Action, id:Id) {
        return this.confirmAction(id || action._actionId, {
            ...action, action:'apply_transaction_correction', params:{transaction_id:action.id,updates:action.updates}
        }, true);
    },

    applyGenericAiAction(id:Id, action:Action) {
        return this.confirmAction(id, action, false);
    },

    async recordFeedback(message:string) {
        await fetch(`/api/chat/sessions/${this.activeSessionId}/system-message`, {
            method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({content:message, lang:window.i18n.lang || 'fr'})
        });
        await this.loadMessages();
        await window.app?.refreshSidebar?.();
    },

    async confirmAction(id:Id | undefined, action:Action, legacy:boolean) {
        const button = document.querySelector<HTMLButtonElement>('#aiActionConfirmBtn');
        if (!button) return;
        button.disabled = true;
        button.innerText = window.i18n.t('msg_applying') || 'Application...';
        try {
            const result = await submitChatAction(action,id,this.getActiveUserName());
            this.closeActionModal();
            if (result.already_applied) {
                await this.loadMessages();
                return;
            }
            const detail = legacy ? {action:action.action,entity_id:action.id} : {action:action.action};
            window.dispatchEvent(new CustomEvent('omnibank:data-changed',{detail}));
            const title = window.i18n.t(`tool_${action.action}_title`) || window.i18n.t(`tool_${action.action}`) || action.action || '';
            const feedback = legacy
                ? window.i18n.tp('chat_action_tx_updated_feedback',{id:action.id ?? ''})
                : window.i18n.tp('chat_action_success_feedback',{action:title});
            await this.recordFeedback(feedback);
        } catch (error) {
            const message = errorMessage(error);
            showInlineMessage(window.i18n.t('title_error') || 'Erreur', legacy ? window.i18n.tp('msg_edit_error',{error:message}) : message);
        } finally {
            button.disabled = false;
            button.innerText = window.i18n.t(legacy ? 'btn_validate_edit' : 'btn_validate') || 'Valider';
        }
    },

    async executeDirectAction(actionId:Id, actionObj:Action) {
        const btn = document.querySelector<HTMLButtonElement>(`button[data-action-id="${actionId}"]`);
        const bankSync = window.BankSyncView;
        // Relevé demandé depuis le chat : comme « Relever en ligne », cet appareil doit être déverrouillé
        if (actionObj.action === 'trigger_bank_sync' && bankSync && typeof bankSync.promptMasterPassword === 'function') {
            await bankSync.loadVaultStatus();
            if (!(bankSync.vaultStatus && bankSync.vaultStatus.is_unlocked && bankSync.getVaultToken())) {
                const pw = await bankSync.promptMasterPassword(
                    window.i18n.t('bank_sync_run_background_btn') || 'Relever en ligne',
                    window.i18n.t('bank_sync_vault_prompt_msg') || 'Entrez votre mot de passe maître pour autoriser le relevé en tâche de fond :',
                    { forSync: true, forcePrompt: true }
                );
                if (!pw) return;
            }
        }
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<span class="spinner-border-sm" style="width:12px; height:12px; border:2px solid; border-right-color:transparent; border-radius:50%; animation: spin 0.75s linear infinite; display: inline-block; vertical-align: middle; margin-right: 6px;"></span>${window.i18n.t('chat_sync_in_progress') || 'Synchronisation en cours...'}`;
        }

        try {
            const token = bankSync?.getVaultToken?.();
            const result = await submitChatAction({...actionObj, params:actionObj.params || {}},actionId,this.getActiveUserName(),token);
            if (result.already_applied) {
                await this.loadMessages();
                return;
            }
            // Le relevé part : les boutons « Relever en ligne » le suivent jusqu'au bout
            if (actionObj.action === 'trigger_bank_sync' && bankSync && typeof bankSync._startSyncPollingTracker === 'function') {
                bankSync.setButtonsState('syncing');
                bankSync._startSyncPollingTracker();
            }

            if (btn) {
                btn.innerHTML = `✔ ${window.i18n.t('chat_sync_success_btn') || 'Relevé lancé avec succès'}`;
                btn.style.background = 'var(--success, #28a745)';
                btn.style.borderColor = 'var(--success, #28a745)';
            }

            // Zero F5 custom event & views refresh
            window.dispatchEvent(new CustomEvent('omnibank:data-changed', {
                detail: { action: actionObj.action }
            }));

            const actionTitle = window.i18n.t(`tool_${actionObj.action}_title`) || window.i18n.t(`tool_${actionObj.action}`) || actionObj.action || '';
            const successMsg = window.i18n.tp
                ? window.i18n.tp('chat_action_sync_success_feedback', { action: actionTitle })
                : `✅ L'action **${actionTitle}** a été exécutée avec succès. Le relevé bancaire et le rapprochement Auto-Pilote sont en cours en arrière-plan.`;
            await this.recordFeedback(successMsg);
        } catch (error) {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<span style="margin-right: 4px;">🏦</span>${window.i18n.t('chat_btn_sync_retry') || 'Réessayer la synchronisation'}`;
            }
            showInlineMessage(window.i18n.t('title_error') || 'Erreur', errorMessage(error));
        }
    }
});
