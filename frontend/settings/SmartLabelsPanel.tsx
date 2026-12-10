import {SmartLabelEditor} from './SmartLabelEditor';
import {AddSmartLabel} from './AddSmartLabel';
import {SmartLabelSandbox} from './SmartLabelSandbox';
import {useState, useSyncExternalStore} from 'react';
import {SmartLabelRow} from './SmartLabelRows';
import type {Mapping,smartLabels} from './smartLabels';

function subscribe(refresh: () => void) {
    window.addEventListener('smart-label-mappings-changed', refresh);
    return () => window.removeEventListener('smart-label-mappings-changed', refresh);
}

export function SmartLabelsPanel({actions}: {actions: typeof smartLabels}) {
    const mappings = useSyncExternalStore(subscribe, () => actions.mappings);
    const categories = useSyncExternalStore(subscribe, () => actions.categories);
    const [editing,setEditing] = useState<Mapping | null>(null);
    const status = useSyncExternalStore(subscribe, () => actions.mappingState);
    const [query, setQuery] = useState('');
    const list = query.trim() ? mappings.filter(m => window.permissiveMatch([
        m.raw_pattern, m.clean_description, m.category,
        m.is_ignored ? 'Ignoré' : m.is_multi_category ? 'Multi' : m.is_manual ? 'Manuelle' : 'Auto'
    ], query.trim())) : mappings;
    return <>
        <div id="configSmartLabelsCard" className="config-card" style={{marginBottom: '20px', background: 'var(--bg-surface)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow-sm)'}}>
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px'}}>
                    <h3 style={{margin: '0'}}><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg></span> <span data-i18n="smart_label_section_title">{window.i18n?.t('smart_label_section_title') || 'Règles de correspondance bancaire'}</span></h3>
                    <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                        <button id="btnSmartLabelsAutomations" className="btn btn-secondary" style={{padding: '4px 10px', fontSize: '12px', borderRadius: '6px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px'}} onClick={() => actions.openAutomationsModal()} title={window.i18n?.t('smart_label_automations_title') || 'Paramètres des automatismes de catégorisation'}>
                            <span data-i18n="smart_label_automations_btn">{window.i18n?.t('smart_label_automations_btn') || 'Automatismes'}</span>
                        </button>
                        <span id="smartLabelsCountBadge" className="badge" style={{background: 'rgba(var(--accent-rgb),  0.12)', color: 'var(--accent)', fontSize: '12px', fontWeight: '700', padding: '2px 8px', borderRadius: '10px'}}>
                            {mappings.length} {mappings.length > 1 ? window.i18n?.t('smart_label_rules_plural') || 'règles' : window.i18n?.t('smart_label_rules_singular') || 'règle'}
                        </span>
                    </div>
                </div>
                <p style={{color: 'var(--text-muted)', fontSize: '12px', marginBottom: '15px', lineHeight: '1.4'}} data-i18n="smart_label_section_desc">
                    {window.i18n?.t('smart_label_section_desc') || 'Sesterix apprend automatiquement vos habitudes de nommage et vos catégories à chaque fois que vous enregistrez une opération bancaire. Vous pouvez consulter, ajouter ou supprimer vos correspondances ci-dessous.'}
                </p>
                <SmartLabelSandbox actions={actions} t={key => window.i18n.t(key)} />
                <AddSmartLabel categories={categories} save={(...args) => actions.addMapping(...args)} t={key => window.i18n.t(key)}/>
                <div style={{marginBottom: '8px'}}>
                    <input type="text" id="smartLabelSearchInput" className="inline-input" placeholder={window.i18n?.t('smart_label_search_placeholder') || '🔍 Rechercher une règle de correspondance...'} style={{width: '100%', fontSize: '12px', padding: '5px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}} value={query} onChange={event => setQuery(event.target.value)} />
                </div>
                <div style={{maxHeight: '320px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--bg-surface)'}}>
                    <table className="data-table" style={{width: '100%', margin: '0', fontSize: '12px', tableLayout: 'fixed'}}>
                        <colgroup>
                            <col style={{width: '26%'}} />
                            <col style={{width: '27%'}} />
                            <col style={{width: '24%'}} />
                            <col style={{width: '85px'}} />
                            <col style={{width: '155px'}} />
                        </colgroup>
                        <thead style={{position: 'sticky', top: '0', background: 'var(--bg-surface)', zIndex: '2', borderBottom: '2px solid var(--border-color)'}}>
                            <tr>
                                <th style={{padding: '8px 12px'}} data-i18n="smart_label_raw_pattern">{window.i18n?.t('smart_label_raw_pattern') || 'Motif bancaire'}</th>
                                <th style={{padding: '8px 12px'}} data-i18n="smart_label_clean_desc">{window.i18n?.t('smart_label_clean_desc') || 'Nom personnalisé'}</th>
                                <th style={{padding: '8px 12px'}} data-i18n="smart_label_category">{window.i18n?.t('smart_label_category') || 'Catégorie'}</th>
                                <th style={{padding: '8px 6px', textAlign: 'center'}} data-i18n="smart_label_usage_count">{window.i18n?.t('smart_label_usage_count') || 'Utilisations'}</th>
                                <th className="col-actions" style={{padding: '8px 12px', textAlign: 'right'}} data-i18n="acc_th_actions">{window.i18n?.t('acc_th_actions') || 'Actions'}</th>
                            </tr>
                        </thead>
                        <tbody id="smartLabelsTableBody">
                            {status === 'loading' && <tr><td colSpan={5} style={{textAlign: 'center', padding: '20px', color: 'var(--text-muted)'}} data-i18n="smart_label_loading">{window.i18n?.t('smart_label_loading') || 'Chargement des règles...'}</td></tr>}
                            {status === 'error' && <tr><td colSpan={5} style={{textAlign:'center', padding:20, color:'var(--text-muted)'}}>{window.i18n?.t('smart_label_load_error') || 'Erreur de chargement.'}</td></tr>}
                            {status === 'ready' && (list.length ? list.map(m => <SmartLabelRow key={m.id} m={m} actions={{
                                openEditModal: () => setEditing(m), toggleMappingStatus: id => actions.toggleMappingStatus(id),
                                toggleManual: id => actions.toggleManual(id), toggleMultiMapping: id => actions.toggleMultiMapping(id),
                                deleteMapping: id => actions.deleteMapping(id),
                            }}/>) :
                                <tr><td colSpan={5} style={{textAlign:'center', padding:25, color:'var(--text-muted)', fontStyle:'italic'}}>{window.i18n?.t('smart_label_no_rules') || "Aucune règle de correspondance. Elles s'ajouteront automatiquement au fil de vos validations."}</td></tr>)}

                        </tbody>
                    </table>
                </div>
                {editing && <SmartLabelEditor key={editing.id} mapping={editing} categories={categories} save={values => actions.saveEditModal(editing, values)}
                    t={key => window.i18n.t(key)} close={() => setEditing(null)} />}
        </div>
    </>;
}
