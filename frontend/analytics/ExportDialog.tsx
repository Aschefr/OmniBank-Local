import {ReportPaper,type ReportPaperHandle} from './ReportPaper';
import {useReportChoices,type ReportPreferences,type ReportChoiceHandle} from './ReportChoices';
import {createPortal,flushSync} from 'react-dom';
import {createRef,useImperativeHandle,useEffect,useRef,useState,type ComponentProps,type RefObject,type CSSProperties} from 'react';

import {ExportSections,type SectionActions} from './ExportSections';

export type ExportPeriod = {mode:'year' | 'custom'; year:string; start:string; end:string};
type Period = ExportPeriod['mode'];

interface DialogProps {
    choices?:ReportPreferences;
    choiceHandle?:RefObject<ReportChoiceHandle|null>;
    sections:ComponentProps<typeof ExportSections>;
    org:boolean;
    years:string[];
    year:string;
    start:string;
    end:string;
    t(key:string):string;
    refreshPreview():void;
    initialPeriod:Period;
    changePeriod(period:Period):void;
    changeYear(year:string):void;
    changeDates(start:string,end:string):void;
    addBreak():void;
    print():void | Promise<void>;
    paperHandle?:RefObject<ReportPaperHandle|null>;
    close():void;
}

const heading:CSSProperties = {marginBottom:8,color:'var(--text-muted)',fontSize:11,textTransform:'uppercase'};
const periodButton:CSSProperties = {padding:'6px 14px',border:'none',background:'none',cursor:'pointer',fontSize:13,outline:'none',transition:'all 0.2s'};
const row:CSSProperties = {display:'flex',alignItems:'center',gap:10};

