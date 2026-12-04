import type {ReactNode} from 'react';
export type BankActions = typeof import('../main').bankActions;
export interface BankDialogProps {bank: BankActions; aiEnabled: boolean}

export function BankDialogFrame({id, level, opacity, blur = 4, className = '', open = false, labelledBy, children}: {
    id:string; level:number; opacity:number; blur?:number; className?:string; children?:ReactNode; open?:boolean; labelledBy?:string;
}) {
    return <div id={id} role={labelledBy ? "dialog" : undefined} aria-modal={labelledBy ? true : undefined} aria-labelledby={labelledBy} className={('modal-overlay ' + className).trim()} style={{
        display:open ? 'flex' : 'none', position:'fixed', inset:0, background:'rgba(0,0,0,' + opacity + ')', zIndex:level,
        alignItems:'center', justifyContent:'center', backdropFilter:'blur(' + blur + 'px)',
    }}>{children}</div>;
}
