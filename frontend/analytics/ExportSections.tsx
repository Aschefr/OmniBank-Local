import {IconText} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
import {useImperativeHandle,useRef,useState,type RefObject,type ComponentProps,type ReactNode} from 'react';
import {ReportLetterhead} from './ReportLetterhead';
import {flushSync} from 'react-dom';

export interface SectionDefinition {title:string;isEnabled:boolean;isOrgOnly?:boolean}
export interface SectionActions {
    move(id:string,direction:number):void;
    toggle(id:string):void;
    applyPreset(name:string):void;
    addBreak():void;
    snapshot():{enabled:Record<string,boolean>;order:string[];columns:string[];title:string;date:string};
}
interface Props {
    choices?:{annual?:ReactNode;types?:ReactNode;balances?:ReactNode};
    controls:RefObject<SectionActions|null>;
    columns:{id:string;label:string}[];
    savedCols:string[];
    letterhead:Omit<ComponentProps<typeof ReportLetterhead>,'changeTitle'>;
    saveColumns(ids:string[]):void;
    applied(name:string):void;
    initialOrder:string[];
    definitions:Record<string,SectionDefinition>;
    collapsed(id:string):boolean;
    saveCollapsed(id:string,value:boolean):void;
    saveOrder(ids:string[]):void;
    enable(id:string,value:boolean):void;
    date:string;
    setDate(value:string):void;
    t(key:string):string;
}

const presetOrder:Record<string,string[]> = {
    ag:['header','compte_resultat_ag','kpi','balances','pie_chart','bar_chart','type_tables','quitus_ag'],
    ledger:['header','compte_resultat_ag','kpi','balances','type_tables','transactions_list','signature'],
    personal:['kpi','balances','pie_chart','bar_chart','balance_chart','rhythm','type_tables'],
    detailed:['kpi','balances','type_tables','transactions_list'],
};

function renderSectionBody({id,date,setDate,t,letterhead,columns,choices}:Pick<Props,'date'|'setDate'|'t'|'choices'> & {id:string;letterhead:ReactNode;columns:ReactNode}) {
    const grid = {display:'grid',gap:6,background:'rgba(0,0,0,0.02)',padding:10,borderRadius:8};
    switch (id) {
        case 'header': return <div id="exportLetterhead">{letterhead}</div>;
        case 'compte_resultat_ag': return <div style={{fontSize:12,color:'var(--text-muted)'}}>{t('export_sec_compte_resultat_desc')}</div>;
        case 'balances': return <div id="exportBalanceCheckboxes" style={{...grid,gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))'}}>{choices?.balances}</div>;
        case 'type_tables': return <><div id="exportYearChoices">{choices?.annual}</div><div id="exportTypeFilters">{choices?.types}</div></>;
        case 'transactions_list': return <div id="exportColumnChoices" style={{...grid,gap:10,gridTemplateColumns:'repeat(auto-fill, minmax(140px, 1fr))'}}>{columns}</div>;
        case 'quitus_ag': return <div style={{display:'flex',flexDirection:'column',gap:8}}>
            <label style={{fontSize:12,display:'flex',alignItems:'center',gap:8}}>
                <span>{t('export_org_ag_date_label')}</span>
                <input type="date" id="exportAgDate" className="inline-input" value={date} style={{width:140}} onChange={e => setDate(e.currentTarget.value)}/>
            </label>
            <div style={{fontSize:11,color:'var(--text-muted)'}}>{t('export_org_quitus_text')}</div>
        </div>;
        default: return null;
    }
}

