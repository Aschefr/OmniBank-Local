import type {ReactNode} from 'react';
import {mountDialog} from '../mountDialog';

const dialogs=new Set<()=>void>();

export function mountBudgetDialog(content:(close:()=>void)=>ReactNode) {
    const close=()=>{
        dialogs.delete(close);
        unmount();
    };
    const unmount=mountDialog(()=>content(close));
    dialogs.add(close);
    return close;
}

export function leaveBudgetDialogs() {
    // The detached dialog roots must unmount after the route's own React commit.
    const leaving=[...dialogs];
    queueMicrotask(()=>leaving.forEach(close=>close()));
}
