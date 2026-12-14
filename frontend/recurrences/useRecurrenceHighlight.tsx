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
        const lit:HTMLElement[]=[];
        let unlight:number|undefined;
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
                // Téléphone : la ligne devient une carte dont le fond est figé en !important, qu'une animation ne
                // peut pas remplacer (seuls les textes s'allumaient). Une classe allume alors la carte entière.
                if (isTemplate && row.matches('.rec-table tr.rec-row') && getComputedStyle(row).display==='flex') {
                    row.classList.add('rec-row-flash');
                    lit.push(row);
                    unlight=window.setTimeout(()=>row.classList.remove('rec-row-flash'),3000);
                    continue;
                }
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
        return ()=>{clearTimeout(timer);clearTimeout(unlight);for(const animation of animated) animation.cancel();for(const row of lit) row.classList.remove('rec-row-flash');};
    },[destination]);
    return {host,stickyOffset};
}
