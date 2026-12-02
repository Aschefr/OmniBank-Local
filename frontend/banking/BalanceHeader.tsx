import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';

interface Props {
    accountName: string; diffLabel: string; bankLabel: string; localLabel: string;
    diffFormatted: string; bankBalance: number; localBalance: number;
}

export function BalanceHeader(p: Props) {
    return <>
        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8, flexWrap:'wrap', gap:8}}>
            <span style={{fontWeight:700, fontSize:14, color:'var(--text-main)'}}>💳 {p.accountName}</span>
            <span className="badge" style={{background:'rgba(239,68,68,0.15)', color:'#ef4444', fontWeight:800, fontSize:12, padding:'3px 8px', borderRadius:6}}>⚠️ {p.diffLabel} : {p.diffFormatted}</span>
        </div>
        <div style={{display:'flex', gap:14, fontSize:12, color:'var(--text-muted)', flexWrap:'wrap'}}>
            <span>🏦 {p.bankLabel} : <strong style={{color:'var(--text-main)'}}>{p.bankBalance.toFixed(2)} €</strong></span>
            <span>•</span>
            <span>💻 {p.localLabel} : <strong style={{color:'var(--text-main)'}}>{p.localBalance.toFixed(2)} €</strong></span>
        </div>
    </>;
}

export function mountBalanceHeader(host: HTMLElement, props: Props) {
    flushSync(() => containerRoot(host).render(<BalanceHeader {...props}/>));
}
