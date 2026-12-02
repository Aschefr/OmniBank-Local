import {useImperativeHandle,useRef,useState,type Ref} from 'react';
import {flushSync} from 'react-dom';

export interface SectionDefinition {title:string;isEnabled:boolean;isOrgOnly?:boolean}
export interface SectionActions {
    move(id:string,direction:number):void;
    toggle(id:string):void;
    reorder(ids:string[]):void;
    addBreak():void;
}
interface Props {
    controls:Ref<SectionActions>;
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

function renderSectionBody({id,date,setDate,t}:Pick<Props,'date'|'setDate'|'t'> & {id:string}) {
    const grid = {display:'grid',gap:6,background:'rgba(0,0,0,0.02)',padding:10,borderRadius:8};
    switch (id) {
        case 'header': return <div id="exportLetterhead"/>;
        case 'compte_resultat_ag': return <div style={{fontSize:12,color:'var(--text-muted)'}}>{t('export_sec_compte_resultat_desc')}</div>;
        case 'balances': return <div id="exportBalanceCheckboxes" style={{...grid,gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))'}}/>;
        case 'type_tables': return <><div id="exportYearChoices"/><div id="exportTypeFilters"/></>;
        case 'transactions_list': return <div id="exportColumnChoices" style={{...grid,gap:10,gridTemplateColumns:'repeat(auto-fill, minmax(140px, 1fr))'}}/>;
        case 'quitus_ag': return <div style={{display:'flex',flexDirection:'column',gap:8}}>
            <label style={{fontSize:12,display:'flex',alignItems:'center',gap:8}}>
                <span>{t('export_org_ag_date_label')}</span>
                <input type="date" id="exportAgDate" className="inline-input" defaultValue={date} style={{width:140}} onChange={e => setDate(e.currentTarget.value)}/>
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
        move,toggle,
        reorder:ids => changeOrder([...order.filter(id => !ids.includes(id)),...ids.filter(id => order.includes(id))]),
        addBreak:() => changeOrder([...order,'page_break_'+Date.now()]),
    }));
    return order.map(id => {
        const pageBreak = id.startsWith('page_break_');
        const body = renderSectionBody({id,date:props.date,setDate:props.setDate,t});
        const title = pageBreak ? '✂️ '+t('export_sec_page_break_card') : definitions[id].title;
        return <div key={id} data-section-id={id} draggable className={'export-section-card'+(pageBreak ? ' page-break-card' : '')+(dragging === id ? ' is-dragging' : '')}
            style={{marginBottom:10,border:pageBreak ? '1px dashed var(--accent)' : '1px solid var(--border-color)',borderRadius:8,
                background:pageBreak ? 'rgba(99,102,241,0.04)' : 'var(--bg-surface)',overflow:'hidden',opacity:dragging === id ? 0.4 : undefined}}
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
                {!pageBreak && <input type="checkbox" id={'sec_enable_'+id} aria-label={title} className="sec-enable-cb" defaultChecked={definitions[id].isEnabled}
                    style={{accentColor:'var(--accent)',width:16,height:16}} onChange={event => enable(id,event.currentTarget.checked)}/>}
                <strong style={{fontSize:13,flex:1,userSelect:'none',color:pageBreak ? 'var(--accent)' : undefined,cursor:body ? 'pointer' : undefined}} onClick={body ? () => toggle(id) : undefined}>{title}</strong>
                <div style={{display:'flex',gap:4,alignItems:'center'}}>
                    {[-1,1].map(delta => <button key={delta} type="button" className="btn btn-secondary" style={{fontSize:10,padding:'2px 6px'}}
                        onClick={() => move(id,delta)} title={t(delta < 0 ? 'export_move_up' : 'export_move_down')}>{delta < 0 ? '▲' : '▼'}</button>)}
                    {pageBreak && <button type="button" className="btn btn-secondary" style={{fontSize:11,padding:'2px 8px',marginLeft:4,color:'#ef4444',borderColor:'rgba(239,68,68,0.3)'}}
                        title={t('btn_delete')} onClick={() => changeOrder(order.filter(item => item !== id))}>🗑️</button>}
                    {body && <button type="button" className="btn btn-secondary" aria-label={title} aria-expanded={!folded[id]} style={{fontSize:11,padding:'2px 8px',marginLeft:4}} onClick={() => toggle(id)}>
                        <span id={'sec_chev_'+id}>{folded[id] ? '▶' : '▼'}</span></button>}
                </div>
            </div>
            {body && <div id={'sec_body_'+id} style={{padding:'12px 14px',display:folded[id] ? 'none' : 'block'}}>{body}</div>}
        </div>;
    });
}
