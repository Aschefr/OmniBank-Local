import {useSyncExternalStore, type CSSProperties} from 'react';
import {LineIcon} from '../layout/LineIcon';

type SyncPhase = 'idle' | 'syncing' | 'success' | 'error';
interface SyncState {
    available?: boolean;
    phase: SyncPhase;
    label: string | null;
    progress: number;
    refining: boolean;
}
const listeners = new Set<() => void>();
let snapshot: SyncState = {phase:'idle', label:null, progress:4, refining:false};
export function publishBackgroundSync(change: Partial<SyncState>) {
    if (Object.entries(change).every(([key,value]) => snapshot[key as keyof SyncState] === value)) return;
    snapshot = {...snapshot, ...change};
    listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
const phases = {
    idle: ['lightning', 'bank_sync_run_background_btn'],
    syncing: ['lightning', 'bank_sync_progress_loading'],
    success: ['check-circle', 'bank_sync_progress_done'],
    error: ['warning', 'bank_sync_progress_error'],
    refining: ['sparkle', 'bank_sync_refining'],
} as const;

export function BackgroundSyncButton({id, className = '', cockpit, visible, run, t}: {
    id?: string; className?: string; cockpit?: boolean; visible?: boolean;
    run(): void; t(key: string): string;
}) {
    const state = useSyncExternalStore(subscribe, () => snapshot);
    const phase = state.phase === 'idle' && state.refining ? 'refining' : state.phase;
    const [icon, key] = phases[phase];
    const style: CSSProperties & {'--sync-progress'?: string} = {
        display: (state.available ?? visible) ? undefined : 'none',
        '--sync-progress': state.progress + '%',
    };
    return <button id={id} type="button" className={['overview-bank-sync-btn', className,
        state.phase === 'idle' ? '' : 'is-' + state.phase].filter(Boolean).join(' ')}
        style={style} disabled={phase === 'syncing'} onClick={run} title={t('bank_sync_run_background_tooltip')}>
        <span><LineIcon name={icon} /></span>{' '}
        <span className={cockpit && phase === 'idle' ? 'ov-btn-text-full' : undefined}>{state.label || t(key)}</span>
        {cockpit && phase === 'idle' && <span className="ov-btn-text-short">{t('overview_sync_short')}</span>}
    </button>;
}
