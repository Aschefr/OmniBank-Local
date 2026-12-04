import {useSyncExternalStore} from 'react';

import type {LicenseStatus} from './licenseManager';
import type {SharedStatus} from './OrganizationPanels';
import type {ExchangeRate} from './exchangeRates';
import type {BackupStatus} from './BackupStatusPanel';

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
    base_currency: 'EUR',
    auto_backup_enabled: 'true',
    auto_backup_frequency: 'daily',
    auto_backup_max_count: '5',
    home_point_ai: 'true',
    ai_reports_enabled: 'false',
    ai_reports_frequency: 'daily',
    recurrence_generation_months: '12',
};

export type SettingValues = typeof settingDefaults;
type LocalModel = {name: string; size: number};
type Connection = 'ok' | 'none' | 'error';
interface SettingsSnapshot {
    values: SettingValues;
    models: LocalModel[];
    connection?: Connection;
    ready: boolean;
    query: string;
    backup?: BackupStatus;
    rates?: ExchangeRate[];
    ratesFailed?: boolean;
    license?: LicenseStatus;
    sharedStorage?: SharedStatus | null;
}

let snapshot: SettingsSnapshot = {values: settingDefaults, models: [], ready: false, query:''};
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
        publish({values, models: [], ready: true, query:snapshot.query});
    },
    update(values: Partial<SettingValues>) {
        publish({...snapshot, values: {...snapshot.values, ...values}});
    },
    search(query: string) { if (query !== snapshot.query) publish({...snapshot,query}); },
    license(license:LicenseStatus) { publish({...snapshot,license}); },
    sharedStorage(sharedStorage:SharedStatus | null) { publish({...snapshot,sharedStorage}); },
    rates(rates: ExchangeRate[], ratesFailed = false) { publish({...snapshot, rates, ratesFailed}); },
    backup(backup?: BackupStatus) { publish({...snapshot, backup}); },
    connection(connection: Connection, models: LocalModel[] = []) {
        publish({...snapshot, models, connection});
    },
};
