import {mountBudgetRecommendations,type BudgetStrip} from './BudgetRecommendations';
import {openBudgetHistory,type Suggestion,type HistoryItem} from './BudgetHistory';
import {openBudgetSettings} from './BudgetAutomationSettings';
import {controllerMethods} from '../controllerMethods';
import {errorMessage} from '../banking/vault';

export interface Notice {created:boolean;old_amount?:number;amount:number;budget_id:number;name:string;categories:string[]}
interface Status {held_back?:string[];last_run_at?:string;is_enabled?:boolean;is_cold_start?:boolean;active_envelopes_count?:number}
interface Config extends Record<string,unknown> { budget_suggestion_engine?:string; ollama_url?:string }
interface Budget {id:number;name:string;is_closed?:boolean}
interface Host {
    budgets:Budget[]; statusData?:{budgets:Budget[]}; sg?:{source:string};
    autoNoticeItems:Notice[]; autopilotStatus:Status; autopilotConfig:Config;
    _aiAnalyzingPct:number; _aiAnalyzingStep:string; _isAiAnalyzing:boolean; _analyzingEngine:string;
    showDetail(id:number,name:string,year:number,month:number):void;
    renderStatus():void; closeSuggestions():void; openAutopilotSuggestions():Promise<void>;
    loadBudgets():Promise<void>; loadAllStatuses():Promise<void>;
}

export function aiEnabled(config:Config = {}) {
    const flags = [config.enable_ai,window.app?.config?.enable_ai,window.BudgetsView?.aiEnabled];
    return flags.some(value => value === true || value === 'true');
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

        const initial = {
            enable_budget_creation_suggestions: String(cfg.enable_budget_creation_suggestions ?? 'true'),
            auto_create_budget_envelopes: String(cfg.auto_create_budget_envelopes ?? 'false'),
            enable_budget_recalibration_suggestions: String(cfg.enable_budget_recalibration_suggestions ?? 'true'),
            auto_apply_budget_suggestions: String(cfg.auto_apply_budget_suggestions ?? 'false'),
            budget_suggestion_engine: cfg.budget_suggestion_engine || 'deterministic',
            budget_minimum_threshold: String(cfg.budget_minimum_threshold ?? '1.0'),
        };
        openBudgetSettings({
            initial, active:autoStatus.is_enabled ?? String(cfg.auto_pilot_enabled)==='true',
            isAiEnabled:aiEnabled(cfg),configured:!!cfg.ollama_url,lastRun:autoStatus.last_run_at,
            cold:!!autoStatus.is_cold_start,count:autoStatus.active_envelopes_count ?? 0,
            probe:async()=>{
                const response=await fetch('/api/config/ollama/models',{signal:AbortSignal.timeout?.(2500)});
                return response.ok && (await response.json()).reachable!==false;
            },
            recent:()=>API.get<HistoryItem[]>('/api/budgets/autopilot/history?limit=10'),
            relative:date=>this._formatRelativeTime(date) || '',
            analyze:()=>this.triggerAutopilotAnalysis(), history:()=>this.openDismissedSuggestionsModal('executed'),
            save:async(payload,close)=>{
                try {
                    await API.post('/api/config/', payload);
                    showToast(window.i18n.t('budget_toast_automations_saved') || 'Paramètres des automatismes budgétaires enregistrés', 'success');
                    close();

                    // L'auto-création s'applique tout de suite, y compris aux propositions déjà en attente
                    if (payload.auto_create_budget_envelopes === 'true' && initial.auto_create_budget_envelopes !== 'true') {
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
            }
        });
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
    openDismissedSuggestionsModal(defaultTab='executed') {
        openBudgetHistory({initial:defaultTab==='dismissed'?'dismissed':'executed',money:formatCurrency,
            executed:()=>API.get<HistoryItem[]>('/api/budgets/autopilot/history?limit=50'),
            dismissed:()=>API.get<Suggestion[]>('/api/budgets/autopilot/suggestions/dismissed'),
            change:async id=>{
                try {
                    if(id===undefined) {
                        await API.delete('/api/budgets/autopilot/suggestions/dismissed');
                        showToast(window.i18n.t('budget_auto_toast_history_cleared') || 'Historique des suggestions écartées vidé avec succès','info');
                    } else {
                        await API.post(`/api/budgets/autopilot/suggestions/${id}/reactivate`);
                        showToast(window.i18n.t('budget_auto_toast_reactivated') || 'Suggestion réactivée avec succès','success');
                    }
                    await this.loadAutopilotSuggestions();
                    this.renderStatus();
                    return true;
                } catch(err) {
                    const message=id===undefined ? "Erreur lors du vidage de l'historique" : 'Erreur lors de la réactivation';
                    console.error('[Budgets] '+message,err);
                    showToast(errorMessage(err) || message,'error');
                    return false;
                }
            }});
    }
});
