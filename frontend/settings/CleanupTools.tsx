import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';

export const cleanupTools = [
    {id: "abandoned_recurrences", icon: "🛑", key: "abandoned", title: "Récurrences abandonnées", description: "Clôture les modèles inactifs ou à 0 € et purge leurs opérations prévisionnelles fantômes."},
    {id: "orphan_recurrences", icon: "🧹", key: "orphan", title: "Opérations orphelines", description: "Supprime les échéances non pointées sur des années sans activité réelle ou modèles clos."},
    {id: "misplaced_categories", icon: "🏷️", key: "cats", title: "Catégories mal classées", description: "Détecte les catégories en contradiction avec les flux réels (virements, dépenses, recettes)."},
    {id: "fix_type_mismatch", icon: "🔧", key: "types", title: "Types incohérents", description: "Reclasse les dépenses variables avec récurrence en charges fixes légitimes."},
    {id: "convert_zeroed_to_skipped", icon: "🔄", key: "zeroed", title: "Récurrences à 0 €", description: "Convertit les échéances à 0 € en statuts « Ignorées » pour réactiver la génération."},
] as const;
export type CleanupTool = typeof cleanupTools[number]['id'];

export function CleanupTools({select}: {select(id: CleanupTool):void}) {
    return <>{cleanupTools.map(tool => <div key={tool.id} className="cleanup-tool-card" id={'cleanupCard_' + tool.id}
        role="button" tabIndex={0} onClick={() => select(tool.id)} onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); select(tool.id);}
        }}>
        <div className="cleanup-tool-card-head">
            <div className="cleanup-tool-card-title"><span>{tool.icon}</span>{' '}<span data-i18n={'cleanup_tool_' + tool.key + '_title'}>{tool.title}</span></div>
            <span className="cleanup-badge cleanup-badge-scanning" id={'cleanupBadge_' + tool.id}>⏳ Scan</span>
        </div>
        <p className="cleanup-tool-card-desc" data-i18n={'cleanup_tool_' + tool.key + '_desc'}>{tool.description}</p>
    </div>)}</>;
}

export function mountCleanupTools(host: HTMLElement, select: (id: CleanupTool) => void) {
    flushSync(() => containerRoot(host).render(<CleanupTools select={select}/>));
}
