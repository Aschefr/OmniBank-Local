export interface ToastNotice {
    message: string;
    type: string;
    duration: number;
    action?: {text: string; callback(): void} | null;
    report?: {label: string; title: string; copy(): void};
    undo?: {label: string; apply(): Promise<boolean>};
}

let notices: Array<ToastNotice & {id: number}> = [];
let nextId = 0;
const listeners = new Set<() => void>();

export const toastSnapshot = () => notices;
export function subscribeToasts(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
function publish(next: typeof notices) {
    notices = next;
    listeners.forEach(listener => listener());
}
export function addToast(notice: ToastNotice) {
    publish([...notices, {...notice, id: ++nextId}]);
}
export function removeToast(id: number) {
    publish(notices.filter(notice => notice.id !== id));
}
export function clearToasts() {
    publish([]);
}
