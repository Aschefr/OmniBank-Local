import {useEffect} from 'react';

export function useSessionIdleLock(delay:number,onLock:()=>void) {
    useEffect(() => {
        if (delay <= 0) return;
        const events = ['mousemove','keydown','click','scroll','touchstart'] as const;
        let timer:number;
        const reset = () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(onLock,delay);
        };
        reset();
        events.forEach(event => window.addEventListener(event,reset,{passive:true}));
        return () => {
            window.clearTimeout(timer);
            events.forEach(event => window.removeEventListener(event,reset));
        };
    },[delay,onLock]);
}
