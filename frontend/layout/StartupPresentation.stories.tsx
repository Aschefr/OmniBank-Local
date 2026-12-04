import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fireEvent,fn,spyOn,waitFor} from 'storybook/test';
import {StartupPresentation} from './StartupPresentation';
import {StartupState} from './startupState';
import en from '../../static/i18n/en.json';

function Harness({state,app}:{state:StartupState;app:{init:()=>Promise<void>;showChangelog:()=>void}}) {
    const [mounted,setMounted]=useState(false);
    return <>{mounted && <StartupPresentation state={state} app={app}/>}
        <button onClick={()=>setMounted(true)}>Mount</button><button onClick={()=>setMounted(false)}>Unmount</button></>;
}
export default {title:'Application/Startup presentation',component:Harness} satisfies Meta<typeof Harness>;
export const BootAndDispose:StoryObj<typeof Harness>={
    args:{state:new StartupState(),app:{init:fn(async()=>{}),showChangelog:fn()}},
    play:async({canvas,args})=>{
        const previous=localStorage.getItem('site_lang'), switching=sessionStorage.getItem('omni_switching_profile');
        const browser:Pick<Window,'setTimeout'|'clearTimeout'>=window;
        const set=browser.setTimeout.bind(window),clear=browser.clearTimeout.bind(window);
        const timers=new Map<number,{delay:number;run:()=>void}>();
        let id=90000;
        const add=spyOn(browser,'setTimeout').mockImplementation((run,delay,...args)=>{
            if(typeof run==='function' && [300,1500,5000].includes(delay || 0)) {
                timers.set(++id,{delay:delay!,run:()=>run(...args)});return id;
            }
            return set(run,delay,...args);
        });
        const remove=spyOn(browser,'clearTimeout').mockImplementation(id=>{if(id===undefined || !timers.delete(id)) clear(id);});
        const elapsed=async(delay:number)=>{
            const entry=[...timers].find(([,v])=>v.delay===delay);
            await expect(entry).toBeDefined();timers.delete(entry![0]);entry![1].run();
        };
        try {
            localStorage.setItem('site_lang','en');sessionStorage.setItem('omni_switching_profile','true');
            await fireEvent.click(canvas.getByText('Mount'));
            await expect(canvas.getByRole('status')).toHaveTextContent(en.loader_switching_profile_title);
            await waitFor(()=>expect(args.app.init).toHaveBeenCalledTimes(1));
            args.state.requestNotes();await waitFor(()=>expect(timers.size).toBe(2));
            await elapsed(1500);await expect(args.app.showChangelog).toHaveBeenCalledOnce();
            await elapsed(5000);await waitFor(()=>expect(sessionStorage.getItem('omni_switching_profile')).toBeNull());
            await elapsed(300);await waitFor(()=>expect(canvas.queryByRole('status')).toBeNull());
            args.state.requestNotes();await waitFor(()=>expect(timers.size).toBe(1));
            await fireEvent.click(canvas.getByText('Unmount'));
            await expect(timers.size).toBe(0);
        } finally {
            add.mockRestore();remove.mockRestore();
            if(previous===null)localStorage.removeItem('site_lang');else localStorage.setItem('site_lang',previous);
            if(switching===null)sessionStorage.removeItem('omni_switching_profile');else sessionStorage.setItem('omni_switching_profile',switching);
        }
    },
};
