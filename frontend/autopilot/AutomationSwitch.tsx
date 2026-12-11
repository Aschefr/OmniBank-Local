import {LineIcon} from '../layout/LineIcon';
import {useEffect, useRef, useState} from 'react';
import {activateAutomationMaster} from './automationRules';

export function useAutomationMaster(initial:boolean, close:()=>void, t:(key:string)=>string) {
    const [active,setActive] = useState(initial);
    const [pending,setPending] = useState(false);
    const mounted = useRef(false);
    const saving = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    async function activate() {
        if (saving.current || active) return;
        saving.current = true;
        setPending(true);
        try {
            await activateAutomationMaster();
            if (mounted.current) {
                setActive(true);
                showToast(t('automations_switch_activated'),'success');
            }
        } catch {
            if (mounted.current) showToast(t('autopilot_toast_subtoggle_error'),'error');
        } finally {
            saving.current = false;
            if (mounted.current) setPending(false);
        }
    }
    function openCenter() {
        close();
        window.app.loadView('autopilot');
    }
    return {active, pending, activate, openCenter, t};
}

export function AutomationSwitch({active,pending,activate,openCenter,t}:ReturnType<typeof useAutomationMaster>) {
    return <div className={'automations-switch ' + (active ? 'is-active' : 'is-standby')} role="status">
        {active ? <span className="automations-switch-dot" aria-hidden="true"/> : <span className="automations-switch-icon" aria-hidden="true"><LineIcon name="pause-circle"/></span>}
        <div className="automations-switch-text">
            <strong>{t(active ? 'automations_switch_active_title' : 'automations_standby_title')}</strong>
            <span>{t(active ? 'automations_switch_active_desc' : 'automations_standby_desc')}</span>
        </div>
        {!active && <button type="button" className="btn btn-sm btn-primary automations-switch-activate"
            disabled={pending} onClick={activate}>{t('automations_switch_activate')}</button>}
        <button type="button" className="btn btn-sm btn-ghost automations-switch-link" onClick={openCenter}>{t('automations_switch_center')}</button>
    </div>;
}
