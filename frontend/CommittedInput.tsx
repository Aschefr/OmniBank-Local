import {useLayoutEffect,useRef,type ComponentProps} from 'react';

type Props=Omit<ComponentProps<'input'>,'value'|'onChange'|'defaultValue'|'ref'> & {
    value:string; onCommit(value:string):string|void;
};

/** Keep partial edits local until the browser commits the field (blur, Enter or a step). */
export function CommittedInput({value,onCommit,...props}:Props) {
    const ref=useRef<HTMLInputElement>(null);
    useLayoutEffect(()=>{
        const input=ref.current!;
        const change=()=>{
            const normalized=onCommit(input.value);
            if (typeof normalized==='string') input.value=normalized;
        };
        input.addEventListener('change',change);
        return ()=>input.removeEventListener('change',change);
    },[onCommit]);
    useLayoutEffect(()=>{ref.current!.value=value;},[value]);
    return <input {...props} ref={ref} defaultValue={value}/>;
}
