import {useEffect,useSyncExternalStore} from 'react';
import type {App} from '../app';

type ActivityApp = Pick<App,'activity'|'refreshActiveView'|'refreshSidebar'|'loadNotifications'|'updateAutopilotBadge'|
    'pollBankStatus'|'disposeActivityRefresh'|'_bootTime'|'_lastActiveViewRefreshAt'>;

const refreshEvents = ['transactions_updated','transactions_changed','transactions-changed','transactions:refresh',
    'budgets:refresh','timeline:refresh','categoriesUpdated','categories-changed','recurrences:updated'];
const statusEvents = ['bank_sync_completed','autopilot_updated'];
const ignoredEndpoints = ['/chat/','/feedback','/log_action','/diagnostics','/simulator/','/config','/ai/categorize','/smart-labels/'];

export function ApplicationActivity({app}:{app:ActivityApp}) {
    const ready = useSyncExternalStore(app.activity.subscribe,app.activity.snapshot);
    useEffect(() => {
        if (!ready) return;
        const lifetime = new AbortController();
        let bankRequest:AbortController | null = null;
        let bankTimer:number | undefined, notificationTimer:number | undefined, safetyTimer:number | undefined;
        let viewTimer:number | undefined, mutationTimer:number | undefined;
        let notificationRequest:AbortController | null = null;
        let interval = 15000;
        let waiters:(()=>void)[] = [];
        const delayed = new Set<number>();

        function defer(callback:()=>void, delay:number) {
            const id = window.setTimeout(() => {delayed.delete(id);callback();},delay);
            delayed.add(id);
        }
        function debounce(refresh:()=>Promise<void>) {
            window.clearTimeout(viewTimer);
            return new Promise<void>(resolve => {
                waiters.push(resolve);
                viewTimer = window.setTimeout(async () => {
                    const current = waiters;
                    waiters = [];
                    try {await refresh();}
                    finally {current.forEach(done => done());}
                },100);
            });
        }
        function accelerate() {
            bankRequest?.abort();
            window.clearTimeout(bankTimer);
            const request = new AbortController();
            bankRequest = request;
            async function poll() {
                const delay = document.hidden ? 15000 : await app.pollBankStatus(request.signal).catch(() => 12000);
                if (!request.signal.aborted) bankTimer = window.setTimeout(poll,delay);
            }
            bankTimer = window.setTimeout(poll,2500);
        }
        function notifications(immediate:boolean) {
            window.clearTimeout(notificationTimer);
            notificationRequest?.abort();
            const request = new AbortController();
            notificationRequest = request;
            async function poll() {
                if (document.hidden) return;
                try {await app.loadNotifications(true,request.signal);}
                finally {if (!request.signal.aborted) notificationTimer = window.setTimeout(poll,interval);}
            }
            if (immediate) void poll();
            else notificationTimer = window.setTimeout(poll,interval);
        }
        function setFast(active:boolean) {
            const next = active ? 2500 : 15000;
            if (interval !== next) {interval = next;notifications(false);}
            window.clearTimeout(safetyTimer);
            if (active) safetyTimer = window.setTimeout(() => setFast(false),300000);
        }
        const refresh = () => {void app.refreshActiveView();};
        const update = () => {void app.updateAutopilotBadge();refresh();};
        const visible = () => {
            if (document.hidden) return;
            notifications(true);
            const now = Date.now();
            if (now-app._bootTime < 4000 || now-app._lastActiveViewRefreshAt < 3000) return;
            app._lastActiveViewRefreshAt = now;
            accelerate();
            void Promise.all([app.refreshActiveView(),app.refreshSidebar(),app.updateAutopilotBadge()])
                .catch(error => console.warn('[App] Échec du rafraîchissement au premier plan',error));
        };
        const unsubscribe = window.EventBus?.on('data:mutated', detail => {
            const endpoint = detail && typeof detail==='object' && 'endpoint' in detail ? String(detail.endpoint) : '';
            if (ignoredEndpoints.some(part => endpoint.includes(part))) return;
            window.clearTimeout(mutationTimer);
            mutationTimer = window.setTimeout(() => {
                void Promise.all([app.refreshSidebar(),app.refreshActiveView()])
                    .catch(error => console.warn('[App] Échec du rafraîchissement après modification',error));
            },100);
        });
        const options = {signal:lifetime.signal};
        for (const event of refreshEvents) window.addEventListener(event,refresh,options);
        for (const event of statusEvents) window.addEventListener(event,update,options);
        document.addEventListener('visibilitychange',visible,options);
        app.activity.controls = {defer,debounce,accelerate,setFast};
        notifications(true);
        accelerate();
        return () => {
            lifetime.abort();
            unsubscribe?.();
            bankRequest?.abort();
            notificationRequest?.abort();
            [bankTimer,notificationTimer,safetyTimer,viewTimer,mutationTimer].forEach(timer=>window.clearTimeout(timer));
            delayed.forEach(timer=>window.clearTimeout(timer));
            waiters.forEach(done=>done());
            app.activity.controls = null;
            app.disposeActivityRefresh();
        };
    },[app,ready]);
    return null;
}
