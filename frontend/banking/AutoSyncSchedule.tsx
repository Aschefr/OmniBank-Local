import {useState, useSyncExternalStore} from 'react';
import {AutoSyncFields} from './VaultControls';

interface Schedule {
    connected: boolean;
    unlocked: boolean;
    enabled: boolean;
    masterEnabled: boolean;
    interval: number;
    actions: {
        toggleAutoSync(enabled: boolean): Promise<void>;
        changeAutoSyncInterval(hours: string): Promise<void>;
        unlockVaultManually(): Promise<void>;
    };
}
const listeners = new Set<() => void>();
let current: Schedule | null = null;
export function publishSchedule(next: Schedule | null) {
    current = next;
    listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

/** Une banque est connectée : le réglage du relevé automatique a un sens */
export function useAutoSyncConnected() {
    return !!useSyncExternalStore(subscribe, () => current)?.connected;
}

export function AutoSyncSchedule({pilot, t}: {pilot?: boolean; t(key: string): string}) {
    const state = useSyncExternalStore(subscribe, () => current);
    const [pending, setPending] = useState(false);
    const connected = !!state?.connected;
    const warning = !!state?.enabled && (!pilot || state.masterEnabled) && !state.unlocked;
    const active = warning || !!(state?.enabled && state.unlocked);
    const interval = state?.interval ?? 24;
    const tooltip = warning ? 'warning' : active ? 'active' : state?.unlocked ? 'enable' : 'enable_locked';
    async function save(action: () => Promise<void>) {
        if (pending) return;
        setPending(true);
        try { await action(); }
        finally { setPending(false); }
    }
    const widget = <div id={pilot ? 'apAutoSyncCompact' : 'bankSyncAutoSyncCompact'}
        className={'bank-sync-auto-sync-widget' + (pilot ? ' bank-sync-auto-sync-widget-slot' : '') +
            ' is-' + (warning ? 'locked-warning' : active ? 'active' : 'disabled')}
        title={t('bank_sync_auto_sync_'+tooltip+'_tooltip').replace('{interval}',String(interval))}
        style={{display:connected ? 'inline-flex' : 'none', height:pilot ? 40 : 36, alignItems:'center', gap:8, padding:'0 12px',
            background:warning ? 'color-mix(in srgb, var(--warning) 12%, transparent)' : active ? 'color-mix(in srgb, var(--success) 8%, transparent)' : 'var(--bg-card)',
            border:warning ? '1.5px dashed var(--warning)' : active ? '1px solid color-mix(in srgb, var(--success) 40%, transparent)' : '1px solid var(--border-color)',
            borderRadius:9, fontSize:12, fontWeight:600, color:warning ? 'var(--warning)' : active ? 'var(--text-main)' : 'var(--text-muted)',
            boxSizing:'border-box', boxShadow:warning ? '0 0 12px color-mix(in srgb, var(--warning) 15%, transparent)' : '0 1px 3px rgba(0,0,0,0.08)',
            transition:'all 0.25s ease'}}>
        {connected && state && <AutoSyncFields active={active} warning={warning} interval={interval} t={t} disabled={pending}
            toggle={enabled => void save(() => state.actions.toggleAutoSync(enabled))}
            change={hours => void save(() => state.actions.changeAutoSyncInterval(hours))}
            unlock={() => void save(() => state.actions.unlockVaultManually())}/>}
    </div>;
    if (pilot && !connected) return null;
    return pilot ? <div id="apBankSyncGroup" className="autopilot-toolbar-group ap-toolbar-sync-group"
        style={{display:'inline-flex'}}>{widget}</div> : widget;
}
