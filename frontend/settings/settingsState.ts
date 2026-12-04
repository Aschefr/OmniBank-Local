import {useSyncExternalStore} from 'react';

export const settingDefaults = {
    enable_bimonthly: 'false',
    enable_attachments: 'false',
    enable_check_slips: 'false',
    enable_simulator: 'true',
    enable_org_mode: 'false',
    enable_ai: 'false',
    ollama_url: '',
    ollama_model: '',
    ollama_temperature: '0.3',
    ollama_context: '32768',
    ollama_think: 'true',
};

export type SettingValues = typeof settingDefaults;
type LocalModel = {name: string; size: number};
type Connection = 'ok' | 'none' | 'error';
interface SettingsSnapshot {
    values: SettingValues;
    models: LocalModel[];
    connection?: Connection;
    ready: boolean;
}

let snapshot: SettingsSnapshot = {values: settingDefaults, models: [], ready: false};
const listeners = new Set<() => void>();
function publish(next: SettingsSnapshot) {
    snapshot = next;
    listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
export function useSettingsState() {
    return useSyncExternalStore(subscribe, () => snapshot);
}
export const settingsState = {
    get: () => snapshot,
    load(data: Record<string, string>) {
        const values = {...settingDefaults};
        for (const key of Object.keys(values) as (keyof SettingValues)[]) {
            values[key] = data[key] || settingDefaults[key];
        }
        values.ollama_context = String(Math.max(16384, parseInt(values.ollama_context, 10) || 32768));
        publish({values, models: [], ready: true});
    },
    update(values: Partial<SettingValues>) {
        publish({...snapshot, values: {...snapshot.values, ...values}});
    },
    connection(connection: Connection, models: LocalModel[] = []) {
        publish({...snapshot, models, connection});
    },
};
