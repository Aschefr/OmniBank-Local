import {showCloseSeries} from './CloseSeries';
import {showEditSeries, type SeriesUpdate} from './EditSeries';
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

        showCloseSeries({
            description: `${tpl.description} (${formatCurrency(tpl.displayAmount || tpl.amount)})`,
            today: todayStr, monthEnd: endOfMonthStr, t: key => window.i18n.t(key),
            save: async date => {
                try {
                    const res = await API.post<{action_id?: number}>(`/api/recurrences/${templateId}/close`, {closure_date: date});
                    await window.app.refreshSidebar();
                    await this.loadData();
                    showUndoToast(window.i18n.t('rec_closed_success'), res.action_id, () => this.loadData());
                    return true;
                } catch (error) {
                    console.error(error);
                    showToast("Erreur lors de la clôture de l'abonnement", "error");
                    return false;
                }
            },
        });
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

        showEditSeries({
            series:tpl, initiallyClosed:initialIsClosed, accounts, categories:this.categories,
            description:`${tpl.description} (${formatCurrency(tpl.displayAmount || tpl.amount)})`,
            t:key => window.i18n.t(key), save:update => this.saveEditModal(templateId, update),
        });
    },

    async saveEditModal(templateId: number, payload: SeriesUpdate) {
        try {
            // 1. Put updates to DB
            const res = await API.put<{action_id?: number}>(`/api/recurrences/${templateId}`, payload);

            // 2. Trigger automatic recurrence generation to regenerate future instances
            await API.post('/api/recurrences/generate_to_end_of_year');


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
            return true;
        } catch (e) {
            console.error(e);
            showToast("Erreur lors de la mise à jour de la récurrence", "error");
            return false;
        }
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
