import {useEffect,useRef} from 'react';

export function useBankDialogFocus(close:()=>void, active=true) {
    const closeButton=useRef<HTMLButtonElement>(null);
    const finish=useRef(close);
    finish.current=close;
    useEffect(() => {
        if (!active) return;
        const previous=document.activeElement;
        closeButton.current?.focus();
        const handle=(event:KeyboardEvent) => {if(event.key==='Escape' && !event.defaultPrevented && closeButton.current?.closest('[role="dialog"]')?.contains(document.activeElement)){event.preventDefault();finish.current();}};
        document.addEventListener('keydown',handle);
        return () => {document.removeEventListener('keydown',handle);if(previous instanceof HTMLElement && previous.isConnected) previous.focus();};
    },[active]);
    return closeButton;
}
