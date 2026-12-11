import {Icon} from '../autopilot/AutomationSettings';
import {renderContainer} from '../containerRoot';

type VaultMode = 'client' | 'server' | 'locked';
interface VaultProps {mode:VaultMode;time:string;t(key:string):string;activate():void;inline?:boolean}
const vaultStyles = {
    client:{rgb:'16,185,129',color:'var(--success)',icon:'lock-simple-open',key:'unlocked'},
    server:{rgb:'99,102,241',color:'var(--accent)',icon:'globe',key:'unlocked_remote'},
    locked:{rgb:'245,158,11',color:'var(--warning)',icon:'lock-simple',key:'locked'},
};
export function VaultIndicator({mode,time,t,activate,inline}:VaultProps) {
    const {rgb,color,icon,key} = vaultStyles[mode];
    const label = t('bank_sync_vault_'+key);
    const action = mode === 'server' ? t('bank_sync_vault_unlocked_remote_action') : t('bank_sync_vault_unlock_action');
    const title = t('bank_sync_vault_'+key+'_tooltip').replace('{time}',time);
    const style = inline ? {color,fontWeight:700,cursor:'pointer',textDecoration:mode === 'locked' ? 'underline' : undefined} : {
        color,fontSize:12,fontWeight:600,background:'rgba('+rgb+',0.12)',border:'1px solid rgba('+rgb+',0.3)',height:36,padding:'0 12px',
        borderRadius:9,display:'inline-flex',alignItems:'center',gap:6,cursor:'pointer',transition:'all 0.2s ease',boxSizing:'border-box' as const,lineHeight:1,
    };
    return <span role="button" tabIndex={0} className={inline ? undefined : 'bank-sync-vault-pill'} style={style} title={title}
        onClick={activate} onKeyDown={event => {if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); activate();}}}>
        <Icon name={icon} size={14}/>{' '}
        <span className={!inline && mode !== 'locked' ? 'bank-sync-vault-pill-text' : undefined}>{label}{mode !== 'locked' && ' ('+time+')'}</span>{' '}
        {mode === 'client' ? !inline && <span style={{fontSize:12,opacity:0.75}} title={t('bank_sync_vault_lock_now_tooltip')}><Icon name="lock-simple" size={13}/></span>
            : (!inline || mode === 'locked') && <span style={{fontSize:inline ? undefined : 12,textDecoration:'underline',fontWeight:700}}>{action}</span>}
    </span>;
}

interface AutoSyncProps {disabled?:boolean;active:boolean;warning:boolean;interval:number;t(key:string):string;toggle(value:boolean):void;change(value:string):void;unlock():void}
export function AutoSyncFields({active,warning,interval,t,toggle,change,unlock,disabled}:AutoSyncProps) {
    const options = [...new Set([3,5,8,12,24,36,48,interval])].sort((a,b) => a-b);
    const label = t('bank_sync_auto_sync_label');
    const color = warning ? 'var(--warning)' : active ? 'var(--success)' : 'var(--accent)';
    return <>
        <label style={{display:'inline-flex',alignItems:'center',gap:6,cursor:'pointer',margin:0,whiteSpace:'nowrap'}}>
            <input type="checkbox" disabled={disabled} checked={active} onChange={e => toggle(e.currentTarget.checked)} style={{margin:0,cursor:'pointer',accentColor:color,width:15,height:15}}/>
            <span style={{display:'inline-flex',alignItems:'center',gap:warning ? 4 : 5}}><Icon name={warning ? 'warning' : 'alarm'} size={15}/>
                {active ? <strong style={{color}}>{label}{warning && ' :'}</strong> : <span>{label}</span>}</span>
        </label>
        <select disabled={disabled} aria-label={label} className="input-styled" value={interval} onChange={e => change(e.currentTarget.value)}
            style={{height:26,fontSize:12,padding:'0 8px',border:'1px solid '+(warning ? 'color-mix(in srgb, var(--warning) 40%, transparent)' : active ? 'color-mix(in srgb, var(--success) 30%, transparent)' : 'var(--border-color)'),
                borderRadius:6,background:warning ? 'rgba(0,0,0,0.25)' : active ? 'rgba(0,0,0,0.15)' : 'transparent',
                color:warning ? color : active ? 'var(--text-main)' : 'var(--text-muted)',fontWeight:active ? 700 : 600,cursor:'pointer'}}>
            {options.map(hours => <option value={hours} key={hours}>{hours}h</option>)}
        </select>
        {warning ? <button type="button" className="btn" disabled={disabled} onClick={unlock} title={t('bank_sync_vault_locked_tooltip')}
            style={{height:26,padding:'0 10px',fontSize:12,fontWeight:700,background:color,color:'#1e1e2d',borderRadius:6,border:'none',cursor:'pointer',whiteSpace:'nowrap',display:'inline-flex',alignItems:'center',gap:4}}>
            <Icon name="lock-simple-open" size={14}/> <span>{t('bank_sync_auto_sync_unlock_btn')}</span>
        </button> : active && <span style={{fontSize:12,fontWeight:700,color,background:'color-mix(in srgb, var(--success) 16%, transparent)',padding:'3px 8px',borderRadius:6,display:'inline-flex',alignItems:'center',gap:5,height:24,boxSizing:'border-box'}}
            title={t('bank_sync_auto_sync_active_pill_tooltip').replace('{interval}',String(interval))}>
            <span style={{width:6,height:6,background:color,borderRadius:'50%',display:'inline-block'}}/> {t('bank_sync_auto_sync_active')}
        </span>}
    </>;
}
export function renderVault(host:HTMLElement,props:VaultProps,connected:boolean) {
    renderContainer(host,connected ? <VaultIndicator {...props}/> : props.inline ? <span style={{color:'var(--text-muted)'}}>{props.t('bank_sync_no_connected_bank')}</span> : null);
}
