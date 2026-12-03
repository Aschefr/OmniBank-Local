import {useEffect,useEffectEvent,type RefObject} from 'react';

export function useOutsideChartPointer(root:RefObject<HTMLElement|null>,active:boolean,clear:()=>void) {
    const onOutside=useEffectEvent(clear);
    useEffect(()=>{
        if(!active) return;
        const dismiss=(event:PointerEvent)=>{
            if(event.target instanceof Node && !root.current?.contains(event.target)) onOutside();
        };
        document.addEventListener('pointerdown',dismiss,true);
        return ()=>document.removeEventListener('pointerdown',dismiss,true);
    },[active,root]);
}
