export interface TokenUsage {used:number; limit:number; num_ctx?:number}
const initial = {generating:false, focusRequest:0, compressing:false, usage:null as TokenUsage|null};
let state = initial;
let generation = 0;
const listeners = new Set<() => void>();
function publish(update:Partial<typeof initial>) {
    state = {...state,...update};
    for (const listener of listeners) listener();
}

export const chatActivity = {
    snapshot:() => state,
    subscribe(listener:() => void) {
        listeners.add(listener);
        return () => {listeners.delete(listener);};
    },
    begin() {
        const id = ++generation;
        publish({generating:true});
        return (focus:boolean) => {
            if (id === generation) this.finish(focus);
        };
    },
    finish(focus:boolean) {
        generation++;
        publish({generating:false,focusRequest:state.focusRequest+Number(focus)});
    },
    updateUsage(compressing:boolean,usage:TokenUsage) {
        if (state.compressing === compressing && state.usage?.used === usage.used &&
            state.usage.limit === usage.limit && state.usage.num_ctx === usage.num_ctx) return;
        publish({compressing,usage:{...usage}});
    },
    reset() {
        generation++;
        publish({...initial,focusRequest:state.focusRequest});
    },
};
