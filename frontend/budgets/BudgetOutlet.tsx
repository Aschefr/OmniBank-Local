import {useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {flushSync} from 'react-dom';

// The data controllers publish into the mounted route. React owns the whole subtree and its cleanup.
const outlets=new WeakMap<HTMLElement,(content:ReactNode)=>void>();

export function BudgetOutlet({id,style}:{id:string;style:CSSProperties}) {
    const host=useRef<HTMLDivElement>(null);
    const [content,setContent]=useState<ReactNode>(null);
    useLayoutEffect(()=>{
        const element=host.current!;
        outlets.set(element,setContent);
        return ()=>{outlets.delete(element);};
    },[]);
    return <div ref={host} id={id} style={style}>{content}</div>;
}

export function renderBudgetOutlet(host:HTMLElement,content:ReactNode) {
    const update=outlets.get(host);
    if (update) flushSync(()=>update(content));
}
