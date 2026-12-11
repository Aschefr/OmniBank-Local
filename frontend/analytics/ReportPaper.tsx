import {LineIcon} from '../layout/LineIcon';
import {useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {measurePageBreaks} from './measurePageBreaks';

export interface ReportPaperHandle {preview(html:string):void;print(html:string):void}
type Translate = (key:string) => string;

function ReportSheet({html,index,zoom,t,onCount}:{html:string;index:number;zoom:number;t:Translate;onCount(count:number):void}) {
    const sheet = useRef<HTMLDivElement>(null);
    const [markers,setMarkers] = useState<number[]>([]);
    useLayoutEffect(() => {
        const element = sheet.current!;
        const breaks = measurePageBreaks(element);
        const offset = element.querySelector<HTMLElement>('.export-page-content-wrapper')?.offsetTop ?? 0;
        setMarkers(breaks.map(position => position+offset));
        onCount(1+breaks.length);
    },[html,zoom,onCount]);
    return <div ref={sheet} className="export-paper-sheet" data-page-index={index+1} style={{zoom}}>
        <div style={{display:'contents'}} dangerouslySetInnerHTML={{__html:html}}/>
        {markers.map((top,index) => <div key={index} className="export-a4-overflow-marker no-print" style={{top}}>
            <div className="export-a4-overflow-cut-line"/>
            <div className="export-a4-overflow-cut-badge"><span>{t('export_page_cut_indicator')}</span><small>— {t('export_page_cut_hint')}</small></div>
        </div>)}
    </div>;
}

function Preview({html,zoom,t,count}:{html:string;zoom:number;t:Translate;count(value:number):void}) {
    const report = useMemo(() => {
        // Le document imprimable est un instantané statique partagé avec le PDF.
        const template = document.createElement('template');
        template.innerHTML = html;
        return {css:template.content.querySelector('style')?.textContent,
            pages:[...template.content.querySelectorAll('.export-paper-sheet')].map(sheet => sheet.innerHTML)};
    },[html]);
    const updateCounts = useMemo(() => {
        const counts = report.pages.map(() => 1);
        return counts.map((_,index) => (pages:number) => {
            counts[index] = pages;
            count(counts.reduce((sum,value) => sum+value,0));
        });
    },[report,count]);
    return <>{report.css && <style>{report.css}</style>}
        {report.pages.map((page,index) => <ReportSheet key={index} html={page} index={index} zoom={zoom} t={t} onCount={updateCounts[index]}/>)}
    </>;
}

export function ReportPaper({handle,visible,t}:{handle?:RefObject<ReportPaperHandle|null>;visible:boolean;t:Translate}) {
    const [html,setHtml] = useState('');
    const [printJob,setPrintJob] = useState<{html:string}|null>(null);
    const [count,setCount] = useState(0);
    const [zoom,setZoom] = useState(1);
    const container = useRef<HTMLDivElement>(null);
    useImperativeHandle(handle,() => ({preview:setHtml,print:markup => setPrintJob({html:markup})}));
    useLayoutEffect(() => {
        function measure() {
            const width = container.current?.clientWidth;
            if (width) setZoom(Math.min(1,width/774));
        }
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(container.current!);
        return () => observer.disconnect();
    },[]);
    useEffect(() => {
        if (!printJob) return;
        document.body.classList.add('printing-offline');
        let cleanupTimer:number | undefined;
        const finish = () => setPrintJob(null);
        const timer = window.setTimeout(() => {
            try { window.print(); } finally { cleanupTimer = window.setTimeout(finish,500); }
        },100);
        window.addEventListener('afterprint',finish);
        return () => {
            clearTimeout(timer);
            clearTimeout(cleanupTimer);
            window.removeEventListener('afterprint',finish);
            document.body.classList.remove('printing-offline');
        };
    },[printJob]);
    return <div id="exportPreviewPane" className={'export-preview-pane'+(visible ? ' active-pane' : '')}>
        <div style={{width:'100%',maxWidth:820,display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12,padding:'0 4px'}}>
            <div style={{display:'flex',alignItems:'center',gap:8}}>
                <span style={{fontWeight:700,fontSize:12,color:'#475569',textTransform:'uppercase',letterSpacing:'0.5px'}}><LineIcon name="eye"/> {t('export_preview_title')}</span>
                <span id="exportPreviewStatus" style={{fontSize:11,fontWeight:600,color:'#10b981',background:'rgba(16,185,129,0.1)',padding:'2px 8px',borderRadius:10}}>
                    {html ? '✓ '+t('export_preview_live_badge') : '⏳ '+t('export_preview_updating')}</span>
            </div>
            <span id="exportPageCountBadge" style={{fontSize:11,color:'#64748b',fontWeight:600}}>
                {count ? (count === 1 ? t('export_page_single_badge') : t('export_page_count_badge').replace('{count}',String(count))) : 'Format Page A4'}
            </span>
        </div>
        <div ref={container} id="exportPaperContainer" className="export-paper-container"><Preview html={html} zoom={zoom} t={t} count={setCount}/></div>
        {printJob && createPortal(<div id="printContainer" style={{display:'none'}} dangerouslySetInnerHTML={{__html:printJob.html}}/>,document.body)}
    </div>;
}
