import {switchedCount} from './automationRules';
import type { AutomationStatus } from './AutomationSettings';

export const presets = [
    { key: 'balanced', icon: 'shield-check', color: 'var(--accent)', rgb: 'var(--accent-rgb)' },
    { key: 'full', icon: 'lightning', color: '#10b981', rgb: '16,185,129' },
    { key: 'custom', icon: 'wrench', color: '#f59e0b', rgb: '245,158,11' },
] as const;

export function describePreset(status: AutomationStatus | null, t: (key: string) => string) {
    const active = presets.find(p => p.key === (status?.preset ?? 'balanced')) ?? presets[2];
    const count = switchedCount(status?.managed_subtoggles);
    const label = t('autopilot_preset_' + active.key).replace('{active}', String(count));
    return {active, count, label};
}
