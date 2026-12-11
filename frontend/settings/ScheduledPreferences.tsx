import {IconText} from '../layout/IconText';
import {useState, type ReactNode} from 'react';
import {SettingSwitch} from './SettingSwitch';
import type {SettingValues} from './settingsState';

const schedules = {
    backup: {
        card: 'configAutoBackupCard', options: 'autoBackupSettings', button: 'btnTriggerAutoBackup',
        enabled: 'auto_backup_enabled', frequency: 'auto_backup_frequency',
        title: 'config_auto_backup_title', description: 'config_auto_backup_desc', enable: 'config_auto_backup_enable',
        frequencyLabel: 'config_auto_backup_frequency', choice: 'config_auto_backup_freq_',
        run: 'config_auto_backup_trigger', running: 'config_auto_backup_triggered',
    },
    report: {
        card: 'configAiReportsCard', options: 'aiReportsSubSettings', button: 'btnTriggerAIReport',
        enabled: 'ai_reports_enabled', frequency: 'ai_reports_frequency',
        title: 'settings_ai_reports_title', description: 'settings_ai_reports_enable_desc', enable: 'settings_ai_reports_enable',
        frequencyLabel: 'settings_ai_reports_freq', choice: 'settings_ai_reports_freq_',
        run: 'settings_ai_btn_generate_report', running: 'settings_ai_report_generating',
    },
} as const;

interface Props {
    kind: keyof typeof schedules;
    values: SettingValues;
    ready: boolean;
    visible?: boolean;
    icon?: ReactNode;
    children?: ReactNode;
    t(key: string): string;
    save(key: keyof SettingValues, value: string): Promise<void>;
    run(): Promise<void>;
}

export function ScheduledPreferences({kind, values, ready, visible = true, icon, children, t, save, run}: Props) {
    const settings = schedules[kind];
    const enabled = values[settings.enabled] === 'true';
    const [running, setRunning] = useState(false);
    async function trigger() {
        setRunning(true);
        try { await run(); }
        finally { setRunning(false); }
    }
    return <div className="config-card" id={settings.card} style={{display: visible ? undefined : 'none'}}>
        <div className="config-card-header">
            <h3><span className="config-h-icon">{icon}</span> <span data-i18n={settings.title}>{t(settings.title)}</span></h3>
            <label>
                <SettingSwitch name={settings.enabled} checked={enabled} disabled={!ready}
                    onChange={checked => save(settings.enabled, String(checked))} />
                <span data-i18n={settings.enable}>{t(settings.enable)}</span>
            </label>
        </div>
        <p data-i18n={settings.description}>{t(settings.description)}</p>
        <div id={settings.options} style={{display: enabled ? 'block' : 'none'}}>
            <div className="flex-row-mobile-col config-field-row">
                <div className="config-field">
                    <label className="config-label" htmlFor={'conf_' + settings.frequency} data-i18n={settings.frequencyLabel}>{t(settings.frequencyLabel)}</label>
                    <select id={'conf_' + settings.frequency} className="inline-input" disabled={!ready}
                        value={values[settings.frequency]} onChange={event => void save(settings.frequency, event.currentTarget.value)}>
                        {['daily','weekly','monthly'].map(value => <option key={value} value={value} data-i18n={settings.choice + value}>{t(settings.choice + value)}</option>)}
                    </select>
                </div>
                {kind === 'backup' && <div className="config-field">
                    <label className="config-label" htmlFor="conf_auto_backup_max_count" data-i18n="config_auto_backup_max_count">{t('config_auto_backup_max_count')}</label>
                    <select id="conf_auto_backup_max_count" className="inline-input" disabled={!ready} value={values.auto_backup_max_count}
                        onChange={event => void save('auto_backup_max_count', event.currentTarget.value)}>
                        {[3,5,10,20].map(count => <option key={count}>{count}</option>)}
                    </select>
                </div>}
                <button className="btn btn-secondary config-field-action" id={settings.button} disabled={!ready || running}
                    onClick={() => void trigger()}><IconText text={running ? '⏳ ' : ''}/><span data-i18n={running ? settings.running : settings.run}>{t(running ? settings.running : settings.run)}</span></button>
            </div>
            {children}
        </div>
    </div>;
}
