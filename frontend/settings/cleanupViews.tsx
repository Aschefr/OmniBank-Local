import {AbandonedDetail} from './AbandonedDetail';
import {MisplacedDetail} from './MisplacedDetail';
import {EmptyCleanup, OrphanDetail,ZeroedDetail,TypeMismatchDetail} from './CleanupDetails';
import type {CleanupTool} from './CleanupTools';
import type {dataCleanup} from './dataCleanup';

export async function loadCleanupView(tool:CleanupTool,actions:typeof dataCleanup) {
    const empty = (title:string,description:string) => <EmptyCleanup title={title} description={description}/>;
    switch (tool) {
        case 'abandoned_recurrences': {
            const data = await actions.abandoned();
            if (data.count === 0) return empty(window.i18n ? window.i18n.t('cleanup_abandoned_none_title') || "Aucune récurrence abandonnée détectée" : "Aucune récurrence abandonnée détectée",
                window.i18n ? window.i18n.t('cleanup_abandoned_none_desc') || "Tous vos modèles de récurrence actifs sont suivis régulièrement ou ont des opérations récentes." : "Tous vos modèles de récurrence actifs sont suivis régulièrement.");
            return <AbandonedDetail {...{count:data.count,templates:data.templates,currency:formatCurrency, apply:(ids,unlink)=>actions.applyAbandonedFix(ids,unlink)}}/>;
        }
        case 'orphan_recurrences': {
            const data = await actions.orphans();
            if (data.count === 0) return empty("Aucune opération orpheline détectée",
                "Toutes vos opérations issues de récurrences correspondent à des modèles actifs et suivis.");
            return <OrphanDetail {...{count:data.count,groups:data.groups,currency:formatCurrency,apply:ids=>actions.applyOrphanFix(ids)}}/>;
        }
        case 'misplaced_categories': {
            const data = await actions.misplaced();
            if (data.count === 0 && (!data.total_tx_mismatches || data.total_tx_mismatches === 0)) return empty("Catégories parfaitement alignées",
                "Toutes vos catégories et leurs transactions associées correspondent fidèlement à la réalité de vos flux financiers.");
            return <MisplacedDetail {...{preview:data,currency:formatCurrency,apply:(fixes,sync)=>actions.applyMisplacedFix(fixes,sync)}}/>;
        }
        case 'fix_type_mismatch': {
            const data = await actions.mismatches();
            if (data.count === 0) return empty("Aucun type incohérent",
                "Toutes les dépenses associées à des récurrences sont bien typées en charges fixes.");
            return <TypeMismatchDetail {...{count:data.count,categories:data.affected_categories || [],apply:()=>actions.applyTypeMismatchFix()}}/>;
        }
        case 'convert_zeroed_to_skipped': {
            const data = await actions.zeroed();
            if (data.count === 0) return empty("Aucune récurrence bloquée à 0 €",
                "Toutes vos récurrences actives disposent d'un montant valide pour la génération prévisionnelle.");
            return <ZeroedDetail {...{count:data.count,groups:data.groups || [],currency:formatCurrency,apply:ids=>actions.applyZeroedFix(ids)}}/>;
        }
    }
}
