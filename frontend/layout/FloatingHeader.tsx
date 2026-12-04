import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';

interface Placement {top:number;left:number;width:number;fullWidth:number;scroll:number;columns:number[]}

export function useFloatingHeader<T extends HTMLElement>() {
    const box=useRef<HTMLDivElement>(null);
    const header=useRef<T>(null);
    const [position,setPosition]=useState<Placement|null>(null);
    useLayoutEffect(()=>{
        const viewport=box.current;
        const original=header.current;
        const page=viewport?.closest('.app-main');
        if (!viewport || !original || !page) return;
        let frame=0;
        function measure() {
            const scroller=page!;
            const container=viewport!;
            const anchor=original!;
            const toolbar=scroller.querySelector('.view-header-bar');
            let top=scroller.getBoundingClientRect().top;
            if (toolbar && getComputedStyle(toolbar).position==='sticky') top=Math.max(top,toolbar.getBoundingClientRect().bottom);
            const bounds=container.getBoundingClientRect();
            const head=anchor.getBoundingClientRect();
            if (!head.height || bounds.bottom-head.height<=top || head.top>=top) {
                setPosition(null);
                return;
            }
            const width=Math.max(anchor.offsetWidth,anchor.closest('table')?.offsetWidth ?? 0);
            const columns=Array.from(anchor.querySelectorAll('th'),cell=>cell.getBoundingClientRect().width);
            setPosition({top,left:bounds.left,width:bounds.width,fullWidth:width,scroll:container.scrollLeft,columns});
        }
        function schedule() {
            if (!frame) frame=requestAnimationFrame(()=>{frame=0;measure();});
        }
        const observer=new ResizeObserver(schedule);
        observer.observe(viewport);
        observer.observe(original);
        observer.observe(page);
        viewport.addEventListener('scroll',schedule,{passive:true});
        page.addEventListener('scroll',schedule,{passive:true});
        window.addEventListener('scroll',schedule,{passive:true});
        window.addEventListener('resize',schedule);
        schedule();
        return ()=>{
            cancelAnimationFrame(frame);
            observer.disconnect();
            viewport.removeEventListener('scroll',schedule);
            page.removeEventListener('scroll',schedule);
            window.removeEventListener('scroll',schedule);
            window.removeEventListener('resize',schedule);
        };
    },[]);
    return {box,header,position};
}

export function FloatingHeader({position,children,className}:{position:Placement|null;children:ReactNode;className?:string}) {
    const copy=useRef<HTMLDivElement>(null);
    useLayoutEffect(()=>{if(copy.current && position) copy.current.scrollLeft=position.scroll;},[position]);
    if (!position) return null;
    return <div ref={copy} className={'floating-head'+(className ? ' '+className : '')} aria-hidden="true" style={{
        position:'fixed',top:position.top,left:position.left,width:position.width,overflow:'hidden',zIndex:40,
        pointerEvents:'none',boxShadow:'0 4px 10px rgba(0,0,0,0.25)',background:'var(--bg-surface)'
    }}><div style={{width:position.fullWidth}}>{children}</div></div>;
}
