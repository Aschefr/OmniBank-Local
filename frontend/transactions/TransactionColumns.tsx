

export const transactionColumns = {
    dateSaisie: 'col_date_entry', date: 'col_date_op', desc: 'col_description', type: 'col_type', cat: 'col_category',
    amount: 'col_amount', recon: 'col_reconciled', budget: 'col_envelope', depuis: 'col_from', vers: 'col_to',
    recurrence: 'col_recurrence', slip: 'col_slip', attachments: 'col_attachments', createdBy: 'col_created_by', modifiedBy: 'col_modified_by',
};
type Column = keyof typeof transactionColumns;
type Config = { enable_attachments?: string; enable_check_slips?: string; enable_org_mode?: boolean | string };
const columnKeys = Object.keys(transactionColumns) as Column[];

function enabled(column: Column, config: Config) {
    if (column === 'slip') return config.enable_check_slips === 'true';
    if (column === 'attachments') return config.enable_attachments === 'true';
    if (column === 'createdBy' || column === 'modifiedBy') return config.enable_org_mode === true || config.enable_org_mode === 'true';
    return true;
}

export function transactionColumnSettings(config: Config, stored: string | null) {
    const defaults = ['date', 'desc', 'cat', 'amount', 'recon', 'slip', 'attachments'];
    let saved: Partial<Record<Column, boolean>> = {};
    try { saved = JSON.parse(stored ?? '{}') ?? {}; } catch { /* Les préférences illisibles reprennent les valeurs par défaut. */ }
    return Object.fromEntries(columnKeys.map(key => [key, enabled(key, config) && (saved[key] ?? defaults.includes(key))]));
}

export interface ColumnsProps {
    view: 'timeline' | 'history';
    config: Config;
    settings: Record<string, boolean>;
    t(key: string): string;
    toggle(column: Column, checked: boolean): void;

}

export function TransactionColumns({ view, config, settings, t, toggle, open, onClose }: ColumnsProps & { open: boolean; onClose(): void }) {
    const prefix = view === 'history' ? 'chk_history_col_' : 'chk_col_';
    return <div id={view + 'ColsModal'} className="modal-overlay" style={{ display: open ? 'flex' : 'none', zIndex: 10000 }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="modal" role="dialog" aria-label={t('btn_columns')} style={{ width: 'min(440px, calc(100vw - 24px))', padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}>
            <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}><div className="modal-header-icon-badge">📊</div>
                    <div className="modal-header-info"><h3 className="modal-header-title">{t('btn_columns')}</h3><div className="modal-header-desc">{t('cols_modal_desc')}</div></div>
                </div>
                <button type="button" className="modal-close-btn" onClick={onClose} aria-label={t('btn_close')} title={t('btn_close')}>✕</button>
            </div>
            <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
                <div className={view === 'history' ? 'op-form-grid-2' : undefined} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 }}>
                    {columnKeys.filter(key => enabled(key, config)).map(key =>
                        <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500 }}>
                            <input type="checkbox" id={prefix + key} checked={settings[key]} onChange={e => toggle(key, e.currentTarget.checked)}
                                style={{ accentColor: 'var(--accent)', width: 16, height: 16 }} /> {t(transactionColumns[key])}
                        </label>)}
                </div>
            </div>
            <div className="modal-footer-pinned"><button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={onClose}>{t('btn_close')}</button></div>
        </div>
    </div>;
}
