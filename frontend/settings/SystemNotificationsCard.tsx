import {useEffect, useState} from 'react';
import {SettingSwitch} from './SettingSwitch';
import {
    DEFAULT_SYSTEM_NOTIFICATION_KINDS,
    SYSTEM_NOTIFICATION_KINDS,
    systemNotificationService,
    type SystemNotificationKind,
    type SystemNotificationService,
    type SystemNotificationState,
} from '../notifications/systemNotifications';

type Translate = (key: string, params?: Record<string, string | number>) => string;

interface Props {
    t: Translate;
    service?: SystemNotificationService;
}

export function SystemNotificationsCard({t, service = systemNotificationService}: Props) {
    const [state, setState] = useState<SystemNotificationState | null>(null);
    const [busy, setBusy] = useState(false);
    const [statusMsg, setStatusMsg] = useState<{kind: 'ok' | 'error'; text: string} | null>(null);

    useEffect(() => {
        let active = true;
        void Promise.resolve(service.getState())
            .then(next => {
                if (active) setState(next);
            })
            .catch(() => {});
        // Retour depuis les réglages Android : l'avertissement des données en arrière-plan se met à jour
        const onVisible = () => {
            if (document.visibilityState !== 'visible') return;
            void Promise.resolve(service.getState())
                .then(next => {
                    if (active) setState(next);
                })
                .catch(() => {});
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            active = false;
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [service]);

    if (!state || state.channel === 'tauri') return null;

    const isDemo = state.channel === 'demo';
    const isInteractive = state.channel === 'mobile' || state.channel === 'web-push';
    const isInsecureOrUnsupported = state.channel === 'web-insecure' || state.channel === 'web-unsupported';

    async function handleToggle(checked: boolean) {
        if (!state || busy) return;
        setBusy(true);
        setStatusMsg(null);
        try {
            const next = checked
                ? await service.enable(state.categories.length ? state.categories : DEFAULT_SYSTEM_NOTIFICATION_KINDS)
                : await service.disable();
            setState(next);
            setStatusMsg({
                kind: 'ok',
                text: checked ? t('notif_sys_enabled_toast') : t('notif_sys_disabled_toast'),
            });
        } catch (err) {
            const msg = err instanceof Error && err.message === 'PERMISSION_DENIED'
                ? t('notif_sys_permission_denied')
                : t('notif_sys_error');
            setStatusMsg({kind: 'error', text: msg});
            try {
                setState(await service.getState());
            } catch {}
        } finally {
            setBusy(false);
        }
    }

    async function handleCategoryToggle(kind: SystemNotificationKind, checked: boolean) {
        if (!state || busy) return;
        const nextCategories = checked
            ? [...state.categories, kind]
            : state.categories.filter(item => item !== kind);
        setState({...state, categories: nextCategories});
        setBusy(true);
        setStatusMsg(null);
        try {
            const next = await service.updateCategories(nextCategories);
            setState(next);
        } catch {
            setStatusMsg({kind: 'error', text: t('notif_sys_error')});
            // Rien n'a été enregistré : l'interrupteur reprend l'état réel
            try {
                setState(await service.getState());
            } catch {
                setState(state);
            }
        } finally {
            setBusy(false);
        }
    }

    async function handleTest() {
        if (busy) return;
        setBusy(true);
        setStatusMsg(null);
        try {
            await service.sendTest();
            setStatusMsg({kind: 'ok', text: t('notif_sys_test_sent')});
        } catch (err) {
            const msg = err instanceof Error && err.message === 'PERMISSION_DENIED'
                ? t('notif_sys_permission_denied')
                : t('notif_sys_test_failed');
            setStatusMsg({kind: 'error', text: msg});
        } finally {
            setBusy(false);
        }
    }

    return <div className="config-card" id="configSystemNotificationsCard">
        <div className="config-card-header">
            <h3>
                <span className="config-h-icon">
                    <svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                    </svg>
                </span>
                <span data-i18n="notif_sys_title">{t('notif_sys_title')}</span>
            </h3>
            {isInteractive && (
                <label>
                    <SettingSwitch
                        name="system_notifications_enabled"
                        checked={state.enabled}
                        disabled={busy}
                        onChange={handleToggle}
                    />
                    <span data-i18n="notif_sys_enable">{t('notif_sys_enable')}</span>
                </label>
            )}
            {isDemo && (
                <label>
                    <SettingSwitch name="system_notifications_enabled" checked={false} disabled onChange={() => {}} />
                    <span data-i18n="notif_sys_enable">{t('notif_sys_enable')}</span>
                </label>
            )}
        </div>

        <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '12px'}} data-i18n="notif_sys_desc">
            {t('notif_sys_desc')}
        </p>

        {isDemo && (
            <p className="config-help" data-i18n="notif_sys_demo_disabled">{t('notif_sys_demo_disabled')}</p>
        )}

        {isInsecureOrUnsupported && (
            <div style={{fontSize: '12.5px', color: 'var(--text-muted)', background: 'rgba(var(--accent-rgb), 0.06)', border: '1px dashed rgba(var(--accent-rgb), 0.3)', borderRadius: '8px', padding: '10px 12px'}}>
                <p style={{margin: 0}}>{t(state.channel === 'web-insecure' ? 'notif_sys_https_required' : 'notif_sys_web_unsupported')}</p>
                {state.needsIosInstall && (
                    <p style={{margin: '6px 0 0 0'}}>{t('notif_sys_ios_pwa_hint')}</p>
                )}
            </div>
        )}

        {isInteractive && (
            <>
                {state.permission === 'denied' && (
                    <p className="config-status is-error" role="status" style={{marginBottom: '10px'}}>
                        {t('notif_sys_permission_denied')}
                    </p>
                )}

                {state.enabled && state.backgroundDataRestricted && (
                    <div className="config-bg-data-warning" style={{fontSize: '12.5px', border: '1px solid color-mix(in srgb, var(--warning) 45%, transparent)', background: 'color-mix(in srgb, var(--warning) 8%, transparent)', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px'}}>
                        <p style={{margin: 0}}>{t('notif_sys_bg_data_off')}</p>
                        <div className="config-btn-row" style={{marginTop: '8px'}}>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => { void service.openBackgroundDataSettings().catch(() => {}); }}
                            >
                                {t('notif_sys_bg_data_open')}
                            </button>
                        </div>
                    </div>
                )}

                {state.enabled && (
                    <div style={{marginTop: '12px'}}>
                        <div style={{fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px'}}>
                            {t('notif_sys_categories_title')}
                        </div>
                        <div className="config-toggle-list">
                            {SYSTEM_NOTIFICATION_KINDS.map(kind => (
                                <label key={kind} className="config-toggle-row">
                                    <SettingSwitch
                                        name={`notif_kind_${kind}`}
                                        checked={state.categories.includes(kind)}
                                        disabled={busy}
                                        onChange={checked => handleCategoryToggle(kind, checked)}
                                    />
                                    <span>{t(`notif_sys_kind_${kind}`)}</span>
                                </label>
                            ))}
                        </div>
                        <div className="config-btn-row" style={{marginTop: '12px'}}>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={busy}
                                onClick={handleTest}
                            >
                                {t('notif_sys_test_btn')}
                            </button>
                        </div>
                    </div>
                )}

                {statusMsg && (
                    <p
                        className={`config-status ${statusMsg.kind === 'ok' ? 'is-ok' : 'is-error'}`}
                        role="status"
                        style={{marginTop: '10px'}}
                    >
                        {statusMsg.text}
                    </p>
                )}

                <p className="config-help" style={{marginTop: '10px'}}>
                    {state.channel === 'mobile'
                        ? t(state.isIosPlatform ? 'notif_sys_ios_best_effort' : 'notif_sys_android_interval_hint')
                        : t('notif_sys_webpush_hint')}
                    {' '}
                    {t('notif_sys_privacy_note')}
                </p>
            </>
        )}
    </div>;
}
