import {reviewTypes,reviewCategories} from './MaintenanceCategoryReview';
import {reviewRecurrences,type MaintenanceTransaction,type RecurrenceGroup} from './MaintenanceReview';
import {errorMessage} from '../banking/vault';

export interface TypePreview {
    count: number;
    affected_categories: {name: string; shared: boolean}[];
    sample: MaintenanceTransaction[];
}

export interface CategoryPreview {
    count: number;
    total_tx_mismatches: number;
    categories: {
        name: string;
        current_type: string;
        suggested_type: string;
        reason: string;
        total_txs: number;
        templates_count: number;
        sample: {date: string; description: string; amount: number}[];
    }[];
}

export const maintenanceActions = {
    async fixTypeMismatch() {

        try {
            const preview = await API.get<TypePreview>('/api/maintenance/fix_type_mismatch/preview');


            if (preview.count === 0) {
                showInlineMessage('✅', window.i18n.t('maintenance_no_fix_needed') || 'No inconsistencies detected. Everything is in order!');
                return;
            }

            // Build a clear, user-friendly preview
            const allMoves = await reviewTypes(preview);
            if (!allMoves) return;

            const result = await API.post<{tx_fixed: number; cat_fixed: number}>(`/api/maintenance/fix_type_mismatch/apply?cat_moves=${encodeURIComponent(allMoves.join(','))}`);
            showToast(
                (window.i18n.t('maintenance_fix_result') || 'Migration complete: {tx} transactions, {cat} categories corrected.')
                    .replace('{tx}', String(result.tx_fixed))
                    .replace('{cat}', String(result.cat_fixed)),
                'success', 4000
            );
        } catch(e) {
            console.error(e);

            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },

    async auditMisplacedCategories() {

        try {
            const preview = await API.get<CategoryPreview>('/api/maintenance/misplaced_categories/preview');


            if (preview.count === 0 && (!preview.total_tx_mismatches || preview.total_tx_mismatches === 0)) {
                showInlineMessage('✅', window.i18n.t('maintenance_misplaced_cats_none') || 'Aucune catégorie mal placée détectée. Vos catégories et opérations sont parfaitement en phase !');
                return;
            }

            const selection = await reviewCategories(preview);
            if (!selection) return;
            const {fixes,syncAll} = selection;

            const res = await API.post<{categories_fixed: number; transactions_fixed: number; templates_fixed: number}>('/api/maintenance/misplaced_categories/apply', {
                fixes: fixes,
                sync_all_tx_types: syncAll
            });

            showToast(
                (window.i18n.t('maintenance_misplaced_cats_result') || 'Reclassement terminé : {cats} catégorie(s), {txs} opération(s) et {tmpls} modèle(s) mis à jour.')
                    .replace('{cats}', String(res.categories_fixed))
                    .replace('{txs}', String(res.transactions_fixed))
                    .replace('{tmpls}', String(res.templates_fixed)),
                'success', 5000
            );

            // Zero F5 reactive updates
            window.dispatchEvent(new CustomEvent('categories-changed'));
            window.dispatchEvent(new CustomEvent('transactions-changed'));
            window.dispatchEvent(new CustomEvent('stats-changed'));
        } catch(e) {
            console.error(e);

            showInlineMessage(window.i18n.t('title_error') || 'Erreur', errorMessage(e));
        }
    },

    async cleanOrphanRecurrences() {

        try {
            const preview = await API.get<{count:number;groups:RecurrenceGroup[]}>('/api/maintenance/orphan_recurrences/preview');


            if (preview.count === 0) {
                showInlineMessage('✅', window.i18n.t('maintenance_orphan_none') || 'No orphan recurrences detected. Everything is in order!');
                return;
            }

            const selectedIds=await reviewRecurrences({kind:'orphan',...preview,t:key=>window.i18n.t(key),money:formatCurrency});
            if (!selectedIds) return;
            if (selectedIds.length === 0) {
                showToast(window.i18n.t('maintenance_orphan_none_selected') || 'No transaction selected.', 'info');
                return;
            }

            const result = await API.post<{deleted: number}>('/api/maintenance/orphan_recurrences/cleanup', selectedIds);
            showToast(
                (window.i18n.t('maintenance_orphan_result') || '{count} transaction(s) deleted.')
                    .replace('{count}', String(result.deleted)),
                'success', 4000
            );

            // Refresh sidebar to update balances
            if (window.app && window.app.refreshSidebar) window.app.refreshSidebar();

        } catch(e) {
            console.error(e);

            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },

    async convertZeroedToSkipped() {

        try {
            const preview = await API.get<{count:number;groups:RecurrenceGroup[]}>('/api/maintenance/convert_zeroed_to_skipped/preview');


            if (preview.count === 0) {
                showInlineMessage('✅', window.i18n.t('maintenance_convert_zeroed_none') || 'No transactions to convert. Everything is in order!');
                return;
            }

            const selectedIds=await reviewRecurrences({kind:'convert',...preview,t:key=>window.i18n.t(key),money:formatCurrency,
                closeTemplate:async group=>{
                    try {
                        await API.post('/api/maintenance/close_template/'+group.template_id);
                        showToast(window.i18n.t('maintenance_close_recurrence_confirm').replace('{name}',group.template_description),'success',4000);
                        return true;
                    } catch(err) {
                        console.error('[Maintenance] Échec de la fermeture de la récurrence',err);
                        showToast(window.i18n.t('title_error'),'error');
                        return false;
                    }
                }});
            if (!selectedIds) return;
            if (selectedIds.length === 0) {
                showToast('Aucune transaction sélectionnée.', 'info');
                return;
            }
            try {
                const result = await API.post<{converted: number}>('/api/maintenance/convert_zeroed_to_skipped/apply', selectedIds);
                showToast(
                    (window.i18n.t('maintenance_convert_zeroed_result') || '{count} transaction(s) converted.')
                        .replace('{count}', String(result.converted)),
                    'success', 4000
                );
                if (window.app && window.app.refreshSidebar) window.app.refreshSidebar();
            } catch (e) {
                console.error(e);
                showToast("Erreur lors de la conversion", "error");
            }
        } catch(e) {
            console.error(e);

            showInlineMessage(window.i18n.t('title_error'), errorMessage(e));
        }
    },
};
