import type {Notice} from './presentation';

export interface PendingTransfer {amount:number;cross_profile_link_id:string;date_operation:string;from_account_name?:string;to_account_name?:string;origin_subject?:string}
export interface NotificationData {active:Notice[]; archived:Notice[]; transfers:PendingTransfer[]}

let snapshot:NotificationData = {active:[], archived:[], transfers:[]};
const listeners = new Set<() => void>();

export const notificationFeed = {
    snapshot:() => snapshot,
    subscribe(listener:() => void) {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    },
    publish(data:NotificationData) {
        snapshot = data;
        for (const listener of listeners) listener();
    },
    find(id:number) {
        return snapshot.active.find(item => item.id === id) ?? snapshot.archived.find(item => item.id === id);
    },
};
