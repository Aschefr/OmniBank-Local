import {CommittedInput} from '../CommittedInput';
import {renderContainer} from '../containerRoot';

export interface Fact {id:number;session_id:number|null;fact_key:string;fact_value:string}
interface Props {facts:Fact[];t(key:string):string;save(fact:Fact,value:string):void;remove(id:number):void}

export function MemoryFacts({facts,t,save,remove}:Props) {
    if (!facts.length) return <tr><td colSpan={4} style={{textAlign:'center',color:'var(--text-muted)',padding:15}} data-i18n="config_ai_memory_no_facts">{t('config_ai_memory_no_facts')}</td></tr>;
    return facts.map(fact=>{
        const session=fact.session_id!==null;
        return <tr key={fact.id} id={'fact-row-'+fact.id} className="ai-memory-row">
            <td className="ai-memory-cell-key" data-label={t('config_ai_memory_col_key')}>{fact.fact_key}</td>
            <td className="ai-memory-cell-val" data-label={t('config_ai_memory_col_value')}>
                <CommittedInput type="text" id={'fact-input-'+fact.id} className="inline-input ai-memory-input" value={fact.fact_value}
                    aria-label={fact.fact_key} onCommit={value=>{save(fact,value);}}/></td>
            <td className="ai-memory-cell-scope" data-label={t('config_ai_memory_col_scope')}>
                <span className="badge" style={{background:session ? 'rgba(51, 102, 255, 0.1)' : 'rgba(0, 200, 83, 0.1)',
                    color:session ? 'var(--accent)' : 'var(--color-income)',fontSize:10,padding:'2px 6px',borderRadius:4}}>
                    {t(session ? 'config_ai_memory_scope_session' : 'config_ai_memory_scope_global')}{session && ' (ID: '+fact.session_id+')'}</span></td>
            <td className="ai-memory-cell-action"><button type="button" className="btn btn-secondary ai-memory-del-btn" onClick={()=>remove(fact.id)}>🗑️ {t('config_ai_memory_btn_delete')}</button></td>
        </tr>;
    });
}

export function renderMemoryFacts(container:HTMLElement,props:Props) {
    renderContainer(container,<MemoryFacts {...props}/>);
}
