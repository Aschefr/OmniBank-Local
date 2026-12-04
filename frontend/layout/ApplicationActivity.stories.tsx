import {api} from '../common/api';
import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fireEvent,fn,spyOn,waitFor} from 'storybook/test';
import {ApplicationActivity} from './ApplicationActivity';
import {ApplicationActivityState} from './applicationActivityState';
import {UnavailableRoute} from './UnavailableRoute';

function fixture() {
    return {activity:new ApplicationActivityState(),_bootTime:0,_lastActiveViewRefreshAt:0,
        refreshActiveView:fn(async()=>{}),refreshSidebar:fn(async()=>{}),updateAutopilotBadge:fn(async()=>{}),
        pollBankStatus:fn(async(_signal:AbortSignal)=>1500),loadNotifications:fn(async(_silent?:boolean,_signal?:AbortSignal)=>{}),
        disposeActivityRefresh:fn()};
}
function Harness({app}:{app:ReturnType<typeof fixture>}) {
    const [mounted,setMounted] = useState(true);
    return <>{mounted && <ApplicationActivity app={app}/>}
        <button onClick={()=>app.activity.start()}>Start</button>
        <button onClick={()=>setMounted(false)}>Unmount</button></>;
}
export default {title:'Application/Refresh and polling',component:Harness} satisfies Meta<typeof Harness>;

export const PollingAndCleanup:StoryObj<typeof Harness> = {
    args:{app:fixture()},
    play:async({canvas,args:{app}})=>{
        const timers = new Map<number,{delay:number;run:()=>void}>();
        let next=100000;
        const browserTimers: Pick<Window,'setTimeout'|'clearTimeout'>=window;
        const originalSet=browserTimers.setTimeout.bind(window);
        const originalClear=browserTimers.clearTimeout.bind(window);
        const scheduled=spyOn(browserTimers,'setTimeout').mockImplementation((handler,delay,...args)=>{
            if(typeof handler==='function' && [100,2500,15000,300000,1500,77].includes(delay || 0)) {
                const id=next++;timers.set(id,{delay:delay!,run:()=>handler(...args)});return id;
            }
            return originalSet(handler,delay,...args);
        });
        const cleared=spyOn(browserTimers,'clearTimeout').mockImplementation(id=>{
            if(id!==undefined && timers.delete(id)) return;
            originalClear(id);
        });
        async function tick(delay:number) {
            const found=[...timers].find(([,timer])=>timer.delay===delay);
            await expect(found).toBeDefined();
            const [id,timer]=found!;timers.delete(id);timer.run();await Promise.resolve();
        }
        const wasBus=window.EventBus;
        let mutation:((value:unknown)=>void)|undefined;
        const off=fn(()=>{mutation=undefined;});
        window.EventBus={...wasBus,on:(_event,handler)=>{mutation=handler;return off;}};
        try {
            await fireEvent.click(canvas.getByText('Start'));
            await waitFor(()=>expect(app.activity.controls).not.toBeNull());
            await expect(app.loadNotifications).toHaveBeenCalledTimes(1);
            const active=app.activity.controls!;
            const debounced=fn(async()=>{});
            const calls=[active.debounce(debounced),active.debounce(debounced)];
            await tick(100);await Promise.all(calls);
            await expect(debounced).toHaveBeenCalledTimes(1);
            mutation?.({endpoint:'/api/chat/sessions'});await expect(timers.size).toBe(2);
            mutation?.({endpoint:'/api/transactions'});mutation?.({endpoint:'/api/transactions'});
            await tick(100);await expect(app.refreshSidebar).toHaveBeenCalledTimes(1);
            window.dispatchEvent(new Event('transactions:refresh'));await expect(app.refreshActiveView).toHaveBeenCalledTimes(2);
            window.dispatchEvent(new Event('bank_sync_completed'));await expect(app.updateAutopilotBadge).toHaveBeenCalledTimes(1);
            await fireEvent(document,new Event('visibilitychange'));await expect(app.refreshSidebar).toHaveBeenCalledTimes(2);
            await fireEvent(document,new Event('visibilitychange'));await expect(app.refreshSidebar).toHaveBeenCalledTimes(2);
            active.setFast(true);await expect([...timers.values()].some(t=>t.delay===300000)).toBe(true);
            await tick(300000);await expect([...timers.values()].some(t=>t.delay===15000)).toBe(true);
            let finishBank!:()=>void,finishNotification!:()=>void;
            app.pollBankStatus.mockImplementationOnce(()=>new Promise(resolve=>{finishBank=()=>resolve(1500);}));
            app.loadNotifications.mockImplementationOnce(()=>new Promise(resolve=>{finishNotification=resolve;}));
            await tick(2500);await tick(15000);
            const bankSignal=app.pollBankStatus.mock.calls.at(-1)![0];
            const notificationSignal=app.loadNotifications.mock.calls.at(-1)![1]!;
            const delayed=fn();active.defer(delayed,77);
            const pending=active.debounce(debounced);
            await fireEvent.click(canvas.getByText('Unmount'));await pending;
            await expect(off).toHaveBeenCalledOnce();
            await expect(bankSignal.aborted && notificationSignal.aborted).toBe(true);
            await expect(app.activity.controls).toBeNull();
            finishBank();finishNotification();await Promise.resolve();await Promise.resolve();
            await expect(timers.size).toBe(0);await expect(delayed).not.toHaveBeenCalled();
            const count=app.refreshActiveView.mock.calls.length;
            window.dispatchEvent(new Event('transactions:refresh'));
            await fireEvent(document,new Event('visibilitychange'));
            await expect(app.refreshActiveView).toHaveBeenCalledTimes(count);
        } finally {scheduled.mockRestore();cleared.mockRestore();window.EventBus=wasBus;}
    },
};
export const UnknownRoute:StoryObj<typeof Harness> = {
    render:()=> <UnavailableRoute title={'Future <route>'} message="Under construction"/>,
    play:async({canvas})=>{
        await expect(canvas.getByRole('heading',{name:'Future <route>'})).toBeVisible();
        await expect(canvas.getByText('Under construction')).toBeVisible();
    },
};
export const IndependentPollRequests:StoryObj<typeof Harness> = {
    render:()=> <p>Independent refresh requests</p>,
    play:async()=>{
        const controller=new AbortController();
        const releases:(()=>void)[]=[];
        const request=spyOn(window,'fetch').mockImplementation((_url,options)=>new Promise<Response>((resolve,reject)=>{
            options?.signal?.addEventListener('abort',()=>reject(new DOMException('Cancelled','AbortError')),{once:true});
            releases.push(()=>resolve(new Response('{"balance":1032.45}')));
        }));
        try {
            const poll=api.get('/api/lifecycle-finances-fixture',{signal:controller.signal}).catch(error=>error.name);
            const ordinary=api.get<{balance:number}>('/api/lifecycle-finances-fixture');
            const second=api.get<{balance:number}>('/api/lifecycle-finances-fixture');
            await expect(request).toHaveBeenCalledTimes(2);
            controller.abort();releases[1]();
            await expect(await poll).toBe('AbortError');
            await expect(await Promise.all([ordinary,second])).toEqual([{balance:1032.45},{balance:1032.45}]);
        } finally {request.mockRestore();api._invalidateInflight();}
    },
};
