export type SecurityDialog =
    | {kind:'pin';id:string;hasPin:boolean}
    | {kind:'delete';id:string;name:string};

let current:SecurityDialog | null = null;
const listeners = new Set<() => void>();
export const profileSecurity = {
    get:() => current,
    subscribe(listener:() => void) {listeners.add(listener); return () => {listeners.delete(listener);};},
    show(dialog:SecurityDialog | null) {
        current = dialog;
        listeners.forEach(notify => notify());
    },
};
