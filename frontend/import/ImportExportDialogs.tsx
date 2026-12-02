import type {ShellActions} from '../layout/shellActions';
import {setDisplay} from '../layout/shellActions';

export function ImportExportDialogs({wizard, settings}: Pick<ShellActions, 'wizard' | 'settings'>) {
    return <>
        <input type="file" id="globalCsvFileInput" accept=".csv,.xlsx" style={{display: 'none'}} onChange={event => wizard.onFileSelected(event.nativeEvent)} />
    <div id="importDataModal" className="modal-overlay" style={{display: 'none'}}>
        <div className="modal" style={{width: 'min(900px, calc(100vw - 24px))', maxWidth: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '20px'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px'}}>
                <h3 style={{margin: '0'}}>📥 <span data-i18n="modal_import_title">Vérification de l'Import</span></h3>
            </div>
            <div style={{marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--bg-body)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', flexWrap: 'wrap'}}>
                <label style={{fontSize: '13px', fontWeight: '600'}} data-i18n="label_link_account">Lier au compte :</label>
                <select id="importAccountSelect" className="inline-input" style={{padding: '6px', borderRadius: '6px', fontSize: '13px', minWidth: '200px', flex: '1'}} onChange={() => wizard.updateBalanceVerification()}>
                    <option value="" data-i18n="opt_no_account">-- Aucun compte sélectionné --</option>
                </select>
            </div>
            <div id="importSectionContainer" style={{display: 'none', marginBottom: '15px', alignItems: 'center', gap: '10px', background: 'var(--bg-body)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', flexWrap: 'wrap'}}>
                <label style={{fontSize: '13px', fontWeight: '600'}} data-i18n="import_select_section_label">Section du relevé :</label>
                <select id="importSectionSelect" className="inline-input" style={{padding: '6px', borderRadius: '6px', fontSize: '13px', minWidth: '200px', flex: '1'}} onChange={() => wizard.onSectionChanged()}>
                </select>
            </div>
            <p style={{color: 'var(--text-muted)', fontSize: '13px', marginBottom: '15px'}} id="importDataDesc" data-i18n="import_select_method">Veuillez sélectionner une méthode d'analyse pour votre fichier.</p>
            <datalist id="importDescList"></datalist>
            <div id="balanceVerificationBox" style={{display: 'none', padding: '10px', borderRadius: '8px', marginBottom: '15px', fontSize: '13px', border: '1px solid var(--border-color)'}}>
            </div>
            <div id="importAlertBox" style={{display: 'none', padding: '10px', borderRadius: '8px', marginBottom: '15px', fontSize: '13px', border: '1px solid rgba(230, 126, 34, 0.5)', backgroundColor: 'rgba(230, 126, 34, 0.1)', color: 'var(--text-color)'}}>
            </div>
            <div id="importFiltersContainer" style={{display: 'none', gap: '8px', marginBottom: '10px', alignItems: 'center', background: 'var(--bg-body)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', flexWrap: 'wrap'}}>
                <span style={{fontWeight: '600', color: 'var(--text-muted)'}} data-i18n="import_filter_label">Filtrer les opérations :</span>
                <button className="btn btn-sm" id="btnFilterAll" onClick={() => wizard.setFilter('all')} data-i18n="import_filter_all" style={{padding: '4px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--accent)', background: 'var(--accent)', color: 'white', cursor: 'pointer', transition: 'all 0.2s'}}>Toutes</button>
                <button className="btn btn-sm" id="btnFilterAdd" onClick={() => wizard.setFilter('add')} data-i18n="import_filter_add" style={{padding: '4px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', transition: 'all 0.2s'}}>À ajouter</button>
                <button className="btn btn-sm" id="btnFilterReconcile" onClick={() => wizard.setFilter('reconcile')} data-i18n="import_filter_reconcile" style={{padding: '4px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', transition: 'all 0.2s'}}>À rapprocher</button>
            </div>
            <div id="importTableContainer" style={{overflowY: 'auto', overflowX: 'auto', WebkitOverflowScrolling: 'touch', flex: '1', border: '1px solid var(--border-color)', borderRadius: '8px'}}>
                <table className="data-table" id="importDataTable" style={{width: '100%', minWidth: '500px', display: 'none'}}>
                    <thead>
                        <tr>
                            <th data-i18n="th_date">Date</th>
                            <th data-i18n="th_description">Description</th>
                            <th data-i18n="th_category">Catégorie</th>
                            <th style={{textAlign: 'right'}} data-i18n="th_amount">Montant</th>
                            <th style={{textAlign: 'center'}} data-i18n="th_current_status">Statut actuel</th>
                            <th style={{textAlign: 'center'}} data-i18n="th_planned_action">Action prévue</th>
                        </tr>
                    </thead>
                    <tbody id="importDataBody">
                    </tbody>
                </table>
            </div>
            <div id="importSummaryText" style={{display: 'none', background: 'var(--bg-body)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '15px', marginTop: '15px', fontSize: '13px', color: 'var(--text-main)'}}>
            </div>
            <div id="importAttachmentOption" />
            <div className="modal-actions" style={{marginTop: '20px', justifyContent: 'space-between', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px'}}>
                <button className="btn btn-primary" id="btnCategorizeAllAI" onClick={() => wizard.categorizeAllNew()} style={{display: 'none', fontSize: '13px', padding: '6px 12px', background: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-color)', gap: '6px'}}>
                    <span style={{fontSize: '14px'}}>🧠</span> Catégoriser tout (IA)
                </button>
                <div id="importAnalysisButtons" style={{display: 'flex', gap: '10px', marginLeft: 'auto', flexWrap: 'wrap'}}>
                    <button className="btn btn-secondary" id="btnImportCancel" onClick={() => wizard.cancelAI()} data-i18n="btn_cancel">Annuler</button>
                    <button className="btn btn-secondary" id="btnImportHide" onClick={() => wizard.hideImportModal()} style={{display: 'none'}} data-i18n="btn_hide">Masquer</button>
                    <button className="btn btn-secondary" onClick={() => wizard.analyzeAI()} id="btnAnalyzeAI" style={{display: 'none'}} data-i18n="btn_analyze_ai">🧠 Analyse IA</button>
                    <button className="btn btn-primary" onClick={() => wizard.analyzeHeuristic()} id="btnAnalyzeDirect" data-i18n="btn_analyze_direct">⚡ Analyse Directe</button>
                </div>
                <div id="importSaveButtons" style={{display: 'none', gap: '10px', marginLeft: 'auto', flexWrap: 'wrap'}}>
                    <button className="btn btn-secondary" onClick={() => setDisplay('importDataModal', 'none')} data-i18n="btn_cancel">Annuler</button>
                    <button className="btn btn-primary" id="btnSaveImport" onClick={() => wizard.saveImport()} data-i18n="btn_validate_save">Valider et Sauvegarder</button>
                </div>
            </div>
        </div>
    </div>
    <div id="exportConfigModal" className="modal-overlay" style={{display: 'none'}}>
        <div className="modal" style={{width: 'min(450px, calc(100vw - 24px))', maxWidth: '95vw', padding: '22px', borderRadius: '14px'}}>
            <h3 style={{marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '8px'}}>
                ⚙️ <span data-i18n="modal_export_title">Options d'exportation</span>
            </h3>
            <p style={{color: 'var(--text-muted)', fontSize: '13px', marginBottom: '15px'}} data-i18n="modal_export_desc">Sélectionnez les colonnes à inclure dans le fichier CSV :</p>
            <div id="exportColumnsContainer" style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '20px', fontSize: '14px'}}>
            </div>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap'}}>
                <button className="btn btn-secondary" onClick={() => setDisplay('exportConfigModal', 'none')} data-i18n="btn_cancel">Annuler</button>
                <button className="btn btn-primary" onClick={() => settings.confirmExportCSV()} data-i18n="btn_export">📥 Exporter</button>
            </div>
        </div>
    </div>
    </>;
}
