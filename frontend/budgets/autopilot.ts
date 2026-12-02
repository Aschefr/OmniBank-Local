import {mountBudgetRecommendations,type BudgetStrip} from './BudgetRecommendations';
import {controllerMethods} from '../controllerMethods';
import {errorMessage} from '../banking/vault';

interface Suggestion {
    type:string; suggested_amount?:number; current_amount?:number; name:string; categories?:string[];
    decision_id:number; dismissed_at?:string; justification?:string;
}
interface HistoryItem extends Suggestion { amount?:number; created_at?:string; engine?:string; is_autonomous?:boolean }
export interface Notice {created:boolean;old_amount?:number;amount:number;budget_id:number;name:string;categories:string[]}
interface Status {held_back?:string[];last_run_at?:string;is_enabled?:boolean;is_cold_start?:boolean;active_envelopes_count?:number}
interface Config extends Record<string,unknown> { budget_suggestion_engine?:string; ollama_url?:string }
interface Budget {id:number;name:string;is_closed?:boolean}
interface Host {
    budgets:Budget[]; statusData?:{budgets:Budget[]}; sg?:{source:string};
    autoNoticeItems:Notice[]; autopilotStatus:Status; autopilotConfig:Config;
    _aiAnalyzingPct:number; _aiAnalyzingStep:string; _isAiAnalyzing:boolean; _analyzingEngine:string;
    _confirmingClearHistory:boolean; _clearHistoryTimeout?:number; _dismissedItemsCount:number; _currentHistoryTab:string;
    showDetail(id:number,name:string,year:number,month:number):void;
    renderStatus():void; closeSuggestions():void; openAutopilotSuggestions():Promise<void>;
    loadBudgets():Promise<void>; loadAllStatuses():Promise<void>;
}

export function aiEnabled(config:Config = {}) {
    const flags = [config.enable_ai,window.app?.config?.enable_ai,window.BudgetsView?.aiEnabled];
    return flags.some(value => value === true || value === 'true');
}

function dismissBudgetDialogs(event: KeyboardEvent) {
    if (event.key === 'Escape') {
        document.getElementById('budgetAutomationsModal')?.remove();
        document.getElementById('budgetDismissedSuggestionsModal')?.remove();
    }
}

function bindModalDismissal(modal:HTMLElement) {
    modal.onclick = event => { if (event.target === modal) modal.remove(); };
    document.addEventListener('keydown', dismissBudgetDialogs);
}

export function suggestionImpact(suggestions:Pick<Suggestion,'type'|'current_amount'|'suggested_amount'>[]) {
    const creations = suggestions.filter(s => s.type === 'creation');
    const recalibs = suggestions.filter(s => s.type !== 'creation');
    const creationsTotal = creations.reduce((acc, s) => acc + (s.suggested_amount || 0), 0);
    const recalibOldTotal = recalibs.reduce((acc, s) => acc + (s.current_amount || 0), 0);
    const recalibNewTotal = recalibs.reduce((acc, s) => acc + (s.suggested_amount || 0), 0);
    const recalibDelta = recalibNewTotal - recalibOldTotal;
    const netTotalImpact = creationsTotal + recalibDelta;

    const creationsCount = creations.length;
    const recalibsCount = recalibs.length;

    return {creationsTotal, recalibOldTotal, recalibNewTotal, recalibDelta, netTotalImpact, creationsCount, recalibsCount};
}

