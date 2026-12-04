import {useEffect} from 'react';

export function RestoreNotice() {
    useEffect(() => {
        const key='omnibank_restore_notice';
        let message:string|null;
        try {message=sessionStorage.getItem(key);} catch {return;}
        if (!message) return;
        const timer=window.setTimeout(() => {
            try {sessionStorage.removeItem(key);} catch {return;}
            showToast(message,'success');
        },1200);
        return () => window.clearTimeout(timer);
    },[]);
    return null;
}
