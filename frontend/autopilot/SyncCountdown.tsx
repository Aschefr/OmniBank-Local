import {countdownLabel} from './countdown';
import {createRef, useEffect, useImperativeHandle, useState, type MouseEvent} from 'react';
import {Icon} from './AutomationSettings';

export type CountdownState = {kind:'hidden'|'locked'|'running'|'import'} | {kind:'scheduled';label:string;title:string};
export const syncCountdown = createRef<{show(state:CountdownState):void;schedule(end:number,due:()=>void):void}>();

interface Props {
    t(key:string):string;
    inspect(event:MouseEvent):void;
    unlock():void;
}
export function CountdownDisplay({state,t,inspect,unlock}:Props & {state:CountdownState}) {
    return <div id="apHeroCylonScanner" className="ap-cylon-scanner-slot" style={{display:state.kind==='hidden'?'none':'flex',cursor:'pointer',zIndex:2}}
        role={state.kind === 'locked' ? undefined : 'button'} tabIndex={state.kind === 'locked' ? undefined : 0}
        aria-label={t('autopilot_next_sync_label')} title={t('autopilot_sync_inspect_title')}
        onClick={inspect} onKeyDown={event => {
            if (event.target===event.currentTarget && (event.key==='Enter' || event.key===' ')) {
                event.preventDefault();event.currentTarget.click();
            }
        }}>
        <div className="ap-cylon-track"><div className="ap-cylon-eye"/></div>
        <div className="ap-cylon-content">
            <span className="ap-cylon-label" data-i18n="autopilot_next_sync_label">{t('autopilot_next_sync_label')}</span>
            <span id="apHeroCountdownTime" className="ap-cylon-time" title={state.kind==='scheduled'?state.title:undefined}>
                {state.kind==='locked' ? <span role="button" tabIndex={0} style={{color:'#f59e0b',fontSize:12,cursor:'pointer',fontWeight:700}}
                    onClick={e => {e.stopPropagation();unlock();}} onKeyDown={e => {
                        if (e.key==='Enter' || e.key===' ') {e.preventDefault();e.stopPropagation();unlock();}
                    }} title={t('autopilot_vault_locked_title')}><Icon name="lock-simple" size={13}/> {t('autopilot_vault_locked')}</span>
                    : state.kind==='scheduled' ? state.label : state.kind==='running' ? t('autopilot_sync_running') : state.kind==='import' ? t('autopilot_sync_on_import') : '--'}
            </span>
        </div>
    </div>;
}

export function SyncCountdown(props:Props) {
    const [state,show]=useState<CountdownState>({kind:'hidden'});
    const [schedule,setSchedule]=useState<{end:number;due:()=>void}|null>(null);
    useImperativeHandle(syncCountdown,() => ({
        show(value) {setSchedule(null);show(value);},
        schedule(end,due) {setSchedule({end,due});},
    }),[]);
    useEffect(() => {
        if (!schedule) return;
        const title=props.t('autopilot_sync_next_scheduled').replace('{datetime}',new Date(schedule.end).toLocaleString());
        const tick=() => {
            const remaining=Math.max(0,Math.floor((schedule.end-Date.now())/1000));
            if (remaining) show({kind:'scheduled',label:countdownLabel(remaining),title});
            else {
                setSchedule(null);
                show({kind:'running'});
                schedule.due();
            }
        };
        const timer=window.setInterval(tick,1000);
        tick();
        return () => window.clearInterval(timer);
    },[schedule,props.t]);
    return <CountdownDisplay {...props} state={state}/>;
}
