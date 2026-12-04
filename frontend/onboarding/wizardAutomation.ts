import {automationKeys,switchedCount} from '../autopilot/automationRules';
export const balancedKeys = [
        'auto_reconcile_transactions',
        'auto_commit_incoming_transactions',
        'auto_assign_chameleon_fallback',
        'auto_close_empty_import_sas',
        'auto_create_missing_categories',
        'enable_budget_creation_suggestions',
        'enable_budget_recalibration_suggestions'
    ];
export interface AutomationDraft {
    enabled:boolean; preset:string; threshold:number; open:boolean; toggles:Record<string,boolean>;
}
export function presetToggles(preset:string) {
    return Object.fromEntries(automationKeys.map(key => [key,preset === 'full' || balancedKeys.includes(key)]));
}
export const balancedAutomationCount = switchedCount(presetToggles('balanced'));
export function defaultAutomation():AutomationDraft {
    return {enabled:true,preset:'balanced',threshold:85,open:false,toggles:presetToggles('balanced')};
}
export function classifyPreset(toggles:Record<string,boolean>) {
    if (automationKeys.every(key => toggles[key])) return 'full';
    return automationKeys.every(key => !!toggles[key] === balancedKeys.includes(key)) ? 'balanced' : 'custom';
}
