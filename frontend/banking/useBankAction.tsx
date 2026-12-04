import {useSyncExternalStore} from 'react';

const running=new Set<string>();
const listeners=new Set<()=>void>();
const subscribe=(listener:()=>void)=>{
    listeners.add(listener);
    return ()=>{listeners.delete(listener);};
};
const notify=()=>listeners.forEach(listener=>listener());

export function useBankAction(key:string) {
    const pending=useSyncExternalStore(subscribe,()=>running.has(key));
    async function run(action:()=>unknown) {
        if (running.has(key)) return;
        running.add(key);
        notify();
        try {await action();}
        finally {running.delete(key);notify();}
    }
    return {pending,run};
}

export function BankLoading({label}:{label:string}) {
    return <><span className="btn-spinner" style={{display:'inline-block',width:13,height:13,border:'2px solid currentColor',borderTopColor:'transparent',borderRadius:'50%',animation:'spin 0.8s linear infinite',verticalAlign:'middle'}}/><span>{label}</span></>;
}
