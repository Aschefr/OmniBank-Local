import {useRef, useState, useSyncExternalStore} from 'react';
import {historyActions, type HeaderHistoryState, type HistoryAction} from './headerState';

const icons = {
    undo: ['M3 7v6h6', 'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13'],
    redo: ['M21 7v6h-6', 'M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7'],
};

export function HeaderHistoryControls({state, apply}: {
    state: HeaderHistoryState;
    apply: (action: HistoryAction) => Promise<void>;
}) {
    const buttons = useSyncExternalStore(state.subscribe, state.snapshot);
    const locked = useRef(false);
    const [busy, setBusy] = useState(false);

    async function activate(action: HistoryAction) {
        if (locked.current || !state.snapshot()[action].enabled) return;
        locked.current = true;
        setBusy(true);
        try {
            await apply(action);
        } finally {
            locked.current = false;
            setBusy(false);
        }
    }

    return <div style={{display: 'flex', alignItems: 'center', gap: '4px', marginRight: '6px'}}>
        {historyActions.map(action => {
            const disabled = busy || !buttons[action].enabled;
            return <button key={action} id={action === 'undo' ? 'headerUndoBtn' : 'headerRedoBtn'}
                type="button" disabled={disabled} title={buttons[action].title} onClick={() => activate(action)}
                style={{fontSize: '15px', lineHeight: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    opacity: disabled ? 0.4 : 1, cursor: disabled ? 'not-allowed' : 'pointer', background: 'none', border: 'none',
                    color: 'var(--text-main)', padding: '6px', borderRadius: '6px', transition: 'opacity 0.2s, background 0.2s'}}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {icons[action].map(path => <path key={path} d={path} />)}
                </svg>
            </button>;
        })}
    </div>;
}
