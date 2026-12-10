import {useLayoutEffect,useRef,useState} from 'react';

type Destination={template:number} | {occurrences:number[]};
let navigate:((destination:Destination)=>void)|undefined;

export function highlightTemplate(template:number) {
    if (template) navigate?.({template});
}
export function highlightOccurrences(occurrences:number[]) {
    if (occurrences.length) navigate?.({occurrences});
}

export function useRecurrenceHighlight() {
    const host=useRef<HTMLDivElement>(null);
    const [destination,setDestination]=useState<Destination|null>(null);
    const [stickyOffset,setStickyOffset]=useState(-32);
    useLayoutEffect(()=>{
        const layout=host.current?.closest('.app-main');
        if (!layout) return;
        const measure=()=>setStickyOffset(-(parseInt(getComputedStyle(layout).paddingTop,10)||0));
        measure();
        const observer=new ResizeObserver(measure);
        observer.observe(layout);
        return ()=>observer.disconnect();
    },[]);
    useLayoutEffect(()=>{
        navigate=setDestination;
        return ()=>{if(navigate===setDestination) navigate=undefined;};
    },[]);
    useLayoutEffect(()=>{
        if (!destination || !host.current) return;
        const container=host.current;
        const target=destination;
        const animated:Animation[]=[];
        const isTemplate='template' in target;
        function reveal() {
            const rows='template' in target
                ? [container.querySelector<HTMLElement>('#rec-row-'+CSS.escape(String(target.template)))]
                : target.occurrences.map(id=>container.querySelector('#rec_date_'+CSS.escape(String(id)))?.closest<HTMLElement>('.rec-instance-row'));
            const [first]=rows.filter(Boolean);
            if (!first) return false;
            const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
            first.scrollIntoView({behavior:reduced?'instant':'smooth',block:'center'});
            if (reduced) return true;
            for (const row of rows) {
                if (!row) continue;
                const fill={backgroundColor:'rgba(var(--accent-rgb), .25)'};
                const markers=[row,...row.querySelectorAll('td,.gantt-desc')];
                for (const marker of markers) {
                    const decoration=isTemplate && marker===row ? {...fill,boxShadow:'0 0 0 2px var(--accent), 0 0 20px rgba(var(--accent-rgb), .45)'} : fill;
                    const activeEnd=isTemplate ? .75 : .5;
                    animated.push(marker.animate([{}, {...decoration,offset:.08},{...decoration,offset:activeEnd},{}],isTemplate?4000:2000));
                }
            }
            return true;
        }
        const timer=isTemplate
            ? (reveal()?undefined:window.setTimeout(reveal,250))
            : window.setTimeout(reveal,900);
        return ()=>{clearTimeout(timer);for(const animation of animated) animation.cancel();};
    },[destination]);
    return {host,stickyOffset};
}
