import {createRef,useEffect,useImperativeHandle,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {SegmentMenu,type SegmentProps} from './SegmentMenu';

export const segmentPopover=createRef<{open(anchor:HTMLElement,menu:SegmentProps):void;close():void}>();
interface Selection {anchor:HTMLElement;menu:SegmentProps}

export function SegmentPopover() {
    const [selection,setSelection]=useState<Selection|null>(null);
    const [position,setPosition]=useState({left:0,top:0});
    const panel=useRef<HTMLDivElement>(null);
    useImperativeHandle(segmentPopover,()=>({
        open:(anchor,menu)=>setSelection({anchor,menu}),
        close:()=>setSelection(null),
    }),[]);
    useLayoutEffect(()=>{
        if(!selection || !panel.current) return;
        const {anchor}=selection;
        const rect=anchor.getBoundingClientRect();
        const width=260,height=panel.current.offsetHeight || 180;
        const left=Math.min(window.innerWidth-width-10,Math.max(10,rect.left+rect.width/2-width/2));
        const top=rect.bottom+8+height>window.innerHeight ? rect.top-height-8 : rect.bottom+8;
        setPosition({left,top});
        if(anchor.matches(':focus-visible')) panel.current.querySelector('button')?.focus({preventScroll:true});
    },[selection]);
    useEffect(()=>{
        if(!selection) return;
        const {anchor}=selection;
        const outside=(event:MouseEvent)=>{
            if(event.target instanceof Node && !panel.current?.contains(event.target) && !anchor.contains(event.target)) setSelection(null);
        };
        const escape=(event:KeyboardEvent)=>{
            if(event.key!=='Escape') return;
            event.preventDefault();
            setSelection(null);
            if(anchor.isConnected) anchor.focus({preventScroll:true});
        };
        const observer=new MutationObserver(()=>{if(!anchor.isConnected) setSelection(null);});
        observer.observe(document.body,{subtree:true,childList:true});
        document.addEventListener('click',outside);
        document.addEventListener('keydown',escape);
        return ()=>{
            observer.disconnect();
            document.removeEventListener('click',outside);
            document.removeEventListener('keydown',escape);
        };
    },[selection]);
    if(!selection) return null;
    const {menu}=selection;
    const choose=(action:()=>void)=>()=>{setSelection(null);action();};
    return createPortal(<div ref={panel} id="ganttPopoverActive" className="gantt-popover" role="dialog"
        aria-label={selection.menu.t('rec_popover_title')} style={{padding:8,width:260,...position}}>
        <SegmentMenu {...menu} confirm={choose(menu.confirm)} skip={choose(menu.skip)} reconcile={choose(menu.reconcile)}
            restore={choose(menu.restore)} edit={choose(menu.edit)} toggleClosed={choose(menu.toggleClosed)}/>
    </div>,document.body);
}
