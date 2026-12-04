import type {Template} from './AbandonedDetail';
import type {CategoryFix,MisplacedPreview} from './MisplacedDetail';
import type {CleanupOverview,CleanupTool} from './CleanupTools';
interface Operation {id:number; amount:number; description:string; date_operation:string; category?:string}
interface Group {template_description:string; transactions:Operation[]; fallback_amount:number; is_closed:boolean}
function notifyChanges(...events: string[]) {
    for (const event of events) window.dispatchEvent(new CustomEvent(event));
}

const listeners = new Set<() => void>();
let snapshot = {visible:false,revision:0,count:0,requestedTool:undefined as CleanupTool | undefined};
function publish(update:Partial<typeof snapshot>) {
    snapshot = {...snapshot,...update};listeners.forEach(listener => listener());
}
export const dataCleanup = {
    get:() => snapshot,
    subscribe(listener:() => void) {listeners.add(listener);return () => {listeners.delete(listener);};},
    open(tool?:CleanupTool) {publish({visible:true,revision:snapshot.revision+1,requestedTool:tool});},
    close() {publish({visible:false,requestedTool:undefined});},
    rescan() {publish({revision:snapshot.revision+1,requestedTool:undefined});},
    updateCount(count:number) {publish({count});},
    overview() {return API.get<CleanupOverview>('/api/maintenance/overview');},
    async abandoned() {
        const preview = await API.get<{count:number; templates:Template[]}>('/api/maintenance/abandoned_recurrences/preview');
        const sortedTemplates = [...(preview.templates || [])].sort((a, b) => {
            const aSusp = (a.suspicious_ops?.length || 0);
            const bSusp = (b.suspicious_ops?.length || 0);
            if (bSusp !== aSusp) return bSusp - aSusp;
            const aPhant = (a.unpointed_count || 0);
            const bPhant = (b.unpointed_count || 0);
            if (bPhant !== aPhant) return bPhant - aPhant;
            return 0;
        });

        return {templates:sortedTemplates,count:preview.count};
    },
    orphans() {return API.get<{count:number; groups:Group[]}>('/api/maintenance/orphan_recurrences/preview');},
    misplaced() {return API.get<MisplacedPreview>('/api/maintenance/misplaced_categories/preview');},
    mismatches() {return API.get<{count:number; affected_categories:{name:string; shared:boolean}[]}>('/api/maintenance/fix_type_mismatch/preview');},
    zeroed() {return API.get<{count:number; groups:Group[]}>('/api/maintenance/convert_zeroed_to_skipped/preview');},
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
            this.rescan();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyAbandonedFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    },
    async applyOrphanFix(selectedIds:number[]) {
        if (!selectedIds.length) return true;
        try {
            const res = await API.post<{deleted:number}>('/api/maintenance/orphan_recurrences/cleanup', selectedIds);
            showToast(`${res.deleted} opération(s) orpheline(s) supprimée(s).`, "success");

            notifyChanges('transactions-changed', 'stats-changed', 'app:data-changed');
            if (window.app && window.app.refreshSidebar) window.app.refreshSidebar();

            this.rescan();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyOrphanFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    },
    async applyMisplacedFix(fixes:CategoryFix[], syncAll:boolean) {
        try {
            const res = await API.post<{message:string}>('/api/maintenance/misplaced_categories/apply', {
                fixes: fixes,
                sync_all_tx_types: syncAll
            });

            showToast(res.message || "Reclassement des catégories appliqué avec succès !", "success");

            notifyChanges('categories-changed', 'transactions-changed', 'stats-changed', 'app:data-changed');

            this.rescan();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyMisplacedFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    },
    async applyTypeMismatchFix() {
        try {
            const res = await API.post<{message:string}>('/api/maintenance/fix_type_mismatch/apply');
            showToast(res.message || "Types corrigés avec succès !", "success");

            notifyChanges('transactions-changed', 'categories-changed', 'stats-changed', 'app:data-changed');

            this.rescan();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyTypeMismatchFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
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

            this.rescan();
            return true;
        } catch (e) {
            console.error('[DataCleanupModal] Erreur applyZeroedFix:', e);
            showToast("Erreur : " + (e instanceof Error ? e.message : String(e)), "danger");
            return false;
        }
    }
};
