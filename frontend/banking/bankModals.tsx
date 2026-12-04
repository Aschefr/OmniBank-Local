import {createPortal} from 'react-dom';
import {useEffect,useSyncExternalStore} from 'react';
import type {BankActions} from './BankDialogFrame';
import {ConnectionDialogs} from './ConnectionDialogs';
import {BankProgressDialogs} from './BankProgressDialogs';
import {StatementReviewDialog} from './StatementReviewDialog';
import {BankSecurityDialogs} from './BankSecurityDialogs';
import {AdjustmentDialogs} from './AdjustmentDialogs';
import {BankDeleteDialog} from './BankDeleteDialog';

let aiEnabled=false;
const listeners=new Set<()=>void>();
function subscribe(listener:()=>void) {
    listeners.add(listener);
    return ()=>{listeners.delete(listener);};
}
export function setBankDialogsAiEnabled(enabled:boolean) {
    if (aiEnabled===enabled) return;
    aiEnabled=enabled;
    listeners.forEach(listener=>listener());
}

export function BankDialogWorkspace({bank}:{bank:BankActions}) {
    const props={bank,aiEnabled:useSyncExternalStore(subscribe,()=>aiEnabled)};
    useEffect(()=>()=>{
        bank._cancelMasterPw();
        bank._cancelConfirm();
    },[bank]);
    return createPortal(<div id="bankSyncGlobalModalsContainer">
        <ConnectionDialogs {...props}/>
        <BankProgressDialogs {...props}/>
        <StatementReviewDialog {...props}/>
        <BankSecurityDialogs {...props}/>
        <AdjustmentDialogs {...props}/>
        <BankDeleteDialog cancel={() => bank._cancelConfirm()} confirm={() => bank._submitConfirm()} t={key => window.i18n.t(key)}/>
    </div>,document.body);
}
