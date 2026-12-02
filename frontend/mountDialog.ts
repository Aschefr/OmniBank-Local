import type {ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';

export function mountDialog(content:(close:()=>void)=>ReactNode) {
    const host=document.createElement('div');
    document.body.appendChild(host);
    const root=createRoot(host);
    const close=()=>{
        if (!host.isConnected) return;
        root.unmount();
        host.remove();
    };
    flushSync(()=>root.render(content(close)));
    return close;
}
