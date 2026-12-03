export function canResumeScroll(distanceFromBottom: number, elapsedSinceScrollUp: number) {
    return distanceFromBottom <= 8 && elapsedSinceScrollUp > 400;
}

// The streaming and history services read the same preference and pause state as React.
function createScrollState() {
    let enabled = true;
    let paused = false;
    try { enabled = localStorage.getItem('chat_autoscroll_enabled') !== 'false'; } catch {}
    const listeners = new Set<() => void>();
    const notify = () => listeners.forEach(listener => listener());
    return {
        subscribe(listener:() => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
        snapshot:() => !enabled ? 'disabled' as const : paused ? 'paused' as const : 'active' as const,
        get enabled() {return enabled;},
        set enabled(value:boolean) {
            const changed = enabled !== value;
            enabled = value;
            try {localStorage.setItem('chat_autoscroll_enabled',String(enabled));} catch {}
            if (changed) notify();
        },
        get paused() {return paused;},
        set paused(value:boolean) {
            if (paused === value) return;
            paused = value;
            notify();
        },
    };
}
export const chatScroll = createScrollState();
export type ScrollState = typeof chatScroll;

export function installAutoScrollPreference(view:object,state = createScrollState()) {
    Object.defineProperties(view, {
        autoScrollEnabled:{configurable:true,enumerable:true,get:() => state.enabled,set:(value:boolean) => {state.enabled = !!value;}},
        userHasScrolledUp:{configurable:true,enumerable:true,get:() => state.paused,set:(value:boolean) => {state.paused = !!value;}},
    });
}
