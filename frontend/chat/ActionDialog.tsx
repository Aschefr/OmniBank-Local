import type {ShellActions} from '../layout/shellActions';

export function ActionDialog({chat}: Pick<ShellActions, 'chat'>) {
    return <>
        <div id="aiActionModal" className="modal-overlay" style={{display: 'none', zIndex: '10000'}}>
        <div className="modal" style={{maxWidth: '500px'}}>
            <h3 style={{display: 'flex', alignItems: 'center', gap: '8px'}} data-i18n="modal_ai_supervision">✨ Supervision de l'IA</h3>
            <p id="aiActionModalDesc" style={{marginBottom: '15px', fontSize: '13px', color: 'var(--text-muted)'}} data-i18n="modal_ai_desc">
                L'IA propose de modifier la transaction suivante. Veuillez vérifier les changements avant d'appliquer.
            </p>
            <div id="aiActionDetails" style={{background: 'var(--bg-base)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', marginBottom: '20px'}}>
            </div>
            <div className="modal-actions">
                <button className="btn btn-secondary" onClick={() => chat.closeActionModal()} data-i18n="btn_cancel">Annuler</button>
                <button id="aiActionConfirmBtn" className="btn btn-primary" data-i18n="btn_validate_edit">Valider la modification</button>
            </div>
        </div>
    </div>
    </>;
}