export const budgetAutopilot = controllerMethods<Host>()({
    autopilotSuggestions: [] as Suggestion[],
    _reviewFilter: 'all',

    async loadAutopilotSuggestions() {
        try {
            const [data, cfg, autoStatus, autoNotice] = await Promise.all([
                API.get<Suggestion[]>('/api/budgets/autopilot/suggestions'),
                API.get<Config>('/api/config/').catch((): Config => ({})),
                API.get<Status>('/api/budgets/autopilot/status').catch((): Status => ({})),
                API.get<{items?:Notice[]}>('/api/budgets/autopilot/auto-notice').catch((): {items?:Notice[]} => ({}))
            ]);
            this.autoNoticeItems = autoNotice?.items || [];
            this.autopilotSuggestions = Array.isArray(data) ? data : [];
            this.autopilotConfig = cfg || {};
            this.autopilotStatus = autoStatus || {};
            return this.autopilotSuggestions;
        } catch (err) {
            console.error('[Budgets Recommendations] Erreur chargement suggestions:', err);
            this.autopilotSuggestions = [];
            return [];
        }
    },

    _formatRelativeTime(isoDateStr:string) {
        if (!isoDateStr) return null;
        try {
            const d = new Date(isoDateStr);
            if (isNaN(d.getTime())) return null;
            const now = new Date();
            const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
            if (diffSec < 45) return window.i18n.t('budget_auto_time_just_now') || "à l'instant";
            if (diffSec < 3600) {
                const mins = Math.max(1, Math.floor(diffSec / 60));
                return `il y a ${mins} min`;
            }
            if (diffSec < 86400) {
                const hours = Math.floor(diffSec / 3600);
                return `il y a ${hours}h`;
            }
            const days = Math.floor(diffSec / 86400);
            if (days === 1) return 'hier';
            if (days < 7) return `il y a ${days} jours`;
            return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
        } catch {
            return null;
        }
    },

    async dismissAllAutopilotSuggestions(selectedIds:number[] | null = null) {
        try {
            const payload = selectedIds ? { decision_ids: selectedIds } : null;
            const res = await API.post<{count:number}>('/api/budgets/autopilot/suggestions/dismiss-all', payload);
            const count = res.count || (selectedIds ? selectedIds.length : this.autopilotSuggestions.length);

            const template = window.i18n.t('budget_suggestions_all_dismissed_toast') || "{count} recommandation(s) écartée(s) ce mois-ci";
            showToast(template.replace('{count}', String(count)), 'info');

            if (this.sg && this.sg.source === 'autopilot') this.closeSuggestions();

            await this.loadAutopilotSuggestions();
            this.renderStatus();
        } catch (err) {
            console.error('[Budgets Recommendations] Erreur rejet groupé:', err);
            showToast(errorMessage(err) || 'Erreur lors du rejet groupé', 'error');
        }
    },

    async dismissAllAutopilotSuggestionsWithConfirm(selectedIds:number[] | null = null) {
        const confirmMsg = window.i18n.t('budget_auto_confirm_dismiss_all') ||
            "Écarter toutes les recommandations pour ce mois-ci ?\n\nCes propositions ne seront plus suggérées ce mois-ci, mais restent réactivables à tout moment dans l'Historique / Suggestions écartées.";
        if (!confirm(confirmMsg)) {
            return;
        }
        await this.dismissAllAutopilotSuggestions(selectedIds);
    },

    // ─── Bandeau Compact 1-Ligne (Option A) ──────────────────────────────────
    renderRecommendations(host=document.getElementById('budgetRecommendations')) {
        if (!host) return;
        const cfg=this.autopilotConfig;
        const creation=(cfg?.enable_budget_creation_suggestions ?? 'true')==='true';
        const recalibration=(cfg?.enable_budget_recalibration_suggestions ?? 'true')==='true';
        const budgets=this.budgets?.length ? this.budgets : this.statusData?.budgets;
        const lastRun=this.autopilotStatus?.last_run_at;
        const time=lastRun ? this._formatRelativeTime(lastRun) || '' : '';
        const suggestions=this.autopilotSuggestions || [];
        let strip:BudgetStrip|null=null;
        if (this._isAiAnalyzing) {
            strip={kind:'analysis',deterministic:this._analyzingEngine==='deterministic',step:this._aiAnalyzingStep,percent:this._aiAnalyzingPct || 40};
        } else if (suggestions.length) {
            strip={kind:'proposals',count:suggestions.length,impact:suggestionImpact(suggestions),lastRun:time};
        } else if ((creation || recalibration) && budgets?.some(b=>!b.is_closed)) {
            strip={kind:'monitor',collapsed:window.ProfileStorage?.get('budget_monitoring_strip_collapsed')==='true',lastRun:time,
                descriptionKey:creation && recalibration ? 'budget_auto_active_monitoring_desc' : creation ? 'budget_auto_active_monitoring_creation_only' : 'budget_auto_active_monitoring_recalib_only'};
        }
        mountBudgetRecommendations(host,{
            strip,items:this.autoNoticeItems || [],held:this.autopilotStatus?.held_back || [],money:formatCurrency,
            t:(key,params)=>params ? window.i18n.tp(key,params) : window.i18n.t(key),
            history:tab=>this.openDismissedSuggestionsModal(tab),refresh:()=>this.triggerAutopilotAnalysis(),toggle:()=>this.toggleMonitoringStrip(),
            dismissAll:()=>this.dismissAllAutopilotSuggestionsWithConfirm(),review:()=>this.openAutopilotSuggestions(),
            openEnvelope:id=>this.openAutoNoticeEnvelope(id),acknowledge:()=>this.dismissAutoNotice(),
        });
    },

    toggleMonitoringStrip() {
        const key='budget_monitoring_strip_collapsed';
        const collapsed=window.ProfileStorage?.get(key)==='true';
        window.ProfileStorage?.set(key,String(!collapsed));
        this.renderRecommendations();
    },

    async openReviewModalForBudget(budgetId:number) {
        await this.openAutopilotSuggestions();
        const row = document.querySelector(`#sgPanel .sg-item[data-sg-target="${budgetId}"]`);
        if (row) {
            const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            row.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
            row.classList.add('sg-item--focus');
            setTimeout(() => row.classList.remove('sg-item--focus'), 2400);
        }
    },

    // ─── Modale des Automatismes ⚙️ ──────────────────────────────────────────
    async openBudgetAutomationsModal() {
        const existing = document.getElementById('budgetAutomationsModal');
        if (existing) existing.remove();

        let cfg:Config = {};
        let autoStatus:Status = {};
        try {
            [cfg, autoStatus] = await Promise.all([
                API.get<Config>('/api/config/'),
                API.get<Status>('/api/budgets/autopilot/status').catch((): Status => ({}))
            ]);
            this.autopilotStatus = autoStatus || {};
        } catch (err) {
            console.error('[Budgets] Erreur chargement config/statut automatismes:', err);
        }

        const isAutopilotActive = (autoStatus?.is_enabled ?? (cfg.auto_pilot_enabled === 'true' || cfg.auto_pilot_enabled === true)) ?? false;
        const isAiEnabled = aiEnabled(cfg);
        const isEnableCreation = (cfg.enable_budget_creation_suggestions ?? 'true') === 'true';
        const isAutoCreate = (cfg.auto_create_budget_envelopes ?? 'false') === 'true';
        const isEnableRecalib = (cfg.enable_budget_recalibration_suggestions ?? 'true') === 'true';
        const isAutoApply = (cfg.auto_apply_budget_suggestions ?? 'false') === 'true';
        const currentEngine = isAiEnabled ? (cfg.budget_suggestion_engine || 'deterministic') : 'deterministic';

        const isEnableCreationAp = isAutopilotActive && isEnableCreation;
        const isAutoCreateAp = isAutopilotActive && isAutoCreate;
        const isEnableRecalibAp = isAutopilotActive && isEnableRecalib;
        const isAutoApplyAp = isAutopilotActive && isAutoApply;

        const apBadgeHtml = `
            <span class="badge" title="${window.i18n.t('autopilot_badge_driven_hint') || 'Cet automatisme est actuellement actif sous le contrôle de l\'Auto-Pilote.'}" style="font-size: 12px; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); display: inline-flex; align-items: center; gap: 4px;">
                🤖 ${window.i18n.t('autopilot_badge_driven') || 'Auto-Pilote'}
            </span>
        `;

        const lastRunIso = autoStatus?.last_run_at;
        const relativeLastRun = lastRunIso ? this._formatRelativeTime(lastRunIso) : null;
        const fullDateLastRun = lastRunIso ? new Date(lastRunIso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
        const isColdStart = autoStatus?.is_cold_start ?? false;
        const activeEnvelopes = autoStatus?.active_envelopes_count ?? 0;

        const modal = document.createElement('div');
        modal.id = 'budgetAutomationsModal';
        modal.className = 'modal-overlay';
        modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; overflow-y: auto; padding: clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px); box-sizing: border-box;';

        bindModalDismissal(modal);

        const title = window.i18n.t('budget_automations_title') || 'Automatismes des enveloppes budgétaires';
        const desc = window.i18n.t('budget_automations_desc') || 'Configurez les suggestions autonomes de création et de recalibrage de vos enveloppes.';

        modal.innerHTML = `
            <div class="modal budget-automations-modal" style="width: 96%; max-width: 640px; min-width: 0; max-height: min(90vh, 90dvh); display: flex; flex-direction: column; background: var(--bg-surface); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 14px; box-shadow: var(--shadow-md); padding: 0; overflow: hidden; animation: modalFadeIn 0.3s ease;">

                <!-- Pinned Header -->
                <div class="automations-modal-header budget-automations-modal-header">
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
                    <button type="button" class="modal-close-btn" onclick="document.getElementById('budgetAutomationsModal')?.remove()" aria-label="${window.i18n.t('btn_close') || 'Fermer'}" title="${window.i18n.t('btn_close') || 'Fermer'}">✕</button>
                </div>

                <!-- Form wrapping scrollable body + pinned footer -->
                <form id="budgetAutomationsForm" onsubmit="event.preventDefault(); window.BudgetsView.saveBudgetAutomationsConfig();" style="display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: hidden; margin: 0;">

                    <!-- Scrollable Body -->
                    <div class="budget-automations-body" style="flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: clamp(14px, 3vw, 20px) clamp(16px, 3.5vw, 24px); display: flex; flex-direction: column; gap: 14px; scrollbar-width: thin;">

                        <!-- Bloc Statut Temporel & Cadence -->
                        <div class="budget-automations-status-card" style="padding: 12px 14px; border-radius: 10px; border: 1px solid var(--border-color); background: rgba(var(--accent-rgb, 59, 130, 246), 0.05); display: flex; flex-direction: column; gap: 10px;">
                            <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
                                <span style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; gap: 6px;">
                                    <span>⏱️</span> <span>${window.i18n.t('budget_auto_schedule_title') || 'Planification & Cadence d\'exécution'}</span>
                                </span>
                                <span style="font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 12px; background: rgba(16, 185, 129, 0.15); color: #10b981; display: inline-flex; align-items: center; gap: 5px;">
                                    <span style="width: 6px; height: 6px; border-radius: 50%; background: #10b981; display: inline-block;"></span>
                                    ${lastRunIso ? (window.i18n.t('budget_auto_badge_up_to_date') || 'À jour') : 'En attente d\'analyse'}
                                </span>
                            </div>

                            <div style="font-size: 12px; color: var(--text-main); display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap;">
                                <strong style="color: var(--text-muted);">${window.i18n.t('budget_auto_last_run_label') || 'Dernière analyse exécutée'} :</strong>
                                <span>${lastRunIso ? `<strong>${relativeLastRun}</strong> (${fullDateLastRun})` : (window.i18n.t('budget_auto_last_run_never') || 'Aucune analyse récente enregistrée')}</span>
                            </div>

                            <div style="font-size: 12px; color: ${isColdStart ? 'var(--accent)' : 'var(--text-muted)'}; background: var(--bg-surface); padding: 8px 10px; border-radius: 6px; border: 1px solid var(--border-color); line-height: 1.4;">
                                ${isColdStart
                                    ? window.i18n.tp('budget_auto_mode_cold_start', { count: activeEnvelopes })
                                    : window.i18n.tp('budget_auto_mode_monitoring', { count: activeEnvelopes })
                                }
                            </div>

                            <div style="font-size: 12px; color: var(--text-muted); display: flex; flex-direction: column; gap: 4px; border-top: 1px dashed var(--border-color); padding-top: 8px;">
                                <div style="font-weight: 700; color: var(--text-main); margin-bottom: 2px;">${window.i18n.t('budget_auto_triggers_title') || 'Quand s\'exécutent les automatisations ?'}</div>
                                <div>${window.i18n.t('budget_auto_trigger_import') || '🔁 En continu : environ chaque minute, l\'analyse de fond cherche les nouvelles catégories régulières et vérifie les alertes d\'enveloppes.'}</div>
                                <div>${window.i18n.t('budget_auto_trigger_month') || '📅 À chaque nouvelle période (cycle de paie, ou mois en mode organisation) : repère les plafonds à revoir.'}</div>
                                <div>${window.i18n.t('budget_auto_trigger_startup') || '💻 Au lancement de l\'application : première analyse environ 15 secondes après le démarrage, avec rattrapage si une période a été manquée.'}</div>
                                <div>${window.i18n.t('budget_auto_trigger_manual') || '🚀 <strong>À la demande</strong> : immédiat en cliquant sur « Lancer une analyse maintenant ».'}</div>
                            </div>
                        </div>

                        <!-- Section 1 : Suggestions de création d'enveloppes (Volet A) -->
                        <div style="padding: 13px 14px; border-radius: 10px; border: ${isEnableCreationAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isEnableCreationAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isEnableCreationAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; display: flex; flex-direction: column; gap: 12px; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_enable_budget_creation_suggestions" ${isEnableCreation ? 'checked' : ''} onchange="window.BudgetsView.updateBudgetAutomationsDependencies()" style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isEnableCreationAp ? '#10b981' : 'var(--accent)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>✨</span> <span>${window.i18n.t('budget_auto_enable_creation_title') || "Suggestions de création d'enveloppes"}</span></span>
                                        ${isEnableCreationAp ? apBadgeHtml : ''}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n.t('budget_auto_enable_creation_desc') || "Détecte les dépenses régulières orphelines (au moins 2 mois d'historique) et suggère de nouvelles enveloppes."}
                                    </div>
                                </div>
                            </label>

                            <!-- Branche dépendante : Moteur de suggestion + Auto-création -->
                            <div id="branch_auto_create" style="margin-left: clamp(8px, 2vw, 16px); border-left: 2px solid ${isEnableCreationAp ? '#10b981' : 'var(--accent)'}; padding-left: clamp(8px, 2vw, 14px); display: flex; flex-direction: column; gap: 10px; transition: opacity 0.2s ease, border-color 0.2s ease;">

                                <!-- Sélecteur de moteur : Déterministe vs IA -->
                                <div id="box_engine_budget_suggestions" style="padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-surface); transition: opacity 0.2s ease;">
                                    <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin-bottom: 4px;">
                                        <span style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; gap: 6px;">
                                            <span>🧠</span> <span>${window.i18n.t('budget_auto_engine_title') || 'Moteur de découverte des enveloppes'}</span>
                                        </span>
                                        <span id="ollama_status_badge" style="font-size: 12px; font-weight: 600; padding: 2px 7px; border-radius: 4px; background: rgba(148, 163, 184, 0.15); color: var(--text-muted); white-space: nowrap;">
                                            ${!isAiEnabled
                                                ? (window.i18n.t('budget_auto_engine_ai_disabled') || '⚪ IA désactivée')
                                                : (cfg.ollama_url ? '⏳ Connexion à l\'IA...' : (window.i18n.t('budget_auto_engine_ai_unconfigured') || 'IA non configurée'))}
                                        </span>
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 8px; line-height: 1.4;">
                                        ${window.i18n.t('budget_auto_engine_desc') || 'Choisissez comment les dépenses orphelines sont analysées et regroupées.'}
                                    </div>

                                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px;">
                                        <label id="engine_lbl_deterministic" style="display: flex; align-items: flex-start; gap: 8px; padding: 9px 10px; border-radius: 6px; border: 1.5px solid ${currentEngine === 'deterministic' ? 'var(--accent)' : 'var(--border-color)'}; background: ${currentEngine === 'deterministic' ? 'rgba(var(--accent-rgb), 0.08)' : 'transparent'}; cursor: pointer; transition: all 0.2s ease;">
                                            <input type="radio" name="budget_suggestion_engine" value="deterministic" ${currentEngine === 'deterministic' ? 'checked' : ''} onchange="window.BudgetsView._selectEngineInModal('deterministic')" style="margin-top: 2px; accent-color: var(--accent); cursor: pointer;">
                                            <div style="flex: 1; min-width: 0;">
                                                <div style="font-size: 12px; font-weight: 700; color: var(--text-main);">⚙️ ${window.i18n.t('budget_auto_engine_deterministic') || 'Déterministe (Sans IA)'}</div>
                                                <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px; line-height: 1.3;">${window.i18n.t('budget_auto_engine_deterministic_desc') || '100% hors-ligne, calculé directement sur vos dépenses réelles.'}</div>
                                            </div>
                                        </label>

                                        <label id="engine_lbl_ai" style="display: flex; align-items: flex-start; gap: 8px; padding: 9px 10px; border-radius: 6px; border: 1.5px solid ${currentEngine === 'ai' ? 'var(--accent)' : 'var(--border-color)'}; background: ${currentEngine === 'ai' ? 'rgba(var(--accent-rgb), 0.08)' : 'transparent'}; cursor: ${isAiEnabled ? 'pointer' : 'not-allowed'}; opacity: ${isAiEnabled ? '1' : '0.45'}; transition: all 0.2s ease;" ${!isAiEnabled ? `title="${window.i18n.t('budget_auto_engine_ai_disabled_hint') || 'Activable dans Configuration > IA'}"` : ''}>
                                            <input type="radio" name="budget_suggestion_engine" value="ai" ${currentEngine === 'ai' ? 'checked' : ''} ${!isAiEnabled ? 'disabled' : ''} onchange="window.BudgetsView._selectEngineInModal('ai')" style="margin-top: 2px; accent-color: var(--accent); cursor: ${isAiEnabled ? 'pointer' : 'not-allowed'};">
                                            <div style="flex: 1; min-width: 0;">
                                                <div style="font-size: 12px; font-weight: 700; color: var(--text-main);">🤖 ${window.i18n.t('budget_auto_engine_ai') || 'Assisté par IA'}</div>
                                                <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px; line-height: 1.3;">${window.i18n.t('budget_auto_engine_ai_desc') || 'Regroupement sémantique multi-catégories via votre modèle d\'IA local.'}</div>
                                                ${!isAiEnabled ? `<div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; font-style: italic;">⚪ ${window.i18n.t('budget_auto_engine_ai_disabled_hint') || 'Activable dans Configuration > IA'}</div>` : ''}
                                            </div>
                                        </label>
                                    </div>

                                    <div style="display: flex; justify-content: flex-end; margin-top: 8px;">
                                        <button type="button" class="btn btn-secondary" onclick="window.BudgetsView.triggerAutopilotAnalysis(); document.getElementById('budgetAutomationsModal')?.remove();" style="display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; padding: 5px 12px; border-radius: 6px;" title="Lancer immédiatement une recherche et un calcul de suggestions">
                                            <span>🚀</span> <span>${window.i18n.t('budget_auto_btn_run_analysis_now') || 'Lancer une analyse maintenant'}</span>
                                        </button>
                                    </div>
                                </div>

                                <!-- Auto-création -->
                                <div id="box_auto_create_budget_envelopes" style="padding: 10px 12px; border-radius: 8px; border: ${isAutoCreateAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isAutoCreateAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-surface)'}; box-shadow: ${isAutoCreateAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                                    <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                        <input type="checkbox" id="cfg_auto_create_budget_envelopes" ${isAutoCreate ? 'checked' : ''} style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isAutoCreateAp ? '#10b981' : 'var(--accent)'}; cursor: pointer;">
                                        <div style="flex: 1; min-width: 0;">
                                            <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                                <span>${window.i18n.t('budget_auto_create_title') || 'Auto-création sans validation'}</span>
                                                <div style="display: flex; align-items: center; gap: 6px;">
                                                    ${isAutoCreateAp ? apBadgeHtml : ''}
                                                    <span style="font-size: 12px; font-weight: 600; padding: 2px 7px; border-radius: 4px; background: rgba(245, 158, 11, 0.15); color: #f59e0b; white-space: nowrap;">${window.i18n.t('budget_auto_badge_autonomous') || 'Option autonome'}</span>
                                                </div>
                                            </div>
                                            <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                                ${window.i18n.t('budget_auto_create_desc') || 'Crée automatiquement les enveloppes des catégories régulières détectées, sans confirmation, y compris les propositions en attente. Une catégorie que vous retirez d\'une enveloppe revient comme simple proposition.'}
                                            </div>
                                        </div>
                                    </label>
                                </div>
                            </div>
                        </div>

                        <!-- Section 2 : Suggestions de recalibrage mensuel (Volet B) -->
                        <div style="padding: 13px 14px; border-radius: 10px; border: ${isEnableRecalibAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isEnableRecalibAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isEnableRecalibAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; display: flex; flex-direction: column; gap: 12px; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_enable_budget_recalibration_suggestions" ${isEnableRecalib ? 'checked' : ''} onchange="window.BudgetsView.updateBudgetAutomationsDependencies()" style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isEnableRecalibAp ? '#10b981' : 'var(--accent)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>📊</span> <span>${window.i18n.t('budget_auto_enable_recalib_title') || 'Suggestions de plafonds à revoir'}</span></span>
                                        ${isEnableRecalibAp ? apBadgeHtml : ''}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n.t('budget_auto_enable_recalib_desc') || 'Signale les enveloppes mensuelles dépassées, ou utilisées à moins de 60 %, trois périodes de suite, et propose un plafond arrondi à 5 €. Rien n\'est appliqué sans vous.'}
                                    </div>
                                </div>
                            </label>

                            <!-- Branche dépendante : Auto-application -->
                            <div id="branch_auto_apply" style="margin-left: clamp(8px, 2vw, 16px); border-left: 2px solid ${isEnableRecalibAp ? '#10b981' : 'var(--accent)'}; padding-left: clamp(8px, 2vw, 14px); display: flex; flex-direction: column; gap: 8px; transition: opacity 0.2s ease, border-color 0.2s ease;">
                                <div id="box_auto_apply_budget_suggestions" style="padding: 10px 12px; border-radius: 8px; border: ${isAutoApplyAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isAutoApplyAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-surface)'}; box-shadow: ${isAutoApplyAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                                    <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                        <input type="checkbox" id="cfg_auto_apply_budget_suggestions" ${isAutoApply ? 'checked' : ''} style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isAutoApplyAp ? '#10b981' : 'var(--accent)'}; cursor: pointer;">
                                        <div style="flex: 1; min-width: 0;">
                                            <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                                <span>${window.i18n.t('budget_auto_apply_title') || 'Plafonds qui suivent les récurrences'}</span>
                                                <div style="display: flex; align-items: center; gap: 6px;">
                                                    ${isAutoApplyAp ? apBadgeHtml : ''}
                                                    <span style="font-size: 12px; font-weight: 600; padding: 2px 7px; border-radius: 4px; background: rgba(245, 158, 11, 0.15); color: #f59e0b; white-space: nowrap;">${window.i18n.t('budget_auto_badge_autonomous') || 'Option autonome'}</span>
                                                </div>
                                            </div>
                                            <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                                ${window.i18n.t('budget_auto_apply_desc') || 'Quand le montant d\'une charge récurrente change, ajuste le plafond de l\'enveloppe mensuelle ou annuelle qui la suit. Les plafonds proposés ci-dessus restent toujours à valider.'}
                                            </div>
                                            <div style="font-size: 12px; color: var(--text-muted); margin-top: 4px; line-height: 1.35;">
                                                ${window.i18n.t('budget_auto_apply_warning') || '💡 Historique et annulation en 1 clic disponibles dans le Centre de Contrôle Auto-Pilote'}
                                            </div>
                                        </div>
                                    </label>
                                </div>
                            </div>
                        </div>

                        <!-- Section 3 : Seuil plancher minimum -->
                        <div style="padding: 13px 14px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-base); display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
                            <div style="flex: 1; min-width: 220px;">
                                <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; gap: 6px;">
                                    <span>🎯</span> <span>${window.i18n.t('budget_min_threshold_title') || 'Seuil plancher minimal (€)'}</span>
                                </div>
                                <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                    ${window.i18n.t('budget_min_threshold_desc') || 'Montant plancher minimal pour une enveloppe (défaut : 1 €). Empêche les enveloppes à 0 € sans gonfler artificiellement vos petits montants.'}
                                </div>
                            </div>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <input type="number" id="cfg_budget_minimum_threshold" class="inline-input" value="${cfg.budget_minimum_threshold ?? '1.0'}" min="1" step="1" style="width: 80px; text-align: right; padding: 4px 8px; font-size: 13px; font-weight: 600; border-radius: 6px;">
                                <span style="font-size: 13px; color: var(--text-muted); font-weight: 600;">€</span>
                            </div>
                        </div>

                        <!-- Bloc Historique des Actions Automatiques Récentes (Discret / Dépliable en bas) -->
                        <div id="boxRecentAutomationsContainer" class="budget-automations-recent-box" style="padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-base); display: flex; flex-direction: column; gap: 6px; transition: all 0.2s ease;">
                            <div style="display: flex; align-items: center; justify-content: space-between; cursor: pointer; user-select: none; gap: 8px;" onclick="window.BudgetsView.toggleRecentAutomationsList()" title="${window.i18n.t('budget_auto_recent_actions_desc') || 'Actions appliquées automatiquement par vos réglages d\'automatismes.'}">
                                <span style="font-size: 12px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; gap: 6px; min-width: 0;">
                                    <span>📜</span> <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${window.i18n.t('budget_auto_recent_actions_title') || 'Dernières actions automatiques'}</span>
                                    <span id="recentAutomationsCountBadge" style="font-size: 12px; font-weight: 600; padding: 1px 6px; border-radius: 10px; background: rgba(var(--accent-rgb, 59, 130, 246), 0.12); color: var(--accent); display: none;">0</span>
                                </span>
                                <span id="recentAutomationsToggleIcon" style="font-size: 12px; color: var(--text-muted); transition: transform 0.2s ease; flex-shrink: 0;">►</span>
                            </div>
                            <div id="recentAutomationsList" style="display: none; flex-direction: column; gap: 6px; margin-top: 4px; max-height: 240px; overflow-y: auto; padding-right: 2px; scrollbar-width: thin;">
                                <div style="font-size: 12px; color: var(--text-muted); text-align: center; padding: 10px;">
                                    <span>⏳ Chargement...</span>
                                </div>
                            </div>
                        </div>

                    </div>

                    <!-- Pinned Footer -->
                    <div class="modal-footer-pinned budget-automations-modal-footer">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('budgetAutomationsModal')?.remove()">
                            ${window.i18n.t('btn_cancel') || 'Annuler'}
                        </button>
                        <button type="submit" class="btn btn-primary" style="font-weight: 600;">
                            ${window.i18n.t('btn_save') || 'Enregistrer'}
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);
        this.updateBudgetAutomationsDependencies();
        this._loadRecentAutomationsInModal();

        // Sondage asynchrone du statut Ollama pour l'indicateur visuel (uniquement si l'IA est activée)
        if (isAiEnabled && cfg.ollama_url) {
            fetch('/api/config/ollama/models', { signal: AbortSignal.timeout ? AbortSignal.timeout(2500) : undefined })
                .then(r => r.ok ? r.json() : { reachable: false })
                .then(d => {
                    const badge = document.getElementById('ollama_status_badge');
                    if (!badge) return;
                    if (d.reachable !== false) {
                        badge.style.background = 'rgba(16, 185, 129, 0.15)';
                        badge.style.color = '#10b981';
                        badge.textContent = '🟢 ' + (window.i18n.t('budget_auto_engine_ai_online') || 'IA connectée');
                    } else {
                        badge.style.background = 'rgba(245, 158, 11, 0.15)';
                        badge.style.color = '#f59e0b';
                        badge.textContent = '🟠 ' + (window.i18n.t('budget_auto_engine_ai_offline') || 'IA indisponible');
                    }
                })
                .catch(() => {
                    const badge = document.getElementById('ollama_status_badge');
                    if (badge) {
                        badge.style.background = 'rgba(245, 158, 11, 0.15)';
                        badge.style.color = '#f59e0b';
                        badge.textContent = '🟠 ' + (window.i18n.t('budget_auto_engine_ai_offline') || 'IA indisponible');
                    }
                });
        }
    },

    async _loadRecentAutomationsInModal() {
        const listEl = document.getElementById('recentAutomationsList');
        const badgeEl = document.getElementById('recentAutomationsCountBadge');
        if (!listEl) return;

        try {
            const history = await API.get<HistoryItem[]>('/api/budgets/autopilot/history?limit=10');
            if (badgeEl && history && history.length > 0) {
                badgeEl.textContent = String(history.length);
                badgeEl.style.display = 'inline-block';
            }

            if (!history || history.length === 0) {
                listEl.innerHTML = `
                    <div style="font-size: 12px; color: var(--text-muted); text-align: center; padding: 8px;">
                        ${window.i18n.t('budget_auto_no_recent_actions') || 'Aucune action automatique enregistrée récemment.'}
                    </div>
                `;
                return;
            }

            const t = (k:string, fb:string) => (window.i18n && window.i18n.t) ? window.i18n.t(k) : fb;
            listEl.innerHTML = history.slice(0, 7).map(item => {
                const dateStr = item.created_at ? this._formatRelativeTime(item.created_at) : '';
                let badgeText = t('budget_auto_action_creation', 'Auto-création');
                let badgeStyle = 'background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3);';
                let icon = '✨';

                if (item.type === 'recalibration') {
                    badgeText = t('budget_auto_action_recalibration', 'Auto-ajustement');
                    badgeStyle = 'background: rgba(99, 102, 241, 0.15); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.3);';
                    icon = '📊';
                } else if (item.type === 'enrichment') {
                    badgeText = t('budget_auto_action_enrichment', 'Auto-enrichissement');
                    badgeStyle = 'background: rgba(59, 130, 246, 0.15); color: #3b82f6; border: 1px solid rgba(59, 130, 246, 0.3);';
                    icon = '🔗';
                }

                if (!item.is_autonomous) {
                    badgeText = t('budget_auto_action_manual_applied', 'Approbation');
                }

                const engineBadge = (item.engine === 'ai')
                    ? '<span style="font-size: 12px; color: var(--text-muted); opacity: 0.85;">🤖 IA</span>'
                    : '<span style="font-size: 12px; color: var(--text-muted); opacity: 0.85;">⚡ Déterministe</span>';

                return `
                    <div style="padding: 8px 10px; border-radius: 8px; background: var(--bg-surface); border: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 4px; font-size: 12px; box-sizing: border-box;">
                        <!-- Ligne 1 : Badge + Nom de l'enveloppe & Montant -->
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0;">
                            <div style="display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1;">
                                <span style="${badgeStyle} font-size: 12px; font-weight: 600; padding: 2px 6px; border-radius: 4px; white-space: nowrap; flex-shrink: 0;">
                                    ${icon} ${badgeText}
                                </span>
                                <strong style="color: var(--text-main); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1;" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</strong>
                            </div>
                            <span style="color: var(--accent); font-weight: 700; font-size: 12px; white-space: nowrap; flex-shrink: 0; margin-left: 6px;">
                                ${Number(item.amount || 0).toFixed(2)} €
                            </span>
                        </div>
                        <!-- Ligne 2 : Moteur & Date -->
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--text-muted); min-width: 0;">
                            <span style="flex-shrink: 0;">
                                ${engineBadge}
                            </span>
                            <span style="white-space: nowrap; flex-shrink: 0; font-size: 12px; margin-left: 6px;" title="${item.created_at}">
                                🕒 ${dateStr}
                            </span>
                        </div>
                    </div>
                `;
            }).join('');

            if (history.length > 7) {
                listEl.innerHTML += `
                    <div style="text-align: center; margin-top: 2px;">
                        <button type="button" class="btn btn-secondary btn-xs" style="font-size: 12px; padding: 3px 10px;" onclick="document.getElementById('budgetAutomationsModal')?.remove(); window.BudgetsView.openDismissedSuggestionsModal('executed');">
                            ${t('budget_auto_action_view_all', 'Voir l\'historique complet')} →
                        </button>
                    </div>
                `;
            }
        } catch (e) {
            console.error('[Budgets Automations] Error loading recent automations history:', e);
            listEl.innerHTML = `
                <div style="font-size: 12px; color: var(--text-muted); text-align: center; padding: 8px;">
                    ${window.i18n.t('budget_auto_no_recent_actions') || 'Aucune action automatique enregistrée récemment.'}
                </div>
            `;
        }
    },

    toggleRecentAutomationsList() {
        const listEl = document.getElementById('recentAutomationsList');
        const iconEl = document.getElementById('recentAutomationsToggleIcon');
        const boxEl = document.getElementById('boxRecentAutomationsContainer');
        if (!listEl) return;
        const isHidden = listEl.style.display === 'none';
        listEl.style.display = isHidden ? 'flex' : 'none';
        if (iconEl) iconEl.textContent = isHidden ? '▼' : '►';
        if (isHidden && boxEl) {
            setTimeout(() => {
                boxEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 50);
        }
    },

    _selectEngineInModal(engine:string) {
        const isAiEnabled = aiEnabled();
        if (engine === 'ai' && !isAiEnabled) {
            const radioDet = document.querySelector<HTMLInputElement>('input[name="budget_suggestion_engine"][value="deterministic"]');
            if (radioDet) radioDet.checked = true;
            if (typeof showToast === 'function') {
                showToast(window.i18n.t('budget_modal_engine_ai_desc_disabled') || 'L\'IA locale est désactivée dans vos paramètres. Activez-la dans Configuration > IA pour utiliser ce moteur.', 'warning');
            }
            return;
        }

        const lblDet = document.getElementById('engine_lbl_deterministic');
        const lblAi = document.getElementById('engine_lbl_ai');
        if (lblDet) {
            lblDet.style.borderColor = engine === 'deterministic' ? 'var(--accent)' : 'var(--border-color)';
            lblDet.style.background = engine === 'deterministic' ? 'rgba(var(--accent-rgb), 0.08)' : 'transparent';
        }
        if (lblAi) {
            lblAi.style.borderColor = engine === 'ai' ? 'var(--accent)' : 'var(--border-color)';
            lblAi.style.background = engine === 'ai' ? 'rgba(var(--accent-rgb), 0.08)' : 'transparent';
        }
    },

    updateBudgetAutomationsDependencies() {
        const enableCreateChk = document.querySelector<HTMLInputElement>('#cfg_enable_budget_creation_suggestions');
        const autoCreateChk = document.querySelector<HTMLInputElement>('#cfg_auto_create_budget_envelopes');
        const branchCreate = document.getElementById('branch_auto_create');
        const boxEngine = document.getElementById('box_engine_budget_suggestions');
        const boxAutoCreate = document.getElementById('box_auto_create_budget_envelopes');

        const isCreateEnabled = !!(enableCreateChk && enableCreateChk.checked);
        if (branchCreate) {
            branchCreate.style.borderColor = isCreateEnabled ? 'var(--accent)' : 'var(--border-color)';
        }
        if (boxEngine) {
            boxEngine.style.opacity = isCreateEnabled ? '1' : '0.45';
            boxEngine.style.pointerEvents = isCreateEnabled ? 'auto' : 'none';
        }
        if (autoCreateChk && boxAutoCreate) {
            autoCreateChk.disabled = !isCreateEnabled;
            boxAutoCreate.style.opacity = isCreateEnabled ? '1' : '0.45';
            boxAutoCreate.style.pointerEvents = isCreateEnabled ? 'auto' : 'none';
        }

        const enableRecalibChk = document.querySelector<HTMLInputElement>('#cfg_enable_budget_recalibration_suggestions');
        const autoApplyChk = document.querySelector<HTMLInputElement>('#cfg_auto_apply_budget_suggestions');
        const branchRecalib = document.getElementById('branch_auto_apply');
        const boxAutoApply = document.getElementById('box_auto_apply_budget_suggestions');

        const isRecalibEnabled = !!(enableRecalibChk && enableRecalibChk.checked);
        if (branchRecalib) {
            branchRecalib.style.borderColor = isRecalibEnabled ? 'var(--accent)' : 'var(--border-color)';
        }
        if (autoApplyChk && boxAutoApply) {
            autoApplyChk.disabled = !isRecalibEnabled;
            boxAutoApply.style.opacity = isRecalibEnabled ? '1' : '0.45';
            boxAutoApply.style.pointerEvents = isRecalibEnabled ? 'auto' : 'none';
        }
    },

    async saveBudgetAutomationsConfig() {
        const isAiEnabled = aiEnabled();
        const enableCreateChk = document.querySelector<HTMLInputElement>('#cfg_enable_budget_creation_suggestions');
        const autoCreateChk = document.querySelector<HTMLInputElement>('#cfg_auto_create_budget_envelopes');
        const enableRecalibChk = document.querySelector<HTMLInputElement>('#cfg_enable_budget_recalibration_suggestions');
        const autoApplyChk = document.querySelector<HTMLInputElement>('#cfg_auto_apply_budget_suggestions');
        const selectedEngineRadio = document.querySelector<HTMLInputElement>('input[name="budget_suggestion_engine"]:checked');
        let engine = selectedEngineRadio ? selectedEngineRadio.value : 'deterministic';
        if (!isAiEnabled) {
            engine = 'deterministic';
        }

        const isCreateEnabled = !!(enableCreateChk && enableCreateChk.checked);
        const isRecalibEnabled = !!(enableRecalibChk && enableRecalibChk.checked);

        const minThresholdInput = document.querySelector<HTMLInputElement>('#cfg_budget_minimum_threshold');
        const minThresholdVal = minThresholdInput ? (parseFloat(minThresholdInput.value) || 1.0) : 1.0;

        const payload = {
            enable_budget_creation_suggestions: isCreateEnabled ? 'true' : 'false',
            auto_create_budget_envelopes: (isCreateEnabled && autoCreateChk && autoCreateChk.checked) ? 'true' : 'false',
            enable_budget_recalibration_suggestions: isRecalibEnabled ? 'true' : 'false',
            auto_apply_budget_suggestions: (isRecalibEnabled && autoApplyChk && autoApplyChk.checked) ? 'true' : 'false',
            budget_suggestion_engine: engine,
            budget_minimum_threshold: String(minThresholdVal),
        };

        const autoCreateTurnedOn = payload.auto_create_budget_envelopes === 'true' && !autoCreateChk?.defaultChecked;

        try {
            await API.post('/api/config/', payload);
            showToast(window.i18n.t('budget_toast_automations_saved') || 'Paramètres des automatismes budgétaires enregistrés', 'success');
            const modal = document.getElementById('budgetAutomationsModal');
            if (modal) modal.remove();

            // L'auto-création s'applique tout de suite, y compris aux propositions déjà en attente
            if (autoCreateTurnedOn) {
                await API.post('/api/budgets/autopilot/auto-create/activate');
                await Promise.all([this.loadBudgets(), this.loadAllStatuses()]);
            }

            // Recharger immédiatement les suggestions pour mettre à jour le bandeau et la liste
            await this.loadAutopilotSuggestions();
            this.renderStatus();
        } catch (err) {
            console.error('[Budgets] Erreur sauvegarde config automatismes:', err);
            showToast(window.i18n.t('budget_toast_automations_error') || 'Erreur de sauvegarde des automatismes', 'error');
        }
    },

    openAutoNoticeEnvelope(id:number) {
        const budget = (this.budgets || []).find(b => b.id === id);
        if (!budget) return;
        const now = new Date();
        this.showDetail(id, budget.name, now.getFullYear(), now.getMonth() + 1);
    },

    async dismissAutoNotice() {
        try {
            await API.post('/api/budgets/autopilot/auto-notice/dismiss');
            this.autoNoticeItems = [];
            this.renderStatus();
        } catch (err) {
            showToast(errorMessage(err), 'error');
        }
    },

    async triggerAutopilotAnalysis(engine:string | null = null) {
        const isAiEnabled = aiEnabled(this.autopilotConfig);
        let chosenEngine = engine || (this.autopilotConfig?.budget_suggestion_engine || 'deterministic');
        if (!isAiEnabled) {
            chosenEngine = 'deterministic';
        }
        const isDet = (chosenEngine === 'deterministic');

        this._isAiAnalyzing = true;
        this._analyzingEngine = chosenEngine;
        this._aiAnalyzingPct = 25;
        this._aiAnalyzingStep = isDet
            ? (window.i18n.t('budget_auto_det_step_collecting') || 'Collecte et analyse de l\'historique des dépenses...')
            : (window.i18n.t('budget_auto_ai_step_collecting') || 'Collecte et analyse de l\'historique des dépenses...');

        if (document.getElementById('budgetRecommendations')) this.renderRecommendations();
        else this.renderStatus();

        const timer1 = window.setTimeout(() => {
            if (this._isAiAnalyzing) {
                this._aiAnalyzingPct = 65;
                this._aiAnalyzingStep = isDet
                    ? (window.i18n.t('budget_auto_det_step_grouping') || 'Calcul des montants et des propositions...')
                    : (window.i18n.t('budget_auto_ai_step_grouping') || 'Regroupement sémantique et calcul des montants...');
                this.renderRecommendations();
            }
        }, 1200);

        try {
            const res = await API.post<{auto_applied?:unknown[];new_envelopes?:unknown[];recalibrations?:unknown[]}>(`/api/budgets/autopilot/recalibrate?engine=${encodeURIComponent(chosenEngine)}`);

            clearTimeout(timer1);
            this._aiAnalyzingPct = 100;
            this._aiAnalyzingStep = window.i18n.t('budget_auto_ai_step_complete') || 'Analyse terminée !';
            this.renderRecommendations();

            await new Promise(r => setTimeout(r, 450));
            this._isAiAnalyzing = false;

            const total = (res.new_envelopes?.length || 0) + (res.recalibrations?.length || 0);
            if (res.auto_applied?.length && !total) {
                // Le message en tête de page récapitule ce qui vient d'être créé
            } else if (total > 0) {
                showToast((window.i18n.t('budget_auto_ai_toast_found') || '{count} recommandation(s) budgétaire(s) identifiée(s)').replace('{count}', String(total)), 'success');
            } else {
                showToast(window.i18n.t('budget_auto_ai_toast_none') || 'Aucun ajustement ni nouvelle enveloppe nécessaire pour le moment.', 'info');
            }

            await Promise.all([
                this.loadBudgets(),
                this.loadAllStatuses(),
                this.loadAutopilotSuggestions()
            ]);
            this.renderStatus();
        } catch (err) {
            clearTimeout(timer1);
            console.error('[Budgets] Erreur analyse automatique:', err);
            this._isAiAnalyzing = false;
            showToast(errorMessage(err) || 'Erreur lors de l\'analyse des budgets', 'error');
            await this.loadAutopilotSuggestions();
            this.renderStatus();
        }
    },

    // ─── Modale d'Historique des Automatisations (Actions Exécutées & Écartées) 📋 ─────────────────────
    async openDismissedSuggestionsModal(defaultTab = 'executed') {
        const existing = document.getElementById('budgetDismissedSuggestionsModal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'budgetDismissedSuggestionsModal';
        modal.className = 'modal-overlay';
        modal.style.zIndex = '1010';

        bindModalDismissal(modal);

        const title = window.i18n.t('budget_auto_modal_history_title') || 'Historique des automatisations';
        const subtitle = window.i18n.t('budget_auto_modal_history_subtitle') || 'Retrouvez ici les actions appliquées automatiquement ainsi que les suggestions écartées.';

        modal.innerHTML = `
            <div class="modal budget-history-modal" style="width: 96%; max-width: 780px; max-height: 85vh; display: flex; flex-direction: column; background: var(--bg-surface); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 14px; box-shadow: var(--shadow-md); padding: 0; overflow: hidden; animation: modalFadeIn 0.25s ease;">
                <!-- Header -->
                <div class="budget-history-modal-header" style="position: relative; display: flex; justify-content: space-between; align-items: flex-start; padding: clamp(14px, 3vw, 20px); border-bottom: 1px solid var(--border-color); background: var(--bg-base); gap: 12px;">
                    <div style="flex: 1; min-width: 0; padding-right: 12px;">
                        <h3 style="margin: 0; font-size: 17px; font-weight: 700; display: flex; align-items: center; gap: 8px;">
                            <span>📋</span> <span>${title}</span>
                        </h3>
                        <div style="font-size: 12px; color: var(--text-muted); margin-top: 4px; line-height: 1.4;">${subtitle}</div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
                        <button type="button" id="btnClearDismissedHistory" class="btn btn-secondary btn-sm"
                                onclick="window.BudgetsView.clearDismissedSuggestionsHistory()"
                                style="font-size: 12px; padding: 5px 10px; display: none; align-items: center; gap: 5px; color: var(--danger-color, #ef4444); border-color: rgba(239, 68, 68, 0.3);"
                                title="${window.i18n.t('budget_auto_btn_clear_history') || 'Vider l\'historique'}">
                            <span>🗑️</span> <span>${window.i18n.t('budget_auto_btn_clear_history') || 'Vider l\'historique'}</span>
                        </button>
                        <button type="button" class="budget-review-close-btn" onclick="document.getElementById('budgetDismissedSuggestionsModal').remove()" aria-label="${window.i18n.t('btn_close') || 'Fermer'}" title="${window.i18n.t('btn_close') || 'Fermer'}">✕</button>
                    </div>
                </div>

                <!-- Tabs Navigation -->
                <div style="display: flex; gap: 8px; padding: 10px 16px; border-bottom: 1px solid var(--border-color); background: var(--bg-surface);">
                    <button type="button" id="tabBtn_executed" class="btn btn-sm" onclick="window.BudgetsView.switchHistoryModalTab('executed')" style="font-size: 12px; font-weight: 600; padding: 6px 14px; border-radius: 6px; ${defaultTab === 'executed' ? 'background: var(--accent); color: #fff; border: 1px solid var(--accent);' : 'background: transparent; color: var(--text-muted); border: 1px solid var(--border-color);'}">
                        ⚡ ${window.i18n.t('budget_auto_history_tab_executed') || 'Actions exécutées'} <span id="tabCount_executed" style="opacity: 0.85; font-size: 12px;"></span>
                    </button>
                    <button type="button" id="tabBtn_dismissed" class="btn btn-sm" onclick="window.BudgetsView.switchHistoryModalTab('dismissed')" style="font-size: 12px; font-weight: 600; padding: 6px 14px; border-radius: 6px; ${defaultTab === 'dismissed' ? 'background: var(--accent); color: #fff; border: 1px solid var(--accent);' : 'background: transparent; color: var(--text-muted); border: 1px solid var(--border-color);'}">
                        🗑️ ${window.i18n.t('budget_auto_history_tab_dismissed') || 'Suggestions écartées'} <span id="tabCount_dismissed" style="opacity: 0.85; font-size: 12px;"></span>
                    </button>
                </div>

                <!-- Body / List Containers -->
                <div id="executedListContainer" style="display: ${defaultTab === 'executed' ? 'flex' : 'none'}; padding: 16px; overflow-y: auto; flex: 1; flex-direction: column; gap: 10px;">
                    <div style="text-align: center; padding: 30px; color: var(--text-muted);">
                        <span>⏳ Chargement des actions exécutées...</span>
                    </div>
                </div>

                <div id="dismissedListContainer" style="display: ${defaultTab === 'dismissed' ? 'flex' : 'none'}; padding: 16px; overflow-y: auto; flex: 1; flex-direction: column; gap: 10px;">
                    <div style="text-align: center; padding: 30px; color: var(--text-muted);">
                        <span>⏳ Chargement des suggestions écartées...</span>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        this._currentHistoryTab = defaultTab;
        await Promise.all([
            this._loadAndRenderExecutedList(),
            this._loadAndRenderDismissedList()
        ]);
        this.switchHistoryModalTab(defaultTab);
    },

    switchHistoryModalTab(tab:string) {
        this._currentHistoryTab = tab;
        const btnExec = document.getElementById('tabBtn_executed');
        const btnDism = document.getElementById('tabBtn_dismissed');
        const listExec = document.getElementById('executedListContainer');
        const listDism = document.getElementById('dismissedListContainer');
        const clearBtn = document.querySelector<HTMLButtonElement>('#btnClearDismissedHistory');

        if (btnExec && btnDism && listExec && listDism) {
            if (tab === 'executed') {
                btnExec.style.background = 'var(--accent)';
                btnExec.style.color = '#fff';
                btnExec.style.borderColor = 'var(--accent)';
                btnDism.style.background = 'transparent';
                btnDism.style.color = 'var(--text-muted)';
                btnDism.style.borderColor = 'var(--border-color)';
                listExec.style.display = 'flex';
                listDism.style.display = 'none';
                if (clearBtn) clearBtn.style.display = 'none';
            } else {
                btnDism.style.background = 'var(--accent)';
                btnDism.style.color = '#fff';
                btnDism.style.borderColor = 'var(--accent)';
                btnExec.style.background = 'transparent';
                btnExec.style.color = 'var(--text-muted)';
                btnExec.style.borderColor = 'var(--border-color)';
                listDism.style.display = 'flex';
                listExec.style.display = 'none';
                if (clearBtn && this._dismissedItemsCount > 0) {
                    clearBtn.style.display = 'inline-flex';
                }
            }
        }
    },

    async _loadAndRenderExecutedList() {
        const container = document.getElementById('executedListContainer');
        const tabCount = document.getElementById('tabCount_executed');
        if (!container) return;

        try {
            const items = await API.get<HistoryItem[]>('/api/budgets/autopilot/history?limit=50');
            if (tabCount) {
                tabCount.textContent = `(${items ? items.length : 0})`;
            }

            if (!items || items.length === 0) {
                container.innerHTML = `
                    <div style="text-align: center; padding: 45px 20px; color: var(--text-muted);">
                        <span style="font-size: 38px; display: block; margin-bottom: 12px;">🌱</span>
                        <div style="font-size: 14px; font-weight: 600; color: var(--text-main); margin-bottom: 4px;">
                            ${window.i18n.t('budget_auto_no_recent_actions') || 'Aucune action automatique enregistrée récemment.'}
                        </div>
                        <div style="font-size: 12px;">Vos réglages d'automatismes n'ont pas encore effectué de modifications.</div>
                    </div>
                `;
                return;
            }

            const t = (k:string, fb:string) => (window.i18n && window.i18n.t) ? window.i18n.t(k) : fb;
            container.innerHTML = items.map(item => {
                const dateStr = item.created_at ? new Date(item.created_at).toLocaleString() : '';
                let badgeText = t('budget_auto_action_creation', 'Auto-création');
                let badgeStyle = 'background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3);';
                let icon = '✨';

                if (item.type === 'recalibration') {
                    badgeText = t('budget_auto_action_recalibration', 'Auto-ajustement');
                    badgeStyle = 'background: rgba(99, 102, 241, 0.15); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.3);';
                    icon = '📊';
                } else if (item.type === 'enrichment') {
                    badgeText = t('budget_auto_action_enrichment', 'Auto-enrichissement');
                    badgeStyle = 'background: rgba(59, 130, 246, 0.15); color: #3b82f6; border: 1px solid rgba(59, 130, 246, 0.3);';
                    icon = '🔗';
                }

                if (!item.is_autonomous) {
                    badgeText = t('budget_auto_action_manual_applied', 'Approbation');
                }

                const engineBadge = (item.engine === 'ai')
                    ? '<span style="font-size: 12px; color: var(--text-muted); background: var(--bg-surface); padding: 2px 6px; border-radius: 4px; border: 1px solid var(--border-color);">🤖 IA</span>'
                    : '<span style="font-size: 12px; color: var(--text-muted); background: var(--bg-surface); padding: 2px 6px; border-radius: 4px; border: 1px solid var(--border-color);">⚡ Déterministe</span>';

                return `
                    <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-base); gap: 14px; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 240px;">
                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <strong style="font-size: 14px; color: var(--text-main);">${escapeHtml(item.name)}</strong>
                                <span style="${badgeStyle} font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 6px;">
                                    ${icon} ${badgeText}
                                </span>
                                ${engineBadge}
                                <span style="font-size: 12px; color: var(--text-muted); margin-left: auto;">
                                    ${dateStr}
                                </span>
                            </div>
                            <div style="font-size: 12px; color: var(--text-muted); margin-top: 5px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <span>Montant : <strong style="color: var(--accent);">${formatCurrency(item.amount || 0)}/mois</strong></span>
                                ${item.current_amount ? `<span style="opacity: 0.7;">(Précédent : ${formatCurrency(item.current_amount)})</span>` : ''}
                                ${item.categories && item.categories.length > 1 ? `<span style="opacity: 0.7;">(${item.categories.length} catégories)</span>` : ''}
                            </div>
                            ${item.justification ? `
                                <div style="font-size: 12px; color: var(--text-muted); font-style: italic; margin-top: 4px;">
                                    💬 ${escapeHtml(item.justification)}
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');
        } catch (err) {
            console.error('[Budgets Automations] Erreur chargement actions exécutées:', err);
            container.innerHTML = `
                <div style="text-align: center; padding: 30px; color: var(--danger-color, #ef4444);">
                    Erreur lors du chargement des actions exécutées.
                </div>
            `;
        }
    },

    async _loadAndRenderDismissedList() {
        const container = document.getElementById('dismissedListContainer');
        const tabCount = document.getElementById('tabCount_dismissed');
        if (!container) return;

        try {
            const items = await API.get<Suggestion[]>('/api/budgets/autopilot/suggestions/dismissed');
            this._dismissedItemsCount = items ? items.length : 0;
            if (tabCount) {
                tabCount.textContent = `(${this._dismissedItemsCount})`;
            }
            const clearBtn = document.querySelector<HTMLButtonElement>('#btnClearDismissedHistory');
            if (clearBtn && this._currentHistoryTab === 'dismissed') {
                clearBtn.style.display = (!items || items.length === 0) ? 'none' : 'inline-flex';
            }

            if (!items || items.length === 0) {
                container.innerHTML = `
                    <div style="text-align: center; padding: 45px 20px; color: var(--text-muted);">
                        <span style="font-size: 38px; display: block; margin-bottom: 12px;">🌱</span>
                        <div style="font-size: 14px; font-weight: 600; color: var(--text-main); margin-bottom: 4px;">
                            ${window.i18n.t('budget_auto_empty_dismissed') || 'Aucune suggestion écartée pour le moment.'}
                        </div>
                        <div style="font-size: 12px;">Toutes vos propositions sont actives ou ont déjà été validées.</div>
                    </div>
                `;
                return;
            }

            container.innerHTML = items.map(item => {
                const isCreation = item.type === 'creation';
                const typeBadge = isCreation
                    ? `<span class="autopilot-badge badge-creation" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); padding: 2px 8px; border-radius: 6px; font-size: 12px; font-weight: 600;">✨ ${window.i18n.t('budget_auto_history_type_creation') || 'Nouvelle enveloppe'}</span>`
                    : `<span class="autopilot-badge badge-recalib" style="background: rgba(99, 102, 241, 0.15); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.3); padding: 2px 8px; border-radius: 6px; font-size: 12px; font-weight: 600;">📊 ${window.i18n.t('budget_auto_history_type_recalibration') || 'Recalibrage'}</span>`;

                const dateStr = item.dismissed_at ? new Date(item.dismissed_at).toLocaleDateString() : '';

                return `
                    <div class="dismissed-suggestion-row" id="dismissedRow_${item.decision_id}" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-base); gap: 14px; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 240px;">
                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <strong style="font-size: 14px; color: var(--text-main);">${escapeHtml(item.name)}</strong>
                                ${typeBadge}
                                <span style="font-size: 12px; color: var(--text-muted); background: var(--bg-surface); padding: 2px 6px; border-radius: 4px;">
                                    ${window.i18n.t('budget_auto_dismissed_badge') || 'Écartée'}${dateStr ? ` le ${dateStr}` : ''}
                                </span>
                            </div>
                            <div style="font-size: 12px; color: var(--text-muted); margin-top: 5px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                ${isCreation ? `
                                    <span>Montant proposé : <strong style="color: var(--text-main);">${formatCurrency(item.suggested_amount || 0)}/mois</strong></span>
                                    ${item.categories && item.categories.length > 1 ? `<span style="opacity: 0.7;">(${item.categories.length} catégories)</span>` : ''}
                                ` : `
                                    <span>Actuel : <span style="text-decoration: line-through;">${formatCurrency(item.current_amount || 0)}</span></span>
                                    <span>→</span>
                                    <span>Proposé : <strong style="color: var(--text-main);">${formatCurrency(item.suggested_amount || 0)}/mois</strong></span>
                                `}
                            </div>
                            ${item.justification ? `
                                <div style="font-size: 12px; color: var(--text-muted); font-style: italic; margin-top: 4px;">
                                    💬 ${escapeHtml(item.justification)}
                                </div>
                            ` : ''}
                        </div>
                        <div>
                            <button type="button" class="btn btn-secondary btn-sm btn-reactivate-action"
                                    onclick="window.BudgetsView.reactivateDismissedSuggestion(${item.decision_id})"
                                    style="display: flex; align-items: center; gap: 6px; font-weight: 600; padding: 6px 12px; border-radius: 6px;"
                                    title="${window.i18n.t('budget_auto_btn_reactivate') || 'Réactiver cette suggestion'}">
                                <span>↩️</span> <span>${window.i18n.t('budget_auto_btn_reactivate') || 'Réactiver'}</span>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        } catch (err) {
            console.error('[Budgets] Erreur chargement suggestions écartées:', err);
            container.innerHTML = `
                <div style="text-align: center; padding: 30px; color: var(--danger-color, #ef4444);">
                    Erreur lors du chargement des suggestions écartées.
                </div>
            `;
        }
    },

    async reactivateDismissedSuggestion(decisionId:number) {
        const row = document.getElementById(`dismissedRow_${decisionId}`);
        if (row) {
            row.style.opacity = '0.5';
            row.style.pointerEvents = 'none';
        }

        try {
            await API.post(`/api/budgets/autopilot/suggestions/${decisionId}/reactivate`);
            showToast(window.i18n.t('budget_auto_toast_reactivated') || 'Suggestion réactivée avec succès', 'success');

            // Recharger la liste des suggestions actives et l'historique
            await Promise.all([
                this.loadAutopilotSuggestions(),
                this._loadAndRenderDismissedList()
            ]);

            // Mettre à jour l'affichage de la vue budgets
            this.renderStatus();
        } catch (err) {
            console.error('[Budgets] Erreur réactivation suggestion:', err);
            showToast(errorMessage(err) || 'Erreur lors de la réactivation', 'error');
            if (row) {
                row.style.opacity = '1';
                row.style.pointerEvents = 'auto';
            }
        }
    },

    async clearDismissedSuggestionsHistory() {
        const btn = document.querySelector<HTMLButtonElement>('#btnClearDismissedHistory');
        if (!this._confirmingClearHistory) {
            this._confirmingClearHistory = true;
            if (btn) {
                btn.innerHTML = `<span>⚠️</span> <span>Confirmer la purge ?</span>`;
                btn.style.borderColor = 'rgba(239, 68, 68, 0.8)';
                btn.style.background = 'rgba(239, 68, 68, 0.15)';
            }
            if (this._clearHistoryTimeout) clearTimeout(this._clearHistoryTimeout);
            this._clearHistoryTimeout = window.setTimeout(() => {
                this._confirmingClearHistory = false;
                if (btn) {
                    btn.innerHTML = `<span>🗑️</span> <span>${window.i18n.t('budget_auto_btn_clear_history') || 'Vider l\'historique'}</span>`;
                    btn.style.borderColor = 'rgba(239, 68, 68, 0.3)';
                    btn.style.background = 'transparent';
                }
            }, 4000);
            return;
        }

        // Deuxième clic : exécution immédiate
        this._confirmingClearHistory = false;
        if (this._clearHistoryTimeout) clearTimeout(this._clearHistoryTimeout);

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<span>⏳</span> <span>Purge...</span>`;
        }

        try {
            await API.delete('/api/budgets/autopilot/suggestions/dismissed');
            showToast(window.i18n.t('budget_auto_toast_history_cleared') || 'Historique des suggestions écartées vidé avec succès', 'info');
            await Promise.all([
                this.loadAutopilotSuggestions(),
                this._loadAndRenderDismissedList()
            ]);
            this.renderStatus();
        } catch (err) {
            console.error('[Budgets] Erreur vidage historique suggestions écartées:', err);
            showToast(errorMessage(err) || 'Erreur lors du vidage de l\'historique', 'error');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<span>🗑️</span> <span>${window.i18n.t('budget_auto_btn_clear_history') || 'Vider l\'historique'}</span>`;
            }
        }
    }
});
