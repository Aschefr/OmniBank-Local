import type {ReactNode} from 'react';
export type BankActions = typeof import('../main').bankActions;
export interface BankDialogProps {bank: BankActions; aiEnabled: boolean}

export function BankDialogFrame({id, level, opacity, blur = 4, className = '', children}: {
    id:string; level:number; opacity:number; blur?:number; className?:string; children?:ReactNode;
}) {
    return <div id={id} className={('modal-overlay ' + className).trim()} style={{
        display:'none', position:'fixed', inset:0, background:'rgba(0,0,0,' + opacity + ')', zIndex:level,
        alignItems:'center', justifyContent:'center', backdropFilter:'blur(' + blur + 'px)',
    }}>{children}</div>;
}
