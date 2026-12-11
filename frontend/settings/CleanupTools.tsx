import {LineIcon} from '../layout/LineIcon';
import {EmojiIcon, IconText} from '../layout/IconText';
import type {ReactNode} from 'react';

export const cleanupTools = [
    {id: "abandoned_recurrences", icon: "🛑", key: "abandoned", title: "Récurrences abandonnées", description: "Clôture les modèles inactifs ou à 0 € et purge leurs opérations prévisionnelles fantômes."},
    {id: "orphan_recurrences", icon: "🧹", key: "orphan", title: "Opérations orphelines", description: "Supprime les échéances non pointées sur des années sans activité réelle ou modèles clos."},
    {id: "misplaced_categories", icon: "🏷️", key: "cats", title: "Catégories mal classées", description: "Détecte les catégories en contradiction avec les flux réels (virements, dépenses, recettes)."},
    {id: "fix_type_mismatch", icon: "🔧", key: "types", title: "Types incohérents", description: "Reclasse les dépenses variables avec récurrence en charges fixes légitimes."},
    {id: "convert_zeroed_to_skipped", icon: "🔄", key: "zeroed", title: "Récurrences à 0 €", description: "Convertit les échéances à 0 € en statuts « Ignorées » pour réactiver la génération."},
] as const;
export type CleanupTool = typeof cleanupTools[number]['id'];

export interface CleanupOverview {tools:Partial<Record<CleanupTool,{count:number}>>; total_anomalies:number}
interface ToolsProps {select(id:CleanupTool):void; active?:CleanupTool; overview?:CleanupOverview|null}
function label(key:string, fallback:string) {
    return window.i18n?.t(key) || fallback;
}
export function CleanupTools({select, active, overview}: ToolsProps) {
    return <>{cleanupTools.map(tool => <div key={tool.id} className={'cleanup-tool-card' + (tool.id === active ? ' active' : '')} aria-pressed={tool.id === active} id={'cleanupCard_' + tool.id}
        role="button" tabIndex={0} onClick={() => select(tool.id)} onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); select(tool.id);}
        }}>
        <div className="cleanup-tool-card-head">
            <div className="cleanup-tool-card-title"><EmojiIcon emoji={tool.icon}/>{' '}<span data-i18n={'cleanup_tool_' + tool.key + '_title'}>{label('cleanup_tool_' + tool.key + '_title',tool.title)}</span></div>
            <ToolBadge tool={tool.id} count={overview?.tools[tool.id]?.count}/>
        </div>
        <p className="cleanup-tool-card-desc" data-i18n={'cleanup_tool_' + tool.key + '_desc'}>{label('cleanup_tool_' + tool.key + '_desc',tool.description)}</p>
    </div>)}</>;
}


function ToolBadge({tool,count}:{tool:CleanupTool;count?:number}) {
    const state = count === undefined ? 'scanning' : count > 0 ? 'warning' : 'ok';
    return <span className={'cleanup-badge cleanup-badge-' + state} id={'cleanupBadge_' + tool}>
        <IconText text={count === undefined ? '⏳ Scan...' : count > 0 ? label('cleanup_badge_warning','⚠️ {count} à corriger').replace('{count}',String(count)) : label('cleanup_badge_ok','✓ Conforme')}/>
    </span>;
}
interface DialogProps extends ToolsProps {children?:ReactNode;rescan():void; close():void; error:string|null; visible:boolean}
export function CleanupDialog({rescan, close, error, visible, children, ...tools}: DialogProps) {
    const count = tools.overview?.total_anomalies;
    const state = error ? 'warning' : count === undefined ? 'scanning' : count > 0 ? 'warning' : 'ok';
    const [before, after] = label('cleanup_banner_warning', "Diagnostic : {count} suggestion(s) d'assainissement identifiée(s).").split('{count}');
    return <div id="dataCleanupModal" className="modal-overlay" style={{display:visible?'flex':'none',zIndex:10001,backdropFilter:'blur(5px)',background:'rgba(15,23,42,0.75)'}}>
        <div className="cleanup-modal-container" role="dialog" aria-modal="true" aria-labelledby="cleanupTitle">
        <div className="cleanup-modal-header">
                    <div style={{display:'flex', alignItems:'center', gap:'12px'}}>
                        <div style={{width:'42px', height:'42px', borderRadius:'8px', background:'linear-gradient(135deg, rgba(var(--accent-rgb), 0.2), rgba(168,85,247,0.2))', border:'1px solid rgba(var(--accent-rgb), 0.4)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'22px'}}>
                            
                        </div>
                        <div>
                            <h3 id="cleanupTitle" style={{margin:'0', fontSize:'17px', fontWeight:'800', color:'var(--text-main)', letterSpacing:'-0.3px'}} data-i18n="maintenance_cleanup_modal_title">{label('maintenance_cleanup_modal_title',"Boîte à Outils d'Assainissement & Santé des Données")}</h3>
                            <p style={{margin:'2px 0 0 0', fontSize:'12px', color:'var(--text-muted)'}} data-i18n="maintenance_cleanup_modal_subtitle">{label('maintenance_cleanup_modal_subtitle',"Diagnostic automatique de l'intégrité de vos récurrences, transactions et catégories.")}</p>
                        </div>
                    </div>
                    <div style={{display:'flex', alignItems:'center', gap:'8px'}}>
                        <button className="btn btn-secondary" type="button" onClick={rescan} title={label('btn_reanalyze','Réanalyser')} style={{fontSize:'12px', padding:'6px 10px', display:'flex', alignItems:'center', gap:'5px'}}>
                            <LineIcon name="arrows-clockwise"/> <span data-i18n="btn_reanalyze">{label('btn_reanalyze','Réanalyser')}</span>
                        </button>
                        <button type="button" onClick={close} aria-label={label('btn_close','Fermer')} style={{border:'none', color:'var(--text-muted)', fontSize:'20px', cursor:'pointer', padding:'6px 10px', borderRadius:'8px', transition:'background 0.2s'}} className="cleanup-close">✕</button>
                    </div>
                </div>
        <div className="cleanup-modal-body">
            <div id="cleanupStatusBanner" className={'cleanup-status-banner status-' + state}>
                <div style={{display:'flex',alignItems:'center',gap:10}}>
                    <span id="cleanupStatusBannerIcon" style={{fontSize:18}}><IconText text={state === 'scanning' ? '🔍' : state === 'ok' ? '✨' : '⚠️'}/></span>
                    <span id="cleanupStatusBannerText" style={{fontWeight:600}}>{error ? label('cleanup_scan_error',"Erreur lors de l'analyse : {error}").replace('{error}',error) : (count === undefined
                        ? label('cleanup_scanning_in_progress','Analyse globale en cours de votre base de données...')
                        : count > 0 ? <>{before}<strong>{count}</strong>{after}</> : label('cleanup_banner_ok','Base saine : Aucune anomalie détectée.'))}</span>
                </div>
                <span id="cleanupStatusBannerBadge" className={'cleanup-badge cleanup-badge-' + state}>{count === undefined ? 'Diagnostic...' : count > 0 ? label('cleanup_badge_count','{count} anomalie(s)').replace('{count}',String(count)) : label('cleanup_badge_healthy','✓ Intégrité 100%')}</span>
            </div>
            <div className="cleanup-tools-grid" id="cleanupToolsGrid"><CleanupTools {...tools}/></div>
            <div className="cleanup-detail-panel" id="cleanupDetailPanel">{children}</div>
            <div style={{height:20,flexShrink:0}}/>
        </div></div></div>;
}
