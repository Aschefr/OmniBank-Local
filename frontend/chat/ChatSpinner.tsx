import type {CSSProperties} from 'react';

export function ChatSpinner({size = 12, duration = 0.75, style}: {size?:number; duration?:number; style?:CSSProperties}) {
    return <span className="spinner-border-sm" aria-hidden="true" style={{
        width:size, height:size, border:'2px solid', borderRightColor:'transparent', borderRadius:'50%',
        animation:'spin ' + duration + 's linear infinite', display:'inline-block', ...style,
    }}/>;
}
