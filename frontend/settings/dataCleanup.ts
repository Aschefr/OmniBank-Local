import {renderAbandonedDetail,type Template} from './AbandonedDetail';
import {renderMisplacedDetail,type MisplacedPreview,type CategoryFix} from './MisplacedDetail';
import {renderCleanupStatus,renderEmptyCleanup,renderMismatchDetail,renderOrphanDetail,renderZeroedDetail} from './CleanupDetails';
import {cleanupTools, renderCleanupDialog, type CleanupOverview, type CleanupTool} from './CleanupTools';
// static/js/views/config/data_cleanup_modal.js — Boîte à Outils d'Assainissement & Santé des Données
interface Operation {id:number; amount:number; description:string; date_operation:string; category?:string}
interface Group {template_description:string; transactions:Operation[]; fallback_amount:number; is_closed:boolean}
function notifyChanges(...events: string[]) {
    for (const event of events) window.dispatchEvent(new CustomEvent(event));
}
export const dataCleanup = {
    overviewData: null as CleanupOverview | null,
    selectedToolId: 'abandoned_recurrences' as CleanupTool,
    visible:false,
    error:null as string|null,
    scanVersion:0,

    init() {
        let host = document.getElementById('cleanupDialogHost');
        if (!host) {
            host = document.createElement('div');
            host.id = 'cleanupDialogHost';
            document.body.append(host);
        }
        renderCleanupDialog(host,{visible:this.visible,overview:this.overviewData,error:this.error,
            active:this.selectedToolId,select:id=>this.selectTool(id),rescan:()=>this.runOverviewAnalysis(),close:()=>this.close()});
    },
    open() {
        this.visible = true;
        this.runOverviewAnalysis();
    },
    close() {
        this.visible = false;
        this.scanVersion++;
        this.init();
    },
    async runOverviewAnalysis() {
        const version = ++this.scanVersion;
        this.overviewData = null;
        this.error = null;
        this.init();
        try {
            const data = await API.get<CleanupOverview>('/api/maintenance/overview');
            if (version !== this.scanVersion) return;
            this.overviewData = data;
            const triggerBadge = document.getElementById('cleanupModalTriggerBadge');
            if (triggerBadge) {
                triggerBadge.style.display = data.total_anomalies ? 'inline-block' : 'none';
                triggerBadge.textContent = String(data.total_anomalies);
            }
            const firstWarning = cleanupTools.find(tool => (data.tools[tool.id]?.count ?? 0) > 0);
            this.selectTool((data.tools[this.selectedToolId]?.count ?? 0) > 0 ? this.selectedToolId : firstWarning?.id ?? this.selectedToolId);
        } catch (e) {
            if (version !== this.scanVersion) return;
            console.error('[DataCleanupModal] Erreur scan overview:', e);
            this.error = e instanceof Error ? e.message : String(e);
            this.init();
        }
    },
    selectTool(toolId:CleanupTool) {
        this.selectedToolId = toolId;
        this.init();
        this.renderToolDetail(toolId);
    },

    async renderToolDetail(toolId:string) {
        const panel = document.getElementById('cleanupDetailPanel');
        if (!panel) return;
        const container = document.createElement('div');
        panel.replaceChildren(container);

        renderCleanupStatus(container);

        try {
            switch (toolId) {
                case 'abandoned_recurrences':
                    await this._renderAbandonedRecurrences(container);
                    break;
                case 'orphan_recurrences':
                    await this._renderOrphanRecurrences(container);
                    break;
                case 'misplaced_categories':
                    await this._renderMisplacedCategories(container);
                    break;
                case 'fix_type_mismatch':
                    await this._renderFixTypeMismatch(container);
                    break;
                case 'convert_zeroed_to_skipped':
                    await this._renderConvertZeroed(container);
                    break;
            }
        } catch (e) {
            console.error(`[DataCleanupModal] Erreur chargement détail ${toolId}:`, e);
            if (container.isConnected) renderCleanupStatus(container,e instanceof Error ? e.message : String(e));
        }
    },

    // ──────────────────────────────────────────────────────────────────────────
    // 1. Tool: Abandoned Recurrences
    // ──────────────────────────────────────────────────────────────────────────
    async _renderAbandonedRecurrences(container:HTMLElement) {
        const preview = await API.get<{count:number; templates:Template[]}>('/api/maintenance/abandoned_recurrences/preview');
        if (!container.isConnected) return;

        if (preview.count === 0) {
            renderEmptyCleanup(container,
                window.i18n ? window.i18n.t('cleanup_abandoned_none_title') || "Aucune récurrence abandonnée détectée" : "Aucune récurrence abandonnée détectée",
                window.i18n ? window.i18n.t('cleanup_abandoned_none_desc') || "Tous vos modèles de récurrence actifs sont suivis régulièrement ou ont des opérations récentes." : "Tous vos modèles de récurrence actifs sont suivis régulièrement.");
            return;
        }

        // Sort templates: suspicious ops first, then higher phantom count, then inactive
        const sortedTemplates = [...(preview.templates || [])].sort((a, b) => {
            const aSusp = (a.suspicious_ops?.length || 0);
            const bSusp = (b.suspicious_ops?.length || 0);
            if (bSusp !== aSusp) return bSusp - aSusp;
            const aPhant = (a.unpointed_count || 0);
            const bPhant = (b.unpointed_count || 0);
            if (bPhant !== aPhant) return bPhant - aPhant;
            return 0;
        });

        renderAbandonedDetail(container,{count:preview.count,templates:sortedTemplates,currency:formatCurrency,
            apply:(ids,unlink)=>this.applyAbandonedFix(ids,unlink)});
    },

    async applyAbandonedFix(selectedIds:number[],unlinkMismatched:boolean) {
        if (!selectedIds.length) return true;
        try {
            const res = await API.post<{message:string}>('/api/maintenance/abandoned_recurrences/apply', {
                template_ids: selectedIds,
                purge_unreconciled: true,
                unlink_mismatched: unlinkMismatched
            });

            showToast(res.message || "Assainissement terminé avec succès !", "success", 4500);

            // Reactive Zero F5 dispatch
            notifyChanges('recurrences-changed', 'transactions-changed', 'stats-changed', 'app:data-changed');
            if (window.app && window.app.refreshSidebar) window.app.refreshSidebar();

            // Re-run overview analysis automatically
            await this.runOverviewAnalysis();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyAbandonedFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    },

    // ──────────────────────────────────────────────────────────────────────────
    // 2. Tool: Orphan Recurrences
    // ──────────────────────────────────────────────────────────────────────────
    async _renderOrphanRecurrences(container:HTMLElement) {
        const preview = await API.get<{count:number; groups:Group[]}>('/api/maintenance/orphan_recurrences/preview');
        if (!container.isConnected) return;

        if (preview.count === 0) {
            renderEmptyCleanup(container,
                "Aucune opération orpheline détectée",
                "Toutes vos opérations issues de récurrences correspondent à des modèles actifs et suivis.");
            return;
        }

        renderOrphanDetail(container,{count:preview.count,groups:preview.groups,currency:formatCurrency,apply:ids=>this.applyOrphanFix(ids)});
    },

    async applyOrphanFix(selectedIds:number[]) {
        if (!selectedIds.length) return true;
        try {
            const res = await API.post<{deleted:number}>('/api/maintenance/orphan_recurrences/cleanup', selectedIds);
            showToast(`${res.deleted} opération(s) orpheline(s) supprimée(s).`, "success");

            notifyChanges('transactions-changed', 'stats-changed', 'app:data-changed');
            if (window.app && window.app.refreshSidebar) window.app.refreshSidebar();

            await this.runOverviewAnalysis();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyOrphanFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    },

    // ──────────────────────────────────────────────────────────────────────────
    // 3. Tool: Misplaced Categories
    // ──────────────────────────────────────────────────────────────────────────
    async _renderMisplacedCategories(container:HTMLElement) {
        const preview = await API.get<MisplacedPreview>('/api/maintenance/misplaced_categories/preview');
        if (!container.isConnected) return;

        if (preview.count === 0 && (!preview.total_tx_mismatches || preview.total_tx_mismatches === 0)) {
            renderEmptyCleanup(container,
                "Catégories parfaitement alignées",
                "Toutes vos catégories et leurs transactions associées correspondent fidèlement à la réalité de vos flux financiers.");
            return;
        }

        renderMisplacedDetail(container,{preview,currency:formatCurrency,apply:(fixes,sync)=>this.applyMisplacedFix(fixes,sync)});
    },

    async applyMisplacedFix(fixes:CategoryFix[], syncAll:boolean) {
        try {
            const res = await API.post<{message:string}>('/api/maintenance/misplaced_categories/apply', {
                fixes: fixes,
                sync_all_tx_types: syncAll
            });

            showToast(res.message || "Reclassement des catégories appliqué avec succès !", "success");

            notifyChanges('categories-changed', 'transactions-changed', 'stats-changed', 'app:data-changed');

            await this.runOverviewAnalysis();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyMisplacedFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    },

    // ──────────────────────────────────────────────────────────────────────────
    // 4. Tool: Fix Type Mismatch
    // ──────────────────────────────────────────────────────────────────────────
    async _renderFixTypeMismatch(container:HTMLElement) {
        const preview = await API.get<{count:number; affected_categories:{name:string; shared:boolean}[]}>('/api/maintenance/fix_type_mismatch/preview');
        if (!container.isConnected) return;

        if (preview.count === 0) {
            renderEmptyCleanup(container,
                "Aucun type incohérent",
                "Toutes les dépenses associées à des récurrences sont bien typées en charges fixes.");
            return;
        }

        renderMismatchDetail(container,{count:preview.count,categories:preview.affected_categories || [],apply:()=>this.applyTypeMismatchFix()});
    },

    async applyTypeMismatchFix() {
        try {
            const res = await API.post<{message:string}>('/api/maintenance/fix_type_mismatch/apply');
            showToast(res.message || "Types corrigés avec succès !", "success");

            notifyChanges('transactions-changed', 'categories-changed', 'stats-changed', 'app:data-changed');

            await this.runOverviewAnalysis();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyTypeMismatchFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    },

    // ──────────────────────────────────────────────────────────────────────────
    // 5. Tool: Convert Zeroed to Skipped
    // ──────────────────────────────────────────────────────────────────────────
    async _renderConvertZeroed(container:HTMLElement) {
        const preview = await API.get<{count:number; groups:Group[]}>('/api/maintenance/convert_zeroed_to_skipped/preview');
        if (!container.isConnected) return;

        if (preview.count === 0) {
            renderEmptyCleanup(container,
                "Aucune récurrence bloquée à 0 €",
                "Toutes vos récurrences actives disposent d'un montant valide pour la génération prévisionnelle.");
            return;
        }

        renderZeroedDetail(container,{count:preview.count,groups:preview.groups || [],currency:formatCurrency,apply:ids=>this.applyZeroedFix(ids)});
    },

    async applyZeroedFix(selectedIds:number[]) {
        if (selectedIds.length === 0) {
            showToast("Aucune opération sélectionnée.", "info");
            return true;
        }

        try {
            const res = await API.post<{converted:number}>('/api/maintenance/convert_zeroed_to_skipped/apply', selectedIds);
            showToast(`${res.converted} transaction(s) convertie(s) en ignorées.`, "success");

            notifyChanges('recurrences-changed', 'transactions-changed', 'app:data-changed');

            await this.runOverviewAnalysis();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyZeroedFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    }
};
