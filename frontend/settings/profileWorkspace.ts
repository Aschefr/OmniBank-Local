import type {Profile,ProfileList} from './profiles';

let profiles:ProfileList | undefined;
let editing:Profile | null = null;
const listeners = new Set<() => void>();
function notify() {listeners.forEach(listener => listener());}
export const profileWorkspace = {
    get:() => profiles,
    editing:() => editing,
    subscribe(listener:() => void) {listeners.add(listener);return () => {listeners.delete(listener);};},
    list(value:ProfileList) {profiles=value;notify();},
    edit(value:Profile | null) {editing=value;notify();},
};
