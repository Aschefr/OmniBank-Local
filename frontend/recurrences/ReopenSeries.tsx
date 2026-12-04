import {useEffect, useRef, useState} from 'react';
import {InlineDialog} from '../common/InlineDialog';
import {mountDialog} from '../mountDialog';

interface Props {
    t(key:string):string;
    save():Promise<boolean>;
    close():void;
}

export function ReopenSeries({t, save, close}:Props) {
    const [busy,setBusy]=useState(false);
    const pending=useRef(false);
    useEffect(()=>{
        const escape=(event:KeyboardEvent)=>{
            if(event.key==='Escape' && !pending.current) close();
        };
        document.addEventListener('keydown',escape);
        return ()=>document.removeEventListener('keydown',escape);
    },[close]);

    return <InlineDialog open dialog={{
        kind:'confirm', busy,
        title:t('rec_reopen_confirm_title'), message:t('rec_reopen_confirm_msg'),
        okLabel:t('btn_confirm'), cancelLabel:t('btn_cancel'),
        async finish(confirmed) {
            if(pending.current) return;
            if(!confirmed) {
                close();
                return;
            }
            pending.current=true;
            setBusy(true);
            try {
                if(await save()) close();
            } finally {
                pending.current=false;
                setBusy(false);
            }
        },
    }}/>;
}

export function showReopenSeries(props:Omit<Props,'close'>) {
    return new Promise<void>(resolve=>{
        const unmount=mountDialog(()=><ReopenSeries {...props} close={()=>{
            unmount();
            resolve();
        }}/>);
    });
}