export function ExportSections(props:Props) {
    const {definitions,initialOrder,saveOrder,enable,t} = props;
    const [order,setOrder] = useState(initialOrder);
    const [folded,setFolded] = useState(() => Object.fromEntries(initialOrder.map(id => [id,props.collapsed(id)])));
    const [dragging,setDragging] = useState<string | null>(null);
    const [enabled,setEnabled] = useState(() => Object.fromEntries(Object.entries(definitions).map(([id,section]) => [id,section.isEnabled])));
    const [title,setTitle] = useState(props.letterhead.title);
    const [columns,setColumns] = useState(props.savedCols);
    const [date,setDate] = useState(props.date);
    function changeTitle(value:string) {
        setTitle(value);
        props.letterhead.save('print_header_title',value);
    }
    function applyPreset(name:string) {
        if (!Object.hasOwn(presetOrder,name)) return;
        const ids = presetOrder[name];
        const organization = name === 'ag' || name === 'ledger';
        const next = {...enabled};
        const affected = order.filter(id => definitions[id] && (organization || !definitions[id].isOrgOnly || id === 'signature'));
        for (const id of affected) next[id] = ids.includes(id);
        const nextOrder = [...order.filter(id => !ids.includes(id)),...ids.filter(id => order.includes(id))];
        flushSync(() => {
            setEnabled(next);
            setOrder(nextOrder);
            if (organization && order.includes('header')) changeTitle(t('export_preset_'+name+'_title'));
            if (name === 'ledger') {
                const all = props.columns.map(column => column.id);
                setColumns(all);
                props.saveColumns(all);
            }
        });
        for (const id of affected) enable(id,next[id]);
        saveOrder(nextOrder);
        props.applied(name);
    }
    const letterhead = <ReportLetterhead {...props.letterhead} title={title} changeTitle={changeTitle}/>;
    const columnChoices = props.columns.map(({id,label}) => <label key={id} style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',fontSize:12}}>
        <input type="checkbox" className="export-col-cb" value={id} checked={columns.includes(id)} onChange={event => {
            const selected = event.currentTarget.checked ? [...columns,id] : columns.filter(column => column !== id);
            setColumns(selected);
            props.saveColumns(selected);
        }}/> {label}
    </label>);
    const dragged = useRef<string | null>(null);
    function changeOrder(next:string[],persist=true) {
        flushSync(() => setOrder(next));
        if (persist) saveOrder(next);
    }
    function move(id:string,delta:number) {
        const from = order.indexOf(id), to = from + delta;
        if (from < 0 || to < 0 || to >= order.length) return;
        const next = order.filter(item => item !== id);
        next.splice(to,0,id);
        changeOrder(next);
    }
    function toggle(id:string) {
        const value = !folded[id];
        flushSync(() => setFolded({...folded,[id]:value}));
        props.saveCollapsed(id,value);
    }
    useImperativeHandle(props.controls,() => ({
        move,toggle,applyPreset,
        snapshot:() => ({enabled,order,columns,title,date}),
        addBreak:() => changeOrder([...order,'page_break_'+Date.now()]),
    }));
    return order.map(id => {
        const pageBreak = id.startsWith('page_break_');
        const body = renderSectionBody({id,date,setDate:value => {setDate(value);props.setDate(value);},t,letterhead,columns:columnChoices,choices:props.choices});
        const title = pageBreak ? t('export_sec_page_break_card') : definitions[id].title;
        return <div key={id} data-section-id={id} draggable className={'export-section-card'+(pageBreak ? ' page-break-card' : '')+(dragging === id ? ' is-dragging' : '')}
            style={{marginBottom:10,border:pageBreak ? '1px dashed var(--accent)' : '1px solid var(--border-color)',borderRadius:8,
                background:pageBreak ? 'rgba(var(--accent-rgb), 0.04)' : 'var(--bg-surface)',overflow:'hidden',opacity:dragging === id ? 0.4 : undefined}}
            onDragStart={event => {
                if (event.target instanceof Element && event.target.closest('input,button,select,textarea,label')) {event.preventDefault(); return;}
                dragged.current = id;
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain',id);
                setDragging(id);
            }} onDragEnd={() => {dragged.current = null; setDragging(null); saveOrder(order);}}
            onDragOver={event => {
                event.preventDefault();
                const source = dragged.current;
                if (!source || id === source) return;
                event.dataTransfer.dropEffect = 'move';
                const rect = event.currentTarget.getBoundingClientRect();
                const next = order.filter(item => item !== source);
                next.splice(next.indexOf(id)+(event.clientY >= rect.top+rect.height/2 ? 1 : 0),0,source);
                if (next.indexOf(source) !== order.indexOf(source)) changeOrder(next,false);
            }}>
            <div style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',cursor:'grab',background:pageBreak ? undefined : 'rgba(0,0,0,0.02)',
                borderBottom:!pageBreak && body && !folded[id] ? '1px solid var(--border-color)' : undefined}}>
                <span className="drag-handle" style={{cursor:'grab',fontSize:16,color:pageBreak ? 'var(--accent)' : 'var(--text-muted)',padding:'0 4px'}} title={t('export_drag_handle')}>☰</span>
                {!pageBreak && <input type="checkbox" id={'sec_enable_'+id} aria-label={title} className="sec-enable-cb" checked={enabled[id]}
                    style={{accentColor:'var(--accent)',width:16,height:16}} onChange={event => {const value = event.currentTarget.checked; setEnabled({...enabled,[id]:value}); enable(id,value);}}/>}
                <strong style={{fontSize:13,flex:1,userSelect:'none',color:pageBreak ? 'var(--accent)' : undefined,cursor:body ? 'pointer' : undefined}} onClick={body ? () => toggle(id) : undefined}>{title}</strong>
                <div style={{display:'flex',gap:4,alignItems:'center'}}>
                    {[-1,1].map(delta => <button key={delta} type="button" className="btn btn-secondary" style={{fontSize:10,padding:'2px 6px'}}
                        onClick={() => move(id,delta)} title={t(delta < 0 ? 'export_move_up' : 'export_move_down')}>{delta < 0 ? '▲' : '▼'}</button>)}
                    {pageBreak && <button type="button" className="btn btn-secondary" style={{fontSize:11,padding:'2px 8px',marginLeft:4,color:'var(--danger)',borderColor:'color-mix(in srgb, var(--danger) 30%, transparent)'}}
                        title={t('btn_delete')} onClick={() => changeOrder(order.filter(item => item !== id))}><LineIcon name="trash"/></button>}
                    {body && <button type="button" className="btn btn-secondary" aria-label={title} aria-expanded={!folded[id]} style={{fontSize:11,padding:'2px 8px',marginLeft:4}} onClick={() => toggle(id)}>
                        <span id={'sec_chev_'+id}><IconText text={folded[id] ? '▶' : '▼'}/></span></button>}
                </div>
            </div>
            {body && <div id={'sec_body_'+id} style={{padding:'12px 14px',display:folded[id] ? 'none' : 'block'}}>{body}</div>}
        </div>;
    });
}