export function ExportDialog({choices,choiceHandle,sections,org,years,year,start,end,t,refreshPreview,initialPeriod,changePeriod,changeYear,changeDates,addBreak,print,paperHandle,close}:DialogProps) {
    const fields = useReportChoices(choices,choiceHandle);
    const [pane,setPane] = useState<'config' | 'preview'>('config');
    const [period,setPeriod] = useState(initialPeriod);
    const [selectedYear,setSelectedYear] = useState(years.includes(year) ? year : years[0] ?? '');
    const [dates,setDates] = useState({start,end});
    const [printing,setPrinting] = useState(false);
    async function requestPrint() {
        setPrinting(true);
        try { await print(); } finally { setPrinting(false); }
    }
    return <div id="exportPdfModal" className="modal-overlay" role="dialog" aria-modal="true" aria-label={t('export_modal_title')} style={{display:'flex',zIndex:10000}}
        onClick={event => {if (event.target === event.currentTarget) close();}}>
        <div className="modal export-modal-split" style={{display:'flex',flexDirection:'column'}}>
            <div style={{...row,justifyContent:'space-between',marginBottom:12,paddingBottom:10,borderBottom:'1px solid var(--border-color)',flexWrap:'wrap'}}>
                <div style={row}><h3 style={{margin:0}}>{t('export_modal_title')}</h3>
                    {org && <span className="badge" style={{background:'rgba(var(--accent-rgb), 0.12)',color:'var(--accent)',fontSize:11,fontWeight:700,padding:'2px 8px',borderRadius:8,border:'1px solid rgba(var(--accent-rgb), 0.3)'}}>🏛️ {t('export_badge_org_mode')}</span>}
                </div>
                <div style={{...row,gap:8,flexWrap:'wrap'}}>
                    <span style={{fontSize:11,color:'var(--text-muted)',fontWeight:600}}>{t('export_models_caption')}</span>
                    {(org ? ['ag','ledger'] : ['personal','detailed']).map(name => {
                        const key = 'export_preset_btn_'+(name === 'detailed' ? 'detailed_personal' : name);
                        return <button key={name} type="button" className="btn btn-secondary" style={{fontSize:11,padding:'4px 10px'}}
                            data-export-preset={name} onClick={() => sections.controls.current?.applyPreset(name)} title={t(key+'_tooltip')}>{t(key)}</button>;
                    })}
                </div>
                <div className="export-preview-screen-toggle">
                    {(['config','preview'] as const).map(name => <button key={name} type="button"
                        id={name === 'config' ? 'togglePaneConfig' : 'togglePanePreview'} aria-pressed={pane === name}
                        className={'btn btn-secondary btn-sm'+(pane === name ? ' active' : '')} style={{fontSize:11,padding:'3px 8px'}}
                        onClick={() => { setPane(name); if (name === 'preview') refreshPreview(); }}>{t('export_preview_tab_'+name)}</button>)}
                </div>
                <button className="btn btn-secondary" style={{padding:'4px 8px',border:'none',fontSize:16,marginLeft:'auto'}} onClick={close} aria-label={t('export_modal_cancel')}>✕</button>
            </div>
            <div className="export-modal-body-split">
                <div id="exportConfigPane" className={'export-config-pane ' + (pane === 'config' ? 'active-pane' : 'hidden-pane')}
                    onInput={refreshPreview} onChange={event => { if (event.nativeEvent.type === 'change') refreshPreview(); }}>
                    <div style={{padding:12,background:'rgba(0,0,0,0.02)',borderRadius:8,border:'1px solid var(--border-color)'}}>
                        <h4 style={heading}>{t('export_detailed_period')}</h4>
                        <div style={{display:'flex',borderBottom:'1px solid var(--border-color)',marginBottom:10,gap:8}}>
                            {(['year','custom'] as const).map(value => {
                                const selected = period === value;
                                return <button key={value} type="button" className="tab-btn" id={value === 'year' ? 'tabYear' : 'tabCustom'}
                                    aria-pressed={selected} style={{...periodButton,borderBottom:selected ? '2px solid var(--accent)' : 'none',
                                        color:selected ? 'var(--accent)' : 'var(--text-muted)',fontWeight:selected ? 600 : 'normal'}}
                                    onClick={() => {setPeriod(value); changePeriod(value);}}>
                                    {t(value === 'year' ? 'export_full_year' : 'export_custom_range')}
                                </button>;
                            })}
                        </div>
                        <div id="exportTabContentYear" style={{...row,display:period === 'year' ? 'block' : 'none',gap:12}}>
                            <label htmlFor="exportSelectYear" style={{fontSize:13}}>{t('export_select_year')}</label>
                            <select id="exportSelectYear" className="inline-input" style={{width:120}} value={selectedYear} onChange={({currentTarget:{value}}) => {setSelectedYear(value);changeYear(value);}}>
                                {years.map(value => <option key={value} value={value}>{value}</option>)}
                            </select>
                        </div>
                        <div id="exportTabContentCustom" style={{...row,display:period === 'custom' ? 'flex' : 'none',gap:12,flexWrap:'wrap'}}>
                            {(['start','end'] as const).map(field => <label key={field} style={{...row,gap:6,fontSize:13}}>
                                <span>{t('export_date_'+field)}</span>
                                <input type="date" id={field === 'start' ? 'exportDateStart' : 'exportDateEnd'} className="inline-input"
                                    value={dates[field]} style={{width:140}} onChange={({currentTarget:{value}}) => {
                                        const next = {...dates,[field]:value};
                                        setDates(next);
                                        changeDates(next.start,next.end);
                                    }}/>
                            </label>)}
                        </div>
                    </div>
                    <div><h4 style={heading}>{t('export_modal_accounts')}</h4><div id="exportAccountBadges" style={{display:'flex',gap:6,flexWrap:'wrap'}}>{fields.accounts}</div></div>
                    <div>
                        <div style={{...row,gap:0,justifyContent:'space-between',marginBottom:10}}>
                            <h4 style={{...heading,margin:0}}>{t('export_sections_order_title')}</h4>
                            <button type="button" className="btn btn-secondary" style={{fontSize:11,padding:'4px 10px',display:'inline-flex',alignItems:'center',gap:6,background:'rgba(var(--accent-rgb), 0.08)',color:'var(--accent)',border:'1px dashed var(--accent)',cursor:'pointer'}} onClick={addBreak}>➕ ✂️ {t('export_add_page_break')}</button>
                        </div>
                        <div id="exportSectionsList"><ExportSections {...sections} choices={fields}/></div>
                    </div>
                    <div style={{paddingTop:10,borderTop:'1px solid var(--border-color)'}}>
                        <h4 style={heading}>{t('export_font_sizes_section')}</h4>
                        <div id="exportFontSizes" style={{display:'flex',gap:20,flexWrap:'wrap'}}>{fields.fonts}</div>
                    </div>
                </div>
                <ReportPaper handle={paperHandle} visible={pane === 'preview'} t={t}/>
            </div>
            <div className="modal-actions" style={{marginTop:12,paddingTop:10,borderTop:'1px solid var(--border-color)',display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:10}}>
                <div style={{fontSize:11,color:'var(--text-muted)'}}>{t('export_modal_hint')}</div>
                <div style={{display:'flex',gap:10}}>
                    <button className="btn btn-secondary" onClick={close}>{t('export_modal_cancel')}</button>
                    <button className="btn btn-primary" disabled={printing} onClick={requestPrint}>{printing ? '⏳...' : '🖨️ '+t('export_modal_print')}</button>
                </div>
            </div>
        </div>
    </div>;
}

type OpenDialog = Omit<DialogProps,'close' | 'sections'> & {sections:Omit<DialogProps['sections'],'controls'>;onClose():void};
const activeHost = createRef<{open(props:OpenDialog):ReturnType<typeof openReport>}>();

function openReport(props:OpenDialog,present:(dialog:DialogProps|null)=>void) {
    const controls = createRef<SectionActions>();
    const choices = createRef<ReportChoiceHandle>();
    const paper = createRef<ReportPaperHandle>();
    const close = () => {props.onClose();present(null);};
    flushSync(() => present({...props,sections:{...props.sections,controls},choiceHandle:choices,paperHandle:paper,close}));
    return {sections:controls,choices,paper,close};
}

export function ReportDialogHost() {
    const [dialog,setDialog] = useState<DialogProps|null>(null);
    const onUnmount = useRef<(()=>void) | null>(null);
    useImperativeHandle(activeHost,() => ({
        open(props) {
            onUnmount.current = props.onClose;
            return openReport({...props,onClose:() => {onUnmount.current=null;props.onClose();}},setDialog);
        },
    }),[]);
    useEffect(() => () => onUnmount.current?.(),[]);
    return dialog && createPortal(<ExportDialog {...dialog}/>,document.body);
}

export function renderExportDialog(props:OpenDialog) {
    if (!activeHost.current) throw new Error('La vue de synthèse est fermée.');
    return activeHost.current.open(props);
}
