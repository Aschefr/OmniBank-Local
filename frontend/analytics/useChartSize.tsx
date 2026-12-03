import {useLayoutEffect,useState,type RefObject} from 'react';

export function useChartSize(wrap:RefObject<HTMLDivElement|null>,minHeight:number) {
    const [size,setSize]=useState({width:280,height:minHeight});
    useLayoutEffect(()=>{
        const host=wrap.current!;
        const measure=()=>{
            const width=Math.max(280,host.clientWidth),height=Math.max(minHeight,host.clientHeight);
            setSize(previous=>previous.width===width && previous.height===height ? previous : {width,height});
        };
        measure();
        if(typeof ResizeObserver==='undefined') return;
        const observer=new ResizeObserver(measure);
        observer.observe(host);
        return ()=>observer.disconnect();
    },[wrap,minHeight]);
    return size;
}
