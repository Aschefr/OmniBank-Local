import {IconText} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
import {useSyncExternalStore} from 'react';
import {importDialogState} from './importDialogState';
import {useState} from 'react';
import {flushSync} from 'react-dom';
import {CategoryTrigger} from '../categories/CategoryTrigger';
import {categoryPicker} from '../categories/categoryPicker';
import type {ImportRow} from './wizard';
import {SuggestInput} from '../common/SuggestInput';

interface Props {
    rows:ImportRow[]; ai:boolean; t(key:string):string;
    description(input:HTMLInputElement):void;
    categorize(button:HTMLButtonElement):void|Promise<void>;
    changed():void;
}

export function ImportPreviewRows({rows, ai, t, description, categorize, changed}:Props) {
    const filter=useSyncExternalStore(importDialogState.subscribe,importDialogState.read).filter;
    const [removed,setRemoved] = useState<Set<number>>(() => new Set());
    const [inProgress,setInProgress]=useState<ReadonlySet<number>>(()=>new Set());
    async function classify(index:number,button:HTMLButtonElement) {
        setInProgress(current=>new Set(current).add(index));
        try {await categorize(button);} finally {
            setInProgress(current=>{const next=new Set(current);next.delete(index);return next;});
        }
    }
    const cell = {borderBottom:'1px solid var(--border-color)'};
    return rows.map((tx,i) => {
        if (removed.has(i)) return null;
        const reconciled = !!tx.is_reconciled;
        const already = !!tx.already_reconciled;
        const debit = Number(tx.amount || 0) < 0;
        const status = reconciled ? (already ? 'import_status_reconciled' : 'import_status_to_reconcile') : 'import_status_new';
        const color = reconciled ? (already ? 'var(--text-muted)' : 'var(--color-income)') : 'var(--color-expense)';
        const statusStyle = reconciled && already ? {background:'var(--bg-surface)',color,border:'1px solid var(--border-color)'}
            : {background:color,color:'white'};
        const hidden = [
            ['raw-desc',tx.raw_description || tx.description || ''], ['reconciled',String(reconciled)],
            ['already-rec',String(already)], ['matched-id',tx.matched_db_id || ''],
            ['attachments',tx.attachments || ''], ['check',tx.check_slip_number || ''],
        ];
        return <tr key={i} style={{display:(filter==='add' && reconciled) || (filter==='reconcile' && (!reconciled || already)) ? 'none' : undefined}}>
            <td style={cell}><input type="date" className="import-date inline-input" defaultValue={tx.date_operation || tx.date}
                style={{width:130,border:'1px solid var(--border-color)',padding:5}}/></td>
            <td style={cell}>
                {tx.db_description && <div style={{fontSize:10,color:'var(--text-muted)',marginBottom:4,whiteSpace:'pre-wrap',lineHeight:1.2}}>{tx.db_description}</div>}
                <SuggestInput type="text" className="import-desc inline-input" defaultValue={tx.description || tx.db_description || ''}
                    readOnly={reconciled} title={reconciled ? 'Existant en DB' : undefined} list={reconciled ? undefined : 'importDescList'}
                    onInput={event => { if (!reconciled) description(event.currentTarget); }}
                    style={{width:'100%',padding:5,border:reconciled ? '1px solid transparent' : '1px solid var(--border-color)',
                        background:reconciled ? 'transparent' : undefined,color:reconciled ? 'var(--text-muted)' : undefined}}/>
            </td>
            <td style={cell}>{reconciled ? <>
                <span style={{color:'var(--text-muted)',fontSize:12,fontStyle:'italic'}}>{t('import_already_in_db')}</span>
                <input type="hidden" className="import-cat" id={'import_cat_'+i} value=""/>
            </> : <div style={{display:'flex',alignItems:'center',gap:5}}>
                <div style={{flex:1}}><CategoryTrigger picker={categoryPicker} options={{
                    id:'import_cat_'+i,value:tx.category || '',allowedTypes:debit ? ['expense_var','expense_fixed'] : ['income'],
                    direction:debit ? 'debit' : 'credit',inputClass:'import-cat inline-input',placeholder:'-- Catégorie --',
                    onChange:value => { tx.category = value; },
                }}/></div>
                {ai && <button className="btn btn-secondary" style={{padding:'4px 6px',border:'none',background:'transparent',cursor:'pointer',fontSize:13}}
                    title={t('tooltip_categorize_ai')} disabled={inProgress.has(i)} onClick={event => void classify(i,event.currentTarget)}>{inProgress.has(i) ? <LineIcon name="hourglass"/> : <LineIcon name="brain"/>}</button>}
            </div>}</td>
            <td style={{...cell,textAlign:'right'}}><div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:3}}>
                <input type="number" step="0.01" className="import-amt inline-input" defaultValue={tx.amount || 0}
                    style={{width:80,textAlign:'right',padding:5,border:'1px solid var(--border-color)'}}/>
                <span className={'direction-pill direction-'+(debit ? 'debit' : 'credit')} style={{fontSize:9.5,padding:'1px 6px'}}>
                    <IconText text={debit ? '🔴 Sortie' : '🟢 Entrée'}/>
                </span>
            </div></td>
            <td style={{...cell,textAlign:'center'}}><span className="badge" style={statusStyle}>{t(status)}</span>
                {hidden.map(([key,value]) => <input key={key} type="hidden" className={'import-'+key} value={value}/>)}
            </td>
            <td style={cell}><div style={{display:'flex',alignItems:'center',justifyContent:'flex-end',gap:12}}>
                <div style={{fontSize:11,textAlign:'right',lineHeight:1.2,color}}>
                    {reconciled ? (already ? <>Ignorée<br/>(déjà traitée)</> : <>Sera rapprochée<br/>(pas de doublon)</>) : 'Sera ajoutée'}
                </div>
                <button className="btn btn-danger" style={{padding:'6px 10px',fontSize:14,fontWeight:'bold',color:'white'}} title="Ignorer cette ligne"
                    onClick={() => { flushSync(() => setRemoved(previous => new Set(previous).add(i))); changed(); }}>✕</button>
            </div></td>
        </tr>;
    });
}
