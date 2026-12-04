import type {ReactNode} from 'react';
import {mountDialog} from '../mountDialog';

export class RecurrenceEffects {
    private readonly lifetime = new AbortController();
    readonly signal = this.lifetime.signal;
    private readonly timers = new Set<number>();
    private readonly frames = new Set<number>();

    delay(callback:()=>void, ms:number) {
        if (this.signal.aborted) return;
        const id=window.setTimeout(()=>{ this.timers.delete(id); callback(); },ms);
        this.timers.add(id);
    }

    frame(callback:()=>void) {
        if (this.signal.aborted) return;
        const id=requestAnimationFrame(()=>{ this.frames.delete(id); callback(); });
        this.frames.add(id);
    }

    dispose() {
        this.lifetime.abort();
        this.timers.forEach(id=>window.clearTimeout(id));
        this.frames.forEach(id=>cancelAnimationFrame(id));
        this.timers.clear();
        this.frames.clear();
    }
}

export function mountSeriesDialog(content:(close:()=>void)=>ReactNode,signal?:AbortSignal,afterClose?:()=>void) {
    if (signal?.aborted) {
        afterClose?.();
        return () => {};
    }
    let closed=false;
    const close=()=>{
        if (closed) return;
        closed=true;
        signal?.removeEventListener('abort',close);
        unmount();
        afterClose?.();
    };
    const unmount=mountDialog(()=>content(close));
    signal?.addEventListener('abort',close,{once:true});
    return close;
}
