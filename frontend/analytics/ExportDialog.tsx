import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {createRef,useEffect,useRef,useState,type ComponentProps,type CSSProperties} from 'react';

import {ExportSections,type SectionActions} from './ExportSections';

type Period = 'year' | 'custom';

interface DialogProps {
    sections:ComponentProps<typeof ExportSections>;
    org:boolean;
    years:string[];
    year:string;
    start:string;
    end:string;
    t(key:string):string;
    preset(name:string):void;
    refreshPreview():void;
    initialPeriod:Period;
    changePeriod(period:Period):void;
    changeYear(year:string):void;
    changeDates():void;
    addBreak():void;
    print():void;
    fitPreview():void;
    close():void;
}

const heading:CSSProperties = {marginBottom:8,color:'var(--text-muted)',fontSize:11,textTransform:'uppercase'};
const periodButton:CSSProperties = {padding:'6px 14px',border:'none',background:'none',cursor:'pointer',fontSize:13,outline:'none',transition:'all 0.2s'};
const row:CSSProperties = {display:'flex',alignItems:'center',gap:10};

export function ExportDialog({sections,org,years,year,start,end,t,preset,refreshPreview,initialPeriod,changePeriod,changeYear,changeDates,addBreak,print,fitPreview,close}:DialogProps) {
    const [pane,setPane] = useState<'config' | 'preview'>('config');
    const [period,setPeriod] = useState(initialPeriod);
    const preview = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!preview.current) return;
        const observer = new ResizeObserver(fitPreview);
        observer.observe(preview.current);
        return () => observer.disconnect();
    },[fitPreview]);
    return <div id="exportPdfModal" className="modal-overlay" style={{display:'flex',zIndex:10000}}
        onClick={event => {if (event.target === event.currentTarget) close();}}>
        <div className="modal export-modal-split" style={{display:'flex',flexDirection:'column'}}>
            <div style={{...row,justifyContent:'space-between',marginBottom:12,paddingBottom:10,borderBottom:'1px solid var(--border-color)',flexWrap:'wrap'}}>
                <div style={row}><h3 style={{margin:0}}>{t('export_modal_title')}</h3>
                    {org && <span className="badge" style={{background:'rgba(99,102,241,0.12)',color:'var(--accent)',fontSize:11,fontWeight:700,padding:'2px 8px',borderRadius:12,border:'1px solid rgba(99,102,241,0.3)'}}>🏛️ {t('export_badge_org_mode')}</span>}
                </div>
                <div style={{...row,gap:8,flexWrap:'wrap'}}>
                    <span style={{fontSize:11,color:'var(--text-muted)',fontWeight:600}}>{t('export_models_caption')}</span>
                    {(org ? ['ag','ledger'] : ['personal','detailed']).map(name => {
                        const key = 'export_preset_btn_'+(name === 'detailed' ? 'detailed_personal' : name);
                        return <button key={name} type="button" className="btn btn-secondary" style={{fontSize:11,padding:'4px 10px'}}
                            data-export-preset={name} onClick={() => preset(name)} title={t(key+'_tooltip')}>{t(key)}</button>;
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
                            <select id="exportSelectYear" className="inline-input" style={{width:120}} defaultValue={year} onChange={event => changeYear(event.currentTarget.value)}>
                                {years.map(value => <option key={value} value={value}>{value}</option>)}
                            </select>
                        </div>
                        <div id="exportTabContentCustom" style={{...row,display:period === 'custom' ? 'flex' : 'none',gap:12,flexWrap:'wrap'}}>
                            {(['start','end'] as const).map(field => <label key={field} style={{...row,gap:6,fontSize:13}}>
                                <span>{t('export_date_'+field)}</span>
                                <input type="date" id={field === 'start' ? 'exportDateStart' : 'exportDateEnd'} className="inline-input"
                                    defaultValue={field === 'start' ? start : end} style={{width:140}} onChange={changeDates}/>
                            </label>)}
                        </div>
                    </div>
                    <div><h4 style={heading}>{t('export_modal_accounts')}</h4><div id="exportAccountBadges" style={{display:'flex',gap:6,flexWrap:'wrap'}}/></div>
                    <div>
                        <div style={{...row,gap:0,justifyContent:'space-between',marginBottom:10}}>
                            <h4 style={{...heading,margin:0}}>{t('export_sections_order_title')}</h4>
                            <button type="button" className="btn btn-secondary" style={{fontSize:11,padding:'4px 10px',display:'inline-flex',alignItems:'center',gap:6,background:'rgba(99,102,241,0.08)',color:'var(--accent)',border:'1px dashed var(--accent)',cursor:'pointer'}} onClick={addBreak}>➕ ✂️ {t('export_add_page_break')}</button>
                        </div>
                        <div id="exportSectionsList"><ExportSections {...sections}/></div>
                    </div>
                    <div style={{paddingTop:10,borderTop:'1px solid var(--border-color)'}}>
                        <h4 style={heading}>{t('export_font_sizes_section')}</h4>
                        <div id="exportFontSizes" style={{display:'flex',gap:20,flexWrap:'wrap'}}/>
                    </div>
                </div>
                <div ref={preview} id="exportPreviewPane" className={'export-preview-pane'+(pane === 'preview' ? ' active-pane' : '')}>
                    <div style={{width:'100%',maxWidth:820,display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12,padding:'0 4px'}}>
                        <div style={{...row,gap:8}}>
                            <span style={{fontWeight:700,fontSize:12,color:'#475569',textTransform:'uppercase',letterSpacing:'0.5px'}}>👁️ {t('export_preview_title')}</span>
                            <span id="exportPreviewStatus" style={{fontSize:11,fontWeight:600,color:'#10b981',background:'rgba(16,185,129,0.1)',padding:'2px 8px',borderRadius:10}}>✓ {t('export_preview_live_badge')}</span>
                        </div>
                        <span id="exportPageCountBadge" style={{fontSize:11,color:'#64748b',fontWeight:600}}>Format Page A4</span>
                    </div>
                    <div id="exportPaperContainer" className="export-paper-container"/>
                </div>
            </div>
            <div className="modal-actions" style={{marginTop:12,paddingTop:10,borderTop:'1px solid var(--border-color)',display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:10}}>
                <div style={{fontSize:11,color:'var(--text-muted)'}}>{t('export_modal_hint')}</div>
                <div style={{display:'flex',gap:10}}>
                    <button className="btn btn-secondary" onClick={close}>{t('export_modal_cancel')}</button>
                    <button className="btn btn-primary" onClick={print}>🖨️ {t('export_modal_print')}</button>
                </div>
            </div>
        </div>
    </div>;
}

export function renderExportDialog(props:Omit<DialogProps,'close' | 'sections'> & {sections:Omit<DialogProps['sections'],'controls'>}) {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const close = () => {root.unmount(); host.remove();};
    const controls = createRef<SectionActions>();
    flushSync(() => root.render(<ExportDialog {...props} sections={{...props.sections,controls}} close={close}/>));
    return controls;
}
