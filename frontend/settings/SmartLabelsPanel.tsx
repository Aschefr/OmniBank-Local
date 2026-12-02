import {useState, useSyncExternalStore} from 'react';
import {SmartLabelRow} from './SmartLabelRows';
import type {smartLabels} from './smartLabels';

function subscribe(refresh: () => void) {
    window.addEventListener('smart-label-mappings-changed', refresh);
    return () => window.removeEventListener('smart-label-mappings-changed', refresh);
}

export function SmartLabelsPanel({actions}: {actions: typeof smartLabels}) {
    const mappings = useSyncExternalStore(subscribe, () => actions.mappings);
    const status = useSyncExternalStore(subscribe, () => actions.mappingState);
    const [query, setQuery] = useState('');
    const list = query.trim() ? mappings.filter(m => window.permissiveMatch([
        m.raw_pattern, m.clean_description, m.category,
        m.is_ignored ? 'Ignoré' : m.is_multi_category ? 'Multi' : m.is_manual ? 'Manuelle' : 'Auto'
    ], query.trim())) : mappings;
    return <>
        <div id="configSmartLabelsCard" className="config-card" style={{marginBottom: '20px', background: 'var(--bg-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow-sm)'}}>
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px'}}>
                    <h3 style={{margin: '0'}}><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg></span> <span data-i18n="smart_label_section_title">{window.i18n?.t('smart_label_section_title') || 'Règles de correspondance bancaire'}</span></h3>
                    <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                        <button id="btnSmartLabelsAutomations" className="btn btn-secondary" style={{padding: '4px 10px', fontSize: '12px', borderRadius: '6px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px'}} onClick={() => actions.openAutomationsModal()} title={window.i18n?.t('smart_label_automations_title') || 'Paramètres des automatismes de catégorisation'}>
                            <span data-i18n="smart_label_automations_btn">{window.i18n?.t('smart_label_automations_btn') || 'Automatismes'}</span>
                        </button>
                        <span id="smartLabelsCountBadge" className="badge" style={{background: 'rgba(99, 102, 241, 0.12)', color: 'var(--accent)', fontSize: '12px', fontWeight: '700', padding: '2px 8px', borderRadius: '10px'}}>
                            {mappings.length} {mappings.length > 1 ? window.i18n?.t('smart_label_rules_plural') || 'règles' : window.i18n?.t('smart_label_rules_singular') || 'règle'}
                        </span>
                    </div>
                </div>
                <p style={{color: 'var(--text-muted)', fontSize: '12px', marginBottom: '15px', lineHeight: '1.4'}} data-i18n="smart_label_section_desc">
                    {window.i18n?.t('smart_label_section_desc') || 'OmniBank apprend automatiquement vos habitudes de nommage et vos catégories à chaque fois que vous enregistrez une opération bancaire. Vous pouvez consulter, ajouter ou supprimer vos correspondances ci-dessous.'}
                </p>
                <div id="smartLabelSandbox" className="smart-label-sandbox-box" style={{marginBottom: '18px', background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.05) 0%, rgba(168, 85, 247, 0.05) 100%)', border: '1px solid rgba(99, 102, 241, 0.25)', borderRadius: '10px', padding: '14px 16px'}}>
                    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px'}}>
                        <span style={{fontWeight: '700', fontSize: '13px', color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px'}}>
                            <span>{window.i18n?.t('smart_label_sandbox_title') || 'Banc d\'Essai & Simulation Smart Label'}</span>
                        </span>
                        <span className="badge" style={{fontSize: '12px', fontWeight: '600', background: 'rgba(99, 102, 241, 0.12)', color: 'var(--accent)', padding: '2px 6px', borderRadius: '6px'}}>{window.i18n?.t('smart_label_sandbox_live') || 'Résultat en direct'}</span>
                    </div>
                    <p style={{fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 10px 0', lineHeight: '1.35'}}>
                        {window.i18n?.t('smart_label_sandbox_desc') || 'Testez en direct la normalisation, l\'application de vos règles, la détection d\'habitudes et le fallback IA sur un libellé brut.'}
                    </p>
                    <div style={{display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap'}}>
                        <input type="text" id="sandboxRawInput" className="inline-input" placeholder={window.i18n?.t('smart_label_sandbox_placeholder') || 'Ex: CB LEROY MERLIN BRICOLAGE 7501...'} style={{flex: '1', minWidth: '220px', fontSize: '12px', padding: '8px 12px', border: '1px solid var(--border-color)', borderRadius: '6px', background: 'var(--bg-surface)'}} onKeyDown={event => { if (event.key === 'Enter') actions.runSandboxTest(); }} />
                        <button id="btnRunSandboxTest" className="btn btn-secondary" onClick={() => actions.runSandboxTest()} style={{minWidth: '195px', justifyContent: 'center', fontSize: '12px', padding: '8px 14px', borderRadius: '6px', fontWeight: '700', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px', borderColor: 'var(--accent)', color: 'var(--accent)'}}>
                            <span>🧪</span> <span>{window.i18n?.t('smart_label_sandbox_btn') || 'Tester le Smart Label'}</span>
                        </button>
                    </div>
                    <div id="sandboxResultCard" style={{display: 'none', marginTop: '12px', padding: '12px 14px', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px', boxShadow: 'var(--shadow-sm)'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px'}}>
                            <strong style={{fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <span>📋</span> <span>Résultat du Diagnostic :</span>
                            </strong>
                            <button type="button" onClick={() => actions.closeSandboxResult()} style={{background: 'none', border: 'none', fontSize: '14px', color: 'var(--text-muted)', cursor: 'pointer', padding: '0 4px'}} title="Fermer">✕</button>
                        </div>
                        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '12px', marginBottom: '10px'}}>
                            <div style={{background: 'var(--bg-base)', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)'}}>
                                <div style={{fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700'}}>{window.i18n?.t('smart_label_sandbox_res_raw') || 'Libellé brut analysé'}</div>
                                <div id="sandboxResRaw" style={{fontFamily: 'monospace', fontWeight: '600', color: 'var(--text-main)', wordBreak: 'break-all', marginTop: '2px'}}></div>
                            </div>
                            <div style={{background: 'var(--bg-base)', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)'}}>
                                <div style={{fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700'}}>{window.i18n?.t('smart_label_sandbox_res_name') || 'Nom retenu'}</div>
                                <div id="sandboxResName" style={{fontWeight: '700', color: 'var(--accent)', marginTop: '2px'}}></div>
                            </div>
                            <div style={{background: 'var(--bg-base)', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)'}}>
                                <div style={{fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700'}}>{window.i18n?.t('smart_label_sandbox_res_cat') || 'Catégorie déduite'}</div>
                                <div id="sandboxResCat" style={{fontWeight: '600', color: 'var(--text-main)', marginTop: '2px'}}></div>
                            </div>
                            <div style={{background: 'var(--bg-base)', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)'}}>
                                <div style={{fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700'}}>{window.i18n?.t('smart_label_sandbox_res_source') || 'Source d\'analyse'}</div>
                                <div id="sandboxResSource" style={{marginTop: '2px'}}></div>
                            </div>
                        </div>
                        <div id="sandboxResExplanation" style={{fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic', marginBottom: '12px', padding: '4px 8px', background: 'rgba(99, 102, 241, 0.04)', borderLeft: '3px solid var(--accent)', borderRadius: '0 4px 4px 0'}}></div>
                        <div style={{display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center'}}>
                            <button id="btnSaveSandboxRule" className="btn btn-primary" onClick={() => actions.saveSandboxAsRule()} style={{fontSize: '12px', padding: '6px 12px', borderRadius: '6px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px'}}>
                                <span>💾</span> <span>{window.i18n?.t('smart_label_sandbox_save_rule') || 'Enregistrer comme règle permanente'}</span>
                            </button>
                        </div>
                    </div>
                </div>
                <div style={{display: 'flex', gap: '10px', marginBottom: '12px', flexWrap: 'wrap', alignItems: 'center', background: 'var(--bg-base)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)'}}>
                    <select id="smart_label_action_select" className="inline-input" style={{minWidth: '170px', fontSize: '12px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px', fontWeight: '600'}} onChange={() => actions.toggleActionType()}>
                        <option value="map">{window.i18n?.t('smart_label_action_map') || '🏷️ Associer (Nom & Catégorie)'}</option>
                        <option value="multi">{window.i18n?.t('smart_label_action_multi') || '🔀 Multi-catégories (Nom seul)'}</option>
                        <option value="ignore">{window.i18n?.t('smart_label_action_ignore') || '🚫 Ignorer (Ne jamais suggérer)'}</option>
                    </select>
                    <input type="text" id="smart_label_raw_input" className="inline-input" placeholder={window.i18n?.t('smart_label_raw_placeholder') || 'Motif brut (ex: FULLI, PAYPAL...)'} style={{flex: '1', minWidth: '140px', fontSize: '12px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}} />
                    <input type="text" id="smart_label_clean_input" className="inline-input" placeholder={window.i18n?.t('smart_label_clean_placeholder') || 'Nom personnalisé (ex: Fulli - Péages)'} style={{flex: '1', minWidth: '160px', fontSize: '12px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}} />
                    <select id="smart_label_cat_select" className="inline-input" style={{flex: '1', minWidth: '130px', fontSize: '12px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}}>
                        <option value="">{window.i18n?.t('smart_label_no_cat') || '-- Sans catégorie --'}</option>
                    </select>
                    <button className="btn btn-primary" onClick={() => actions.addMapping()} style={{fontSize: '12px', padding: '6px 14px', borderRadius: '6px', fontWeight: '700', whiteSpace: 'nowrap'}}>
                        ➕ <span data-i18n="smart_label_add_rule">{window.i18n?.t('smart_label_add_rule') || 'Ajouter'}</span>
                    </button>
                </div>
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
                            {status === 'ready' && (list.length ? list.map(m => <SmartLabelRow key={m.id} m={m} actions={actions}/>) :
                                <tr><td colSpan={5} style={{textAlign:'center', padding:25, color:'var(--text-muted)', fontStyle:'italic'}}>{window.i18n?.t('smart_label_no_rules') || "Aucune règle de correspondance. Elles s'ajouteront automatiquement au fil de vos validations."}</td></tr>)}

                        </tbody>
                    </table>
                </div>
                <div id="smartLabelEditModal" className="modal-overlay" style={{display: 'none', position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.6)', zIndex: '10000', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)'}} onClick={event => { if (event.target === event.currentTarget) actions.closeEditModal(); }}>
                    <div className="modal" style={{width: 'min(500px, calc(100vw - 24px))', maxWidth: '95vw', maxHeight: '90vh', borderRadius: '14px', boxShadow: '0 25px 60px -12px rgba(0,0,0,0.6)', padding: '0', overflow: 'hidden', display: 'flex', flexDirection: 'column', background: 'var(--bg-surface)'}}>
                        <div className="modal-header">
                            <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                                <div className="modal-header-icon-badge">✏️</div>
                                <div className="modal-header-info">
                                    <h3 className="modal-header-title">{window.i18n?.t('smart_label_edit_title') || 'Modifier la règle de correspondance'}</h3>
                                    <div className="modal-header-desc">Règle de nettoyage et catégorisation</div>
                                </div>
                            </div>
                            <button type="button" className="modal-close-btn" onClick={() => actions.closeEditModal()} aria-label="Fermer" title="Fermer">✕</button>
                        </div>
                        <div style={{padding: '20px 24px', overflowY: 'auto', flex: '1', display: 'flex', flexDirection: 'column', gap: '14px'}}>
                            <div>
                                <label style={{display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase'}}>{window.i18n?.t('smart_label_edit_raw') || 'Motif bancaire d\'origine'}</label>
                                <div id="smartLabelEditRaw" style={{fontFamily: 'monospace', fontSize: '12px', fontWeight: '700', padding: '8px 12px', background: 'var(--bg-base)', borderRadius: '6px', border: '1px solid var(--border-color)', color: 'var(--text-main)', wordBreak: 'break-all'}}></div>
                            </div>
                            <div>
                                <label style={{display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase'}}>{window.i18n?.t('smart_label_edit_clean') || 'Nom personnalisé propre'}</label>
                                <input type="text" id="smartLabelEditClean" className="inline-input" style={{width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)'}} placeholder="Nom propre (ex: Auchan)" />
                            </div>
                            <div>
                                <label style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', color: 'var(--text-main)', marginBottom: '8px'}}>
                                    <input type="checkbox" id="smartLabelEditIsMulti" onChange={event => actions.onEditMultiToggle(event.currentTarget.checked)} style={{transform: 'scale(1.15)', cursor: 'pointer'}} />
                                    <span>{window.i18n?.t('smart_label_edit_multi') || '🔀 Mode Multi-catégories (Nom seul, sans catégorie imposée)'}</span>
                                </label>
                                <div id="smartLabelEditCatWrap" style={{transition: 'opacity 0.2s ease'}}>
                                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
                                        <label style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase'}}>{window.i18n?.t('smart_label_edit_cat') || 'Catégorie associée'}</label>
                                        <span id="smartLabelEditCatBadge" style={{fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)'}}></span>
                                    </div>
                                    <div style={{position: 'relative', marginBottom: '6px'}}>
                                        <input type="text" id="smartLabelEditCatSearch" className="inline-input" style={{width: '100%', fontSize: '12px', padding: '6px 26px 6px 28px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-base)'}} placeholder={window.i18n?.t('smart_label_edit_cat_search_ph') || 'Filtrer les catégories (ex: alim, rest, elec...)'} onInput={event => actions.filterEditCategories(event.currentTarget.value)} onKeyDown={event => actions.onCatSearchKeydown(event.nativeEvent)} />
                                        <span style={{position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', fontSize: '12px', color: 'var(--text-muted)', pointerEvents: 'none'}}>🔍</span>
                                        <button type="button" id="smartLabelEditCatSearchClear" onClick={() => actions.clearEditCatSearch()} style={{display: 'none', position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '12px', padding: '0 4px'}} title="Effacer">✕</button>
                                    </div>
                                    <select id="smartLabelEditCat" size={5} className="inline-input" style={{width: '100%', fontSize: '12px', padding: '4px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', height: '110px', overflowY: 'auto'}} onChange={event => actions.onCatSelectChange(event.currentTarget.value)} onDoubleClick={() => actions.saveEditModal()}>
                                    </select>
                                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '5px'}}>
                                        <div id="smartLabelEditCatCurrent" style={{fontSize: '12px', fontWeight: '600'}}></div>
                                        <button type="button" onClick={() => actions.selectNoCategory()} style={{fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer', padding: '0'}}>
                                            {window.i18n?.t('smart_label_edit_cat_clear_btn') || '-- Sans catégorie --'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div style={{paddingTop: '6px', borderTop: '1px solid var(--border-color)'}}>
                                <label style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', color: 'var(--text-main)'}}>
                                    <input type="checkbox" id="smartLabelEditIsManual" style={{transform: 'scale(1.15)', cursor: 'pointer'}} />
                                    <span>{window.i18n?.t('smart_label_edit_manual') || '🛡️ Sanctuariser en règle manuelle (protégée contre l\'auto-apprentissage)'}</span>
                                </label>
                            </div>
                        </div>
                        <div className="modal-footer-pinned">
                            <button type="button" className="btn btn-secondary" onClick={() => actions.closeEditModal()}>{window.i18n?.t('btn_cancel') || 'Annuler'}</button>
                            <button type="button" className="btn btn-primary" onClick={() => actions.saveEditModal()}>{window.i18n?.t('btn_save') || 'Enregistrer'}</button>
                        </div>
                    </div>
                </div>
            </div>
    </>;
}
