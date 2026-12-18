import {useEffect, useRef, useState} from 'react';
import {SettingSwitch} from './SettingSwitch';
import {phoneAccessService, type PairingCode, type PhoneAccessService, type PhoneAccessStatus} from '../common/phoneAccess';
import {windowsAppService, type WindowsAppService} from '../common/windowsApp';

type Translate = (key: string) => string;

interface Props {
    t: Translate;
    service?: PhoneAccessService;
    windowsApp?: WindowsAppService;
    /** Date lisible ; injectable pour les histoires. */
    formatDate?: (seconds: number) => string;
}

const POLL_MS = 3000;

function fill(text: string, params: Record<string, string>) {
    return Object.entries(params).reduce((out, [name, value]) => out.split(`{${name}}`).join(value), text);
}

function defaultDate(seconds: number) {
    return new Date(seconds * 1000).toLocaleDateString(window.i18n?.currentLang === 'en' ? 'en-GB' : 'fr-FR');
}

/** Appli Windows : ouvrir Sesterix dans le navigateur du téléphone, sur le Wi-Fi de la maison. */
export function PhoneAccessCard({t, service = phoneAccessService, windowsApp = windowsAppService, formatDate = defaultDate}: Props) {
    const [status, setStatus] = useState<PhoneAccessStatus | null>(null);
    const [busy, setBusy] = useState(false);
    const [repair, setRepair] = useState<'running' | 'done' | 'failed' | null>(null);
    const [pairing, setPairing] = useState<PairingCode | null>(null);
    const [paired, setPaired] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const knownDevices = useRef<Set<string>>(new Set());
    const available = windowsApp.available();

    async function refresh() {
        try {
            const next = await service.status();
            setStatus(next);
            return next;
        } catch {
            setError(t('phone_access_error'));
            return null;
        }
    }

    useEffect(() => {
        if (available) void refresh();
    }, [available]); // eslint-disable-line react-hooks/exhaustive-deps

    // Pendant qu'un code est affiché : surveiller l'arrivée du téléphone.
    useEffect(() => {
        if (!pairing) return;
        const timer = window.setInterval(async () => {
            const next = await refresh();
            const added = next?.devices.find(d => !knownDevices.current.has(d.id));
            if (added) {
                setPaired(added.name);
                setPairing(null);
            }
        }, POLL_MS);
        const expiry = window.setTimeout(() => setPairing(null), pairing.ttl_seconds * 1000);
        return () => { window.clearInterval(timer); window.clearTimeout(expiry); };
    }, [pairing]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!available || !status) return null;

    async function toggle(enabled: boolean) {
        setError(null);
        setBusy(true);
        try {
            setStatus(await service.setEnabled(enabled));
        } catch {
            setError(t('phone_access_error'));
        } finally {
            setBusy(false);
        }
    }

    async function checkAgain() {
        setError(null);
        try {
            setStatus(await service.refresh());
        } catch {
            setError(t('phone_access_error'));
        }
    }

    async function repairFirewall() {
        setError(null);
        setRepair('running');
        try {
            const next = await service.repairFirewall();
            setStatus(next);
            setRepair(next.repaired ? 'done' : 'failed');
        } catch {
            setRepair('failed');
        }
    }

    async function startPairing() {
        setError(null);
        setPaired(null);
        knownDevices.current = new Set(status!.devices.map(d => d.id));
        try {
            setPairing(await service.pairingCode());
        } catch {
            setError(t('phone_access_error'));
        }
    }

    async function remove(id: string) {
        setError(null);
        try {
            await service.removeDevice(id);
            await refresh();
        } catch {
            setError(t('phone_access_error'));
        }
    }

    // Nouveau jeton pour ce téléphone : l'ancien (cookie copié, téléphone perdu…) ne vaut plus rien.
    async function pairAgain(id: string) {
        setError(null);
        try {
            await service.removeDevice(id);
            await refresh();
        } catch {
            setError(t('phone_access_error'));
            return;
        }
        await startPairing();
    }

    const address = status.listening[0] ? `http://${status.listening[0]}:${status.port}` : null;
    const alertStyle = {fontSize: '12.5px', border: '1px solid color-mix(in srgb, var(--warning) 45%, transparent)', background: 'color-mix(in srgb, var(--warning) 8%, transparent)', borderRadius: '8px', padding: '10px 12px', marginBottom: '12px'};

    return <div className="config-card" id="configPhoneAccessCard">
        <h3>
            <span className="config-h-icon">
                <svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="6" y="2" width="12" height="20" rx="2" />
                    <line x1="11" y1="18" x2="13" y2="18" />
                </svg>
            </span>
            <span data-i18n="phone_access_title">{t('phone_access_title')}</span>
        </h3>
        <p style={{color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '12px'}} data-i18n="phone_access_desc">{t('phone_access_desc')}</p>
        <label className="config-toggle-row">
            <SettingSwitch name="phone_access" checked={status.enabled} disabled={busy} onChange={toggle} />
            <span data-i18n="phone_access_enable">{t('phone_access_enable')}</span>
        </label>

        {status.enabled && <div className="phone-access-on" style={{marginTop: '14px'}}>
            {status.firewall === 'blocked' && repair !== 'done' && <div className="phone-access-firewall" role="alert" style={alertStyle}>
                <p style={{margin: 0, fontWeight: 600}}>{t('phone_access_firewall_title')}</p>
                <p style={{margin: '4px 0 0'}}>{t('phone_access_firewall_body')}</p>
                <div className="config-btn-row" style={{marginTop: '8px'}}>
                    <button type="button" className="btn btn-secondary" disabled={repair === 'running'} onClick={() => void repairFirewall()}>{t('phone_access_repair')}</button>
                </div>
                {repair === 'running' && <p className="config-help" role="status" style={{margin: '6px 0 0'}}>{t('phone_access_repairing')}</p>}
                {repair === 'failed' && <p className="config-status is-error" role="status" style={{margin: '6px 0 0'}}>{t('phone_access_repair_failed')}</p>}
            </div>}
            {repair === 'done' && <p className="config-status is-ok" role="status" style={{margin: '0 0 10px'}}>{t('phone_access_repaired')}</p>}

            {!status.private_network && <div className="phone-access-public" role="alert" style={alertStyle}>
                <p style={{margin: 0, fontWeight: 600}}>{t('phone_access_public_title')}</p>
                <p style={{margin: '4px 0 0'}}>{t('phone_access_public_body')}</p>
                <div className="config-btn-row" style={{marginTop: '8px'}}>
                    <button type="button" className="btn btn-secondary" onClick={() => void checkAgain()}>{t('phone_access_check_again')}</button>
                </div>
            </div>}

            {status.private_network && status.listen_error === 'port_busy' && <div className="phone-access-port" role="alert" style={alertStyle}>
                <p style={{margin: 0}}>{t('phone_access_port_busy')}</p>
                <div className="config-btn-row" style={{marginTop: '8px'}}>
                    <button type="button" className="btn btn-secondary" onClick={() => void checkAgain()}>{t('phone_access_check_again')}</button>
                </div>
            </div>}

            {address && <p style={{fontSize: '13px', margin: '0 0 10px'}}>
                {t('phone_access_address')} <strong style={{userSelect: 'all'}}>{address}</strong>
            </p>}

            {status.active && (pairing ? <div className="phone-access-pairing" style={{display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap', margin: '6px 0 12px'}}>
                {pairing.qr_svg && <img alt={t('phone_access_qr_alt')} width={168} height={168} style={{borderRadius: '8px', background: '#fff'}}
                    src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pairing.qr_svg)} />}
                <div style={{minWidth: '200px', flex: 1}}>
                    <div style={{fontSize: '12px', color: 'var(--text-muted)'}}>{t('phone_access_code_label')}</div>
                    <div className="phone-access-code" style={{fontSize: '28px', fontWeight: 700, letterSpacing: '0.12em', fontVariantNumeric: 'tabular-nums'}}>
                        {pairing.code.slice(0, 3)} {pairing.code.slice(3)}
                    </div>
                    <p className="config-help" style={{margin: '6px 0 0'}}>{t('phone_access_pairing_help')}</p>
                    <div className="config-btn-row" style={{marginTop: '8px'}}>
                        <button type="button" className="btn btn-secondary" onClick={() => setPairing(null)}>{t('phone_access_pairing_cancel')}</button>
                    </div>
                </div>
            </div> : <div className="config-btn-row">
                <button type="button" className="btn btn-primary" onClick={() => void startPairing()}>{t('phone_access_pair_button')}</button>
            </div>)}

            {paired && <p className="config-status is-ok" role="status" style={{marginTop: '8px'}}>{fill(t('phone_access_paired'), {name: paired})}</p>}

            <div style={{marginTop: '14px'}}>
                <div style={{fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px'}}>{t('phone_access_devices_title')}</div>
                {status.devices.length === 0
                    ? <p className="config-help" style={{margin: 0}}>{t('phone_access_no_device')}</p>
                    : <ul className="phone-access-devices" style={{listStyle: 'none', margin: 0, padding: 0}}>
                        {status.devices.map(device => <li key={device.id} style={{display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 0', borderTop: '1px solid var(--border-color, rgba(127,127,127,.2))'}}>
                            <span style={{flex: 1, fontSize: '13px'}}>
                                {device.name}
                                <span style={{display: 'block', fontSize: '11.5px', color: 'var(--text-muted)'}}>
                                    {fill(t('phone_access_device_dates'), {added: formatDate(device.created_at), seen: formatDate(device.last_seen)})}
                                </span>
                            </span>
                            <button type="button" className="btn btn-secondary" onClick={() => void pairAgain(device.id)}>{t('phone_access_pair_again')}</button>
                            <button type="button" className="btn btn-secondary" onClick={() => void remove(device.id)}>{t('phone_access_remove')}</button>
                        </li>)}
                    </ul>}
            </div>
            <p className="config-help" style={{marginTop: '10px'}}>{t('phone_access_vault_note')}</p>
        </div>}

        {error && <p className="config-status is-error" role="status" style={{marginTop: '8px'}}>{error}</p>}
    </div>;
}
