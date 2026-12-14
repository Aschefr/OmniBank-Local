import {useLayoutEffect,useRef,useState} from 'react';

/** Récurrences (lignes) et échéances (dates dépliées) à montrer ensemble, la première ligne au centre */
type Destination={templates:number[]; occurrences:number[]};
let navigate:((destination:Destination)=>void)|undefined;

export function highlightTemplate(template:number) {
    if (template) navigate?.({templates:[template],occurrences:[]});
}
export function highlightOccurrences(occurrences:number[]) {
    if (occurrences.length) navigate?.({templates:[],occurrences});
}
export function highlightFocus(templates:number[], occurrences:number[]) {
    if (templates.length || occurrences.length) navigate?.({templates,occurrences});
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
        function reveal() {
            const templates=target.templates.map(id=>container.querySelector<HTMLElement>('#rec-row-'+CSS.escape(String(id))));
            const occurrences=target.occurrences.map(id=>container.querySelector('#rec_date_'+CSS.escape(String(id)))?.closest<HTMLElement>('.rec-instance-row'));
            // La plus haute à l'écran (l'ordre reçu n'est pas celui de la liste triée)
            const [first]=[...templates,...occurrences].filter((row):row is HTMLElement=>!!row)
                .sort((a,b)=>a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
            if (!first) return false;
            const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
            first.scrollIntoView({behavior:reduced?'instant':'smooth',block:'center'});
            if (reduced) return true;
            const fill={backgroundColor:'rgba(var(--accent-rgb), .25)'};
            for (const [row,isTemplate] of [...templates.map(row=>[row,true] as const),...occurrences.map(row=>[row,false] as const)]) {
                if (!row) continue;
                // Téléphone : la ligne devient une carte dont le fond est figé en !important, qu'une animation ne
                // peut pas remplacer (seuls les textes s'allumaient). Une classe allume alors la carte entière.
                if (isTemplate && row.matches('.rec-table tr.rec-row') && getComputedStyle(row).display==='flex') {
                    row.classList.add('rec-row-flash');
                    lit.push(row);
                    continue;
                }
                const markers=[row,...row.querySelectorAll('td,.gantt-desc')];
                for (const marker of markers) {
                    const decoration=isTemplate && marker===row ? {...fill,boxShadow:'0 0 0 2px var(--accent), 0 0 20px rgba(var(--accent-rgb), .45)'} : fill;
                    animated.push(marker.animate([{}, {...decoration,offset:.08},{...decoration,offset:.75},{}],5000));
                }
            }
            if (lit.length) unlight=window.setTimeout(()=>{for (const row of lit) row.classList.remove('rec-row-flash');},4000);
            return true;
        }
        // Les échéances n'existent qu'une fois leur récurrence dépliée : un temps de rendu avant de les chercher
        const timer=target.occurrences.length
            ? window.setTimeout(reveal,900)
            : (reveal()?undefined:window.setTimeout(reveal,250));
        return ()=>{clearTimeout(timer);clearTimeout(unlight);for(const animation of animated) animation.cancel();for(const row of lit) row.classList.remove('rec-row-flash');};
    },[destination]);
    return {host,stickyOffset};
}
