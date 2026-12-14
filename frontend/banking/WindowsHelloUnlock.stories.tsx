import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {bankVaultPrompt,BankSecurityDialogs} from './BankSecurityDialogs';
import type {BankActions} from './BankDialogFrame';

// L'appli Windows est simulée : window.__TAURI_INTERNALS__ répond aux commandes Windows Hello.
type Calls = {command:string;args:Record<string,unknown>}[];
const t=(key:string)=>(fr as Record<string,string>)[key] ?? key;
let calls:Calls=[];
let helloState={supported:true,enabled:true};
let unlockAnswer:()=>Promise<unknown>=async ()=>'mot-de-passe-invente';

function fakeTauri() {
    return {invoke:async (command:string,args:Record<string,unknown>={})=>{
        calls.push({command,args});
        if (command==='hello_status') return {...helloState};
        if (command==='hello_unlock') return unlockAnswer();
        if (command==='hello_disable') {helloState={...helloState,enabled:false}; return null;}
        throw 'failed';
    }};
}

const meta={
    title:'Bank Sync/Windows Hello unlock',
    beforeEach:()=>{
        const previous={i18n:window.i18n,tauri:window.__TAURI_INTERNALS__};
        window.i18n=Object.assign(Object.create(previous.i18n ?? null),{t}) as typeof window.i18n;
        window.__TAURI_INTERNALS__=fakeTauri() as typeof window.__TAURI_INTERNALS__;
        calls=[];
        return ()=>{window.i18n=previous.i18n; window.__TAURI_INTERNALS__=previous.tauri;};
    }
} satisfies Meta;
export default meta;

function dialog(submit:(password:string,remember:boolean,days:number,enableHello?:boolean)=>Promise<void>) {
    const bank={
        _submitMasterPw:submit,
        _cancelMasterPw:()=>bankVaultPrompt.current?.(null),
        resetVault:fn(),
    } as unknown as BankActions;
    return <><button onClick={()=>bankVaultPrompt.current?.({title:'Coffre',message:'Déverrouiller',serverUnlocked:false})}>Open</button><BankSecurityDialogs bank={bank} aiEnabled={false}/></>;
}

const submitted=fn(async ()=>{bankVaultPrompt.current?.(null);});

export const UnlockWithHello:StoryObj={
    beforeEach:()=>{helloState={supported:true,enabled:true}; unlockAnswer=async ()=>'mot-de-passe-invente'; submitted.mockClear();},
    render:()=>dialog(submitted),
    play:async({canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:'Open'}));
        const hello=await canvas.findByRole('button',{name:fr.bank_vault_hello_unlock_btn});
        await expect(canvas.queryByText(fr.bank_vault_hello_enable_label)).toBeNull();
        await userEvent.click(hello);
        await waitFor(()=>expect(submitted).toHaveBeenCalledWith('mot-de-passe-invente',true,7));
        await waitFor(()=>expect(canvas.queryByRole('dialog')).toBeNull());
        await expect(calls.find(call=>call.command==='hello_unlock')?.args).toEqual({profileId:'default'});
    }
};

export const CancelledKeepsHello:StoryObj={
    beforeEach:()=>{helloState={supported:true,enabled:true}; unlockAnswer=async ()=>{throw 'cancelled';};},
    render:()=>dialog(fn(async ()=>{})),
    play:async({canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:'Open'}));
        await userEvent.click(await canvas.findByRole('button',{name:fr.bank_vault_hello_unlock_btn}));
        await waitFor(()=>expect(canvas.getByRole('alert')).toHaveTextContent(fr.bank_vault_hello_cancelled));
        await expect(canvas.getByRole('button',{name:fr.bank_vault_hello_unlock_btn})).toBeEnabled();
        await expect(calls.some(call=>call.command==='hello_disable')).toBe(false);
    }
};

export const RefusedPasswordForgetsHello:StoryObj={
    beforeEach:()=>{helloState={supported:true,enabled:true}; unlockAnswer=async ()=>'ancien-mot-de-passe';},
    render:()=>dialog(fn(async ()=>{throw Object.assign(new Error('Mot de passe maître incorrect'),{status:401});})),
    play:async({canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:'Open'}));
        await userEvent.click(await canvas.findByRole('button',{name:fr.bank_vault_hello_unlock_btn}));
        await waitFor(()=>expect(canvas.getByRole('alert')).toHaveTextContent(fr.bank_vault_hello_outdated));
        await expect(calls.some(call=>call.command==='hello_disable')).toBe(true);
        await expect(canvas.queryByRole('button',{name:fr.bank_vault_hello_unlock_btn})).toBeNull();
        await expect(canvas.getByRole('checkbox',{name:new RegExp(fr.bank_vault_hello_enable_label)})).not.toBeChecked();
    }
};

const enabling=fn(async ()=>{bankVaultPrompt.current?.(null);});

export const OfferHelloAfterPassword:StoryObj={
    beforeEach:()=>{helloState={supported:true,enabled:false}; enabling.mockClear();},
    render:()=>dialog(enabling),
    play:async({canvas,canvasElement,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:'Open'}));
        const option=await canvas.findByRole('checkbox',{name:new RegExp(fr.bank_vault_hello_enable_label)});
        await expect(option).not.toBeChecked();
        await expect(canvas.queryByRole('button',{name:fr.bank_vault_hello_unlock_btn})).toBeNull();
        await userEvent.click(option);
        await userEvent.type(canvasElement.querySelector<HTMLInputElement>('#masterPwModalInput')!,'mot-de-passe-invente{Enter}');
        await waitFor(()=>expect(enabling).toHaveBeenCalledWith('mot-de-passe-invente',true,7,true));
    }
};

export const HiddenOutsideWindowsApp:StoryObj={
    beforeEach:()=>{window.__TAURI_INTERNALS__=undefined;},
    render:()=>dialog(fn(async ()=>{})),
    play:async({canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:'Open'}));
        await canvas.findByRole('dialog');
        await expect(canvas.queryByText(fr.bank_vault_hello_enable_label)).toBeNull();
        await expect(canvas.queryByRole('button',{name:fr.bank_vault_hello_unlock_btn})).toBeNull();
    }
};
