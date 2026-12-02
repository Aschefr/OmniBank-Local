import {useState, type ReactNode} from 'react';
import {renderContainer} from '../containerRoot';

export function renderEmptyCleanup(host:HTMLElement, title:string, description:string) {
    renderContainer(host,<div style={{textAlign:'center',padding:'36px 20px'}}>
        <div style={{fontSize:36,marginBottom:10}}>✨</div>
        <h4 style={{margin:'0 0 6px',fontSize:16,fontWeight:700,color:'var(--text-main)'}}>{title}</h4>
        <p style={{fontSize:13,color:'var(--text-muted)',maxWidth:480,margin:'0 auto',lineHeight:1.5}}>{description}</p>
    </div>);
}
interface ActionProps {id:string; icon:string; label:string; busy:string; apply():Promise<boolean>}
function CleanupAction({id,icon,label,busy,apply}:ActionProps) {
    const [status,setStatus] = useState<'idle'|'busy'|'retry'>('idle');
    async function submit() {
        setStatus('busy');
        setStatus(await apply() ? 'idle' : 'retry');
    }
    return <div style={{borderTop:'1px solid var(--border-color)',paddingTop:12,display:'flex',justifyContent:'flex-end'}}>
        <button type="button" id={id} className="btn btn-primary" disabled={status === 'busy'} onClick={submit}
            style={{display:'flex',alignItems:'center',gap:8,padding:'8px 18px',fontWeight:700}}>
            <span>{status === 'busy' ? '⏳' : icon}</span>{' '}<span>{status === 'busy' ? busy : status === 'retry' ? 'Réessayer' : label}</span>
        </button></div>;
}
function Detail({title,description,children,...action}:ActionProps & {title:string;description:string;children:ReactNode}) {
    return <div style={{display:'flex',flexDirection:'column',gap:14,flexShrink:0}}>
        <div style={{borderBottom:'1px solid var(--border-color)',paddingBottom:12}}>
            <h4 style={{margin:'0 0 4px',fontSize:15,fontWeight:700,color:'var(--text-main)',display:'flex',alignItems:'center',gap:8}}>
                <span>{action.icon}</span>{' '}<span>{title}</span></h4>
            <p style={{margin:0,fontSize:12.5,color:'var(--text-muted)',lineHeight:1.4}}>{description}</p>
        </div>{children}<CleanupAction {...action}/></div>;
}
interface MismatchProps {count:number; categories:{name:string;shared:boolean}[];apply():Promise<boolean>}
export function TypeMismatchDetail({count,categories,apply}:MismatchProps) {
    return <Detail title="Requalification des Dépenses Récurrentes en Charges Fixes"
        description={count + " opération(s) possèdent le type « dépense variable » alors qu'elles sont rattachées à un modèle récurrent."}
        icon="🔧" id="btnApplyTypeMismatch" label={'Corriger les ' + count + ' opérations'} busy="Correction en cours..." apply={apply}>
        <div style={{background:'var(--bg-body)',border:'1px solid var(--border-color)',borderRadius:10,padding:14}}>
            <strong style={{fontSize:13,color:'var(--text-main)'}}>Catégories impactées :</strong>
            <ul style={{margin:'8px 0 0 18px',fontSize:12.5,color:'var(--text-muted)',lineHeight:1.5}}>
                {categories.map(c=><li key={c.name}><strong>{c.name}</strong> ({c.shared?'partagée':'exclusive'})</li>)}
            </ul></div></Detail>;
}
export function renderMismatchDetail(host:HTMLElement, props:MismatchProps) {
    renderContainer(host,<TypeMismatchDetail {...props}/>);
}
interface ZeroedGroup {template_description:string; fallback_amount:number|null; transactions:{id:number;date_operation:string;description:string}[]}
interface ZeroedProps {count:number; groups:ZeroedGroup[];currency(amount:number):string;apply(ids:number[]):Promise<boolean>}
export function ZeroedDetail({count,groups,currency,apply}:ZeroedProps) {
    const ids = groups.flatMap(g=>g.transactions.map(tx=>tx.id));
    const [unchecked,setUnchecked] = useState<number[]>([]);
    return <Detail title="Conversion des Échéances à 0 € en Échéances « Ignorées »"
        description="Permet aux abonnements temporairement suspendus (ex. pause de 2 mois) de reprendre leur génération automatique avec leur montant réel."
        icon="🔄" id="btnApplyZeroed" label={'Convertir en échéances ignorées (' + count + ')'} busy="Conversion en cours..."
        apply={()=>apply(ids.filter(id=>!unchecked.includes(id)))}>
        <div style={{display:'flex',flexDirection:'column',gap:10,maxHeight:340,overflowY:'auto',paddingRight:4}}>
            {groups.map(g=><div key={g.transactions[0]?.id ?? g.template_description} style={{background:'var(--bg-body)',border:'1px solid var(--border-color)',borderRadius:10,overflow:'hidden'}}>
                <div style={{padding:'10px 14px',background:'var(--bg-surface)',borderBottom:'1px solid var(--border-color)',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
                    <strong style={{fontSize:13,color:'var(--text-main)'}}>🔄 {g.template_description}</strong>
                    <span style={{fontSize:12,color:'#10b981',fontWeight:700}}>{g.fallback_amount != null && '→ Reprise à ' + currency(g.fallback_amount)}</span></div>
                <div>{g.transactions.map(tx=><label key={tx.id} style={{display:'flex',alignItems:'center',gap:10,padding:'6px 12px',fontSize:12,cursor:'pointer'}}>
                    <input type="checkbox" className="cleanup-zeroed-cb" value={tx.id} checked={!unchecked.includes(tx.id)} style={{accentColor:'var(--accent)'}}
                        onChange={e=>setUnchecked(e.target.checked ? unchecked.filter(id=>id!==tx.id) : [...unchecked,tx.id])}/>
                    <span style={{color:'var(--text-muted)'}}>{tx.date_operation}</span>
                    <span style={{fontWeight:600,flex:1}}>{tx.description}</span><span style={{fontWeight:700}}>0,00 €</span>
                </label>)}</div></div>)}</div></Detail>;
}
export function renderZeroedDetail(host:HTMLElement, props:ZeroedProps) {
    renderContainer(host,<ZeroedDetail {...props}/>);
}
