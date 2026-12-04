export const automationGroups = [
    {category:'operations', icon:'tray', keys:['auto_reconcile_transactions','auto_commit_incoming_transactions',
        'auto_assign_chameleon_fallback','auto_close_empty_import_sas']},
    {category:'merchants', icon:'tag', keys:['auto_create_missing_categories']},
    {category:'recurrences', icon:'repeat', keys:['auto_promote_recurrences','auto_link_deviant_recurrences',
        'auto_propagate_recurrence_hikes','auto_skip_unreconciled_recurrences','auto_close_unreconciled_recurrences']},
    {category:'budgets', icon:'chart-bar', keys:['auto_create_budget_envelopes','auto_apply_budget_suggestions']},
    {category:'always', icon:'power', keys:['bank_auto_sync_enabled','enable_budget_creation_suggestions',
        'enable_budget_recalibration_suggestions']},
] as const;

export const automationKeys = automationGroups.flatMap(group => [...group.keys]);
const switchedKeys = automationGroups.filter(group => group.category !== 'always').flatMap(group => [...group.keys]);
export const automationCount = switchedKeys.length;
export function switchedCount(values?: Record<string,boolean>) {
    return switchedKeys.filter(key => values?.[key]).length;
}

export async function activateAutomationMaster() {
    await API.post('/api/autopilot/toggle', {enabled:true});
    if (window.app?.config) window.app.config.auto_pilot_enabled = 'true';
}
