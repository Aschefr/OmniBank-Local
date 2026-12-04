import type {Profile} from './profiles';

export interface LockRequest {profiles:Profile[];activeId:string;picker:boolean;target?:string}
let snapshot = {lock:null as LockRequest | null,idleMinutes:0,revision:0};
const listeners = new Set<()=>void>();
function publish(patch:Partial<typeof snapshot>) {
    snapshot = {...snapshot,...patch,revision:snapshot.revision+('lock' in patch ? 1 : 0)};
    listeners.forEach(listener => listener());
}
export const sessionLock = {
    snapshot:() => snapshot,
    subscribe(listener:()=>void) {listeners.add(listener);return () => {listeners.delete(listener);};},
    show(lock:LockRequest) {publish({lock});},
    close() {if(snapshot.lock) publish({lock:null});},
    cancelEntry() {if(snapshot.lock) publish({lock:{...snapshot.lock,target:undefined}});},
    idle(minutes:number) {publish({idleMinutes:minutes});},
};
