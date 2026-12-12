import {Fragment} from 'react';
import {LineIcon} from '../layout/LineIcon';
import {CommittedInput} from '../CommittedInput';

export interface Fact {id:number;session_id:number|null;fact_key:string;fact_value:string;noted_on?:string|null;valid_until?:string|null;expired?:boolean}
interface Props {facts:Fact[];t(key:string):string;save(fact:Fact,value:string):void;remove(id:number):void;date?(value:string):string}

export function MemoryFacts({facts,t,save,remove,date=value=>value}:Props) {
    if (!facts.length) return <tr><td colSpan={4} style={{textAlign:'center',color:'var(--text-muted)',padding:15}} data-i18n="config_ai_memory_no_facts">{t('config_ai_memory_no_facts')}</td></tr>;
    return facts.map(fact=>{
        const session=fact.session_id!==null;
        const when=[fact.noted_on && t('config_ai_memory_noted_on').replace('{date}',date(fact.noted_on)),
            fact.valid_until && t('config_ai_memory_valid_until').replace('{date}',date(fact.valid_until))].filter(Boolean);
        return <tr key={fact.id} id={'fact-row-'+fact.id} className="ai-memory-row" style={fact.expired ? {opacity:.65} : undefined}>
            <td className="ai-memory-cell-key" data-label={t('config_ai_memory_col_key')}><div className="ai-memory-key">{fact.fact_key}
                {when.length>0 && <div className="ai-memory-dates">{when.map((part,i)=><Fragment key={i}>{i>0 && ' · '}<span>{part}</span></Fragment>)}</div>}
                {fact.expired && <span className="ai-memory-expired">{t('config_ai_memory_expired')}</span>}</div></td>
            <td className="ai-memory-cell-val" data-label={t('config_ai_memory_col_value')}>
                <CommittedInput type="text" id={'fact-input-'+fact.id} className="inline-input ai-memory-input" value={fact.fact_value}
                    aria-label={fact.fact_key} onCommit={value=>{save(fact,value);}}/></td>
            <td className="ai-memory-cell-scope" data-label={t('config_ai_memory_col_scope')}>
                <span className="badge" style={{background:session ? 'rgba(51, 102, 255, 0.1)' : 'rgba(0, 200, 83, 0.1)',
                    color:session ? 'var(--accent)' : 'var(--color-income)',fontSize:10,padding:'2px 6px',borderRadius:4}}>
                    {t(session ? 'config_ai_memory_scope_session' : 'config_ai_memory_scope_global')}{session && ' (ID: '+fact.session_id+')'}</span></td>
            <td className="ai-memory-cell-action"><button type="button" className="btn btn-secondary ai-memory-del-btn" onClick={()=>remove(fact.id)}><LineIcon name="trash"/> {t('config_ai_memory_btn_delete')}</button></td>
        </tr>;
    });
}
