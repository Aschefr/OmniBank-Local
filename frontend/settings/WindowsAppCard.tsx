import {useEffect, useState} from 'react';
import {SettingSwitch} from './SettingSwitch';
import {windowsAppService, type WindowsAppService} from '../common/windowsApp';

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** Carte visible seulement dans l'appli Windows : Sesterix reste près de l'horloge, démarrage avec Windows. */
export function WindowsAppCard({t, service = windowsAppService}: {t: Translate; service?: WindowsAppService}) {
    const [autostart, setAutostart] = useState<boolean | null>(null);
    const [failed, setFailed] = useState(false);
    const available = service.available();

    useEffect(() => {
        if (!available) return;
        let active = true;
        service.autostartEnabled()
            .then(enabled => { if (active) setAutostart(enabled); })
            .catch(() => { if (active) setAutostart(false); });
        return () => { active = false; };
    }, [available, service]);

    if (!available) return null;

    async function change(enabled: boolean) {
        setFailed(false);
        try {
            setAutostart(await service.setAutostart(enabled));
        } catch {
            setFailed(true);
        }
    }

    return <div className="config-card" id="configWindowsAppCard">
        <h3>
            <span className="config-h-icon">
                <svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
            </span>
            <span data-i18n="win_app_title">{t('win_app_title')}</span>
        </h3>
        <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '12px'}} data-i18n="win_app_tray_desc">
            {t('win_app_tray_desc')}
        </p>
        <label className="config-toggle-row">
            <SettingSwitch name="windows_autostart" checked={autostart === true} disabled={autostart === null}
                onChange={change} />
            <span data-i18n="win_app_autostart">{t('win_app_autostart')}</span>
        </label>
        <p className="config-help" style={{marginTop: '6px'}} data-i18n="win_app_autostart_help">{t('win_app_autostart_help')}</p>
        {failed && <p className="config-status is-error" role="status" style={{marginTop: '8px'}}>{t('win_app_autostart_error')}</p>}
    </div>;
}
