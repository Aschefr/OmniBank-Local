import {renderContainer} from '../containerRoot';
import type {ExchangeRate} from './exchangeRates';

interface RateProps {rows:ExchangeRate[]; empty:string; remove(id:number):void; failed?:boolean}
export function RateRows({rows, empty, remove, failed}:RateProps) {
    const unit = {fontWeight:400,color:'var(--text-muted)'};
    if (!rows.length) return <tr><td colSpan={3} style={{textAlign:'center',color:failed ? 'var(--danger)' : 'var(--text-muted)',padding:failed ? 10:14}}>{empty}</td></tr>;
    return rows.map(r => <tr key={r.id} style={{borderBottom:'1px solid var(--border-color)'}}>
        <td style={{padding:'7px 10px',whiteSpace:'nowrap'}}>
            <span style={{fontWeight:700,color:'var(--accent)',fontSize:12}}>{r.from_currency}</span>{' '}
            <span style={{color:'var(--text-muted)',fontSize:12,margin:'0 3px'}}>➔</span>{' '}
            <span style={{fontWeight:700,color:'var(--text-main)',fontSize:12}}>{r.to_currency}</span>
        </td>
        <td style={{padding:'7px 10px',fontWeight:600,color:'var(--text-main)',fontFamily:'monospace',fontSize:12}}>
            1 <span style={unit}>{r.from_currency}</span> = <strong style={{color:'var(--accent)'}}>{r.rate}</strong> <span style={unit}>{r.to_currency}</span>
        </td>
        <td style={{textAlign:'center',padding:'4px 6px'}}><button className="btn-delete-rate" onClick={() => remove(r.id)} title="Supprimer" aria-label="Supprimer">✕</button></td>
    </tr>);
}
export function renderRates(host:HTMLElement, props:RateProps) { renderContainer(host,<RateRows {...props}/>); }
