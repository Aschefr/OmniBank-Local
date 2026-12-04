import {AddConnectionHost} from './AddConnectionDialog';
import type {ReactNode} from 'react';
import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';

export function ConnectionDialogs({bank}: BankDialogProps) {
    return <>
        <AddConnectionHost />
        <BankMappingDialog
            save={() => bank.saveMapping()}
            refresh={() => bank.activeConnId != null && bank.openMappingModal(bank.activeConnId, true)}
            close={() => bank.closeMappingModal()}
            t={key => window.i18n.t(key)}
        />
    </>;
}

export function BankMappingDialog({open, save, refresh, close, t, children}: {
    open?: boolean;
    save(): void;
    refresh(): void;
    close(): void;
    t(key: string): string;
    children?: ReactNode;
}) {
    return <BankDialogFrame id="mappingModal" level={10000} opacity={0.65} open={open} labelledBy="mappingModalTitle">
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '95%', maxWidth: '700px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 40px rgba(0,0,0,0.4)', overflow: 'hidden'}}>
            <div className="modal-header">
                <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                    <div className="modal-header-icon-badge">🔗</div>
                    <div className="modal-header-info">
                        <h3 id="mappingModalTitle" className="modal-header-title" data-i18n="bank_sync_mapping_title">{t('bank_sync_mapping_title')}</h3>
                    </div>
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={refresh} style={{fontSize: '12px', padding: '4px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px'}} title={t('bank_sync_refresh_mapping_tooltip')}>
                        <span>🔄</span> <span data-i18n="bank_sync_refresh_btn">{t('bank_sync_refresh_btn')}</span>
                    </button>
                    <button type="button" className="modal-close-btn" onClick={close} aria-label={t('btn_close')} title={t('btn_close')}>✕</button>
                </div>
            </div>
            <div style={{padding: '20px 24px', overflowY: 'auto', flex: '1'}}>
                <p style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0'}} data-i18n="bank_sync_mapping_desc">
                    {t('bank_sync_mapping_desc')}
                </p>
                <div id="mappingRowsContainer" style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>{children}</div>
            </div>
            <div className="modal-footer-pinned">
                <button type="button" className="btn btn-secondary" onClick={close} data-i18n="bank_sync_cancel">
                    {t('bank_sync_cancel')}
                </button>
                <button type="button" className="btn btn-primary" onClick={save} data-i18n="bank_sync_save_mapping_btn">
                    {t('bank_sync_save_mapping_btn')}
                </button>
            </div>
        </div>
        </BankDialogFrame>;
}
