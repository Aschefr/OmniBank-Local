import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,spyOn} from 'storybook/test';
import {SessionLockForm} from './LockScreen';
import {useSessionIdleLock} from './useSessionIdleLock';
import en from '../../static/i18n/en.json';

const t=(key:string)=>(en as Record<string,string>)[key] ?? key;
export default {title:'Session/Profile lock',component:SessionLockForm,args:{
    request:{activeId:'locked',picker:false,profiles:[
        {id:'locked',name:'Association',has_pin:true},{id:'free',name:'Open profile',has_pin:false},
    ]},activate:fn(async()=>{}),recover:fn(async()=>{}),t,
}} satisfies Meta<typeof SessionLockForm>;
export const UnlockAndRecover:StoryObj<typeof SessionLockForm> = {
    play:async({canvas,args,userEvent})=>{
        const locked=canvas.getByRole('button',{name:/Association/});
        locked.focus();
        await userEvent.keyboard('{Enter}');
        const entry=canvas.getByPlaceholderText(en.profiles_pin_enter);
        await expect(entry).toHaveFocus();
        await userEvent.type(entry,'1234{Enter}');
        await expect(args.activate).toHaveBeenCalledWith('locked','1234');
        await userEvent.click(canvas.getByRole('button',{name:en.session_forgot_pin}));
        const recovery=canvas.getByPlaceholderText('XXXX-XXXX-XXXX-XXXX');
        await expect(recovery).toHaveFocus();
        await userEvent.type(recovery,'LOCAL-CODE');
        await userEvent.type(canvas.getByPlaceholderText(en.session_new_pin_hint),'6789{Enter}');
        await expect(args.recover).toHaveBeenCalledWith('locked','LOCAL-CODE','6789');
        await userEvent.clear(canvas.getByPlaceholderText(en.session_new_pin_hint));
        await userEvent.click(canvas.getByRole('button',{name:en.session_reset}));
        await expect(args.recover).toHaveBeenLastCalledWith('locked','LOCAL-CODE','');
        await userEvent.click(canvas.getByRole('button',{name:en.btn_back}));
        await expect(entry).toHaveFocus();
        await userEvent.click(canvas.getByRole('button',{name:en.btn_back}));
        await userEvent.click(canvas.getByRole('button',{name:/Open profile/}));
        await expect(args.activate).toHaveBeenCalledWith('free',null);
    },
};
export const IdleListeners:StoryObj<typeof SessionLockForm> = {
    render:function Harness() {
        const [enabled,setEnabled]=useState(false);
        useSessionIdleLock(enabled ? 60000 : 0,idle);
        return <button onClick={()=>setEnabled(!enabled)}>{enabled ? 'Disable' : 'Enable'}</button>;
    },
    play:async({canvas,userEvent})=>{
        const add=spyOn(window,'addEventListener'),remove=spyOn(window,'removeEventListener');
        const start=spyOn(window,'setTimeout'),cancel=spyOn(window,'clearTimeout');
        try {
            await userEvent.click(canvas.getByRole('button',{name:'Enable'}));
            for (const event of ['mousemove','keydown','click','scroll','touchstart']) await expect(add).toHaveBeenCalledWith(event,expect.any(Function),{passive:true});
            const timers=()=>start.mock.calls.filter(call=>call[1]===60000);
            const initial=timers().length;
            window.dispatchEvent(new Event('mousemove'));
            window.dispatchEvent(new Event('keydown'));
            await expect(timers().length).toBe(initial+2);
            const latest=timers().at(-1)?.[0];
            if(typeof latest==='function') latest();
            await expect(idle).toHaveBeenCalled();
            await userEvent.click(canvas.getByRole('button',{name:'Disable'}));
            for(const event of ['mousemove','keydown','click','scroll','touchstart']) await expect(remove).toHaveBeenCalledWith(event,expect.any(Function));
            await expect(cancel).toHaveBeenCalled();
            const before=timers().length;
            window.dispatchEvent(new Event('touchstart'));
            await expect(timers().length).toBe(before);
        } finally {add.mockRestore();remove.mockRestore();start.mockRestore();cancel.mockRestore();}
    },
};
const idle=fn();
