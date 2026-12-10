export const transactionColumns = {
    dateSaisie: 'col_date_entry', date: 'col_date_op', desc: 'col_description', type: 'col_type', cat: 'col_category',
    amount: 'col_amount', budget: 'col_envelope', depuis: 'col_from', vers: 'col_to',
    recurrence: 'col_recurrence', slip: 'col_slip', attachments: 'col_attachments', createdBy: 'col_created_by', modifiedBy: 'col_modified_by',
    // Toujours en dernier, juste avant les actions
    recon: 'col_reconciled',
};
export type Column = keyof typeof transactionColumns;
export type Config = { enable_attachments?: string; enable_check_slips?: string; enable_org_mode?: boolean | string };
export const columnKeys = Object.keys(transactionColumns) as Column[];

export function columnEnabled(column: Column, config: Config) {
    if (column === 'slip') return config.enable_check_slips === 'true';
    if (column === 'attachments') return config.enable_attachments === 'true';
    if (column === 'createdBy' || column === 'modifiedBy') return config.enable_org_mode === true || config.enable_org_mode === 'true';
    return true;
}

export function transactionColumnSettings(config: Config, stored: string | null) {
    const defaults = ['date', 'desc', 'cat', 'amount', 'recon', 'slip', 'attachments'];
    let saved: Partial<Record<Column, boolean>> = {};
    try { saved = JSON.parse(stored ?? '{}') ?? {}; } catch { /* Les préférences illisibles reprennent les valeurs par défaut. */ }
    return Object.fromEntries(columnKeys.map(key => [key, columnEnabled(key, config) && (saved[key] ?? defaults.includes(key))]));
}
