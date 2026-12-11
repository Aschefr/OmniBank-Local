import {IconText} from '../layout/IconText';
import {Fragment, useCallback, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref} from 'react';

interface ScrollTarget {
    scrollToIndex?: number;
    anchors?: Record<number, string>;
}
type HighlightStyle = 'timeline' | 'highlight-flash' | 'overdraft-flash';
export interface VirtualTable<T> {
    setData(rows:T[], target?:ScrollTarget):void;
    setError(message:string):void;
    refresh():void;
    reveal(id:number|string, style:HighlightStyle):boolean;
}
interface VirtualRowsProps<T> {
    control:Ref<VirtualTable<T>>;
    id:string;
    selector?:string;
    rowHeight?:number;
    buffer?:number;
    columns?:number;
    empty:string;
    render(row:T, anchor?:string, highlight?:string):ReactNode;
}

export function VirtualRows<T extends {id:number}>({control,id,selector='.app-main',rowHeight=38,buffer=20,columns=15,empty,render}:VirtualRowsProps<T>) {
    const body = useRef<HTMLTableSectionElement>(null);
    const [data, setData] = useState<{rows:T[]; target:ScrollTarget; error?:string}>({rows:[],target:{}});
    const latest = useRef(data);
    const [height, setHeight] = useState(rowHeight);
    const [range, setRange] = useState({start:0,end:buffer*2});
    const [highlight,setHighlight] = useState<{id:string; style:HighlightStyle}>();
    const [mobile,setMobile] = useState(() => matchMedia('(max-width: 1024px)').matches);
    const scrollOrigin = () => body.current?.closest<HTMLElement>(selector);
    const measure = useCallback(() => {
        const section = body.current;
        const container = section?.closest<HTMLElement>(selector);
        if (!section || !container) return;
        const measured = section.querySelector<HTMLTableRowElement>('tr[data-id]')?.offsetHeight;
        const size = measured && Math.abs(measured-height)>2 ? measured : height;
        if (size !== height) setHeight(size);
        const offset = container.getBoundingClientRect().top-section.getBoundingClientRect().top;
        const count = latest.current.rows.length;
        const start = Math.min(count, Math.max(0, Math.floor(offset/size)-buffer));
        const end = Math.min(count, Math.max(start, Math.ceil((offset+container.clientHeight)/size)+buffer+1));
        setRange(prev => prev.start===start && prev.end===end ? prev : {start,end});
    }, [selector,height,buffer]);
    useLayoutEffect(() => {
        const scroller = scrollOrigin();
        const media = matchMedia('(max-width: 1024px)');
        let frame = 0;
        const scroll = () => {
            if (!media.matches && !frame) frame=requestAnimationFrame(() => {frame=0; measure();});
        };
        const resize = () => {setMobile(media.matches);measure();};
        scroller?.addEventListener('scroll',scroll,{passive:true});
        window.addEventListener('resize',resize);
        media.addEventListener('change',resize);
        return () => {
            scroller?.removeEventListener('scroll',scroll);
            window.removeEventListener('resize',resize);
            media.removeEventListener('change',resize);
            cancelAnimationFrame(frame);
        };
    }, [measure,selector]);
    useLayoutEffect(() => { if (!mobile && data.rows.length) measure(); }, [range,data,mobile,measure]);
    function center(index:number) {
        const section=body.current;
        const scroller=scrollOrigin();
        if (!scroller || !section) return;
        const top=section.getBoundingClientRect().top-scroller.getBoundingClientRect().top+scroller.scrollTop;
        scroller.scrollTop=Math.max(0,top+(index+.5)*height-scroller.clientHeight/2);
        measure();
    }
    useLayoutEffect(() => {
        const index=data.target.scrollToIndex;
        if (index!=null && data.rows[index]) {
            if (mobile) body.current?.querySelector('tr[data-id="'+data.rows[index].id+'"]')?.scrollIntoView({block:'center'});
            else center(index);
        }
        measure();
    }, [data,mobile,measure]);
    useLayoutEffect(() => {
        if (!highlight) return;
        const row=body.current?.querySelector('tr[data-id="'+CSS.escape(highlight.id)+'"]');
        row?.scrollIntoView({block:'center',behavior:mobile ? 'auto' : 'smooth'});
        const timer=window.setTimeout(()=>setHighlight(undefined),highlight.style==='timeline'?3100:4300);
        return ()=>clearTimeout(timer);
    },[highlight,mobile]);
    useImperativeHandle(control, () => ({
        setData(rows,target={}) {
            const next={rows,target};
            latest.current=next;
            setData(next);
        },
        setError(error) {
            const next={rows:[],target:{},error};
            latest.current=next;
            setData(next);
        },
        refresh:measure,
        reveal(id,style) {
            const index=latest.current.rows.findIndex(row=>String(row.id)===String(id));
            if (index<0) return false;
            if (!mobile) center(index);
            setHighlight({id:String(id),style});
            return true;
        },
    }));
    const {rows,error,target}=data;
    const start=mobile?0:Math.min(rows.length,range.start);
    const end=mobile?rows.length:range.end;
    const spacer=(size:number)=>size>0 && <tr className="vt-spacer" aria-hidden="true"><td colSpan={columns} style={{height:size,padding:0,border:'none'}}/></tr>;
    return <tbody id={id} ref={body} style={{overflowAnchor:'none'}}>{rows.length ? <>
        {spacer(start*height)}
        {rows.slice(start,end).map(row=><Fragment key={row.id}>{render(row,target.anchors?.[row.id],highlight?.id===String(row.id)?'vt-highlight '+highlight.style:undefined)}</Fragment>)}
        {spacer((rows.length-end)*height)}
    </> : <tr className="table-empty-row"><td className={error?'row-marker':undefined}/><td colSpan={error?15:13} style={{textAlign:'center',padding:error?25:20,color:'var(--text-muted)',fontStyle:error?'italic':undefined}}><IconText text={error?'⚠️ '+error:empty}/></td></tr>}</tbody>;
}
