import {LineIcon} from '../layout/LineIcon';
import {useEffect, useState} from 'react';
import {mountDialog} from '../mountDialog';

const columns = [
    ["Date de saisie", "csv_col_entry_date"],
    ["Date opération", "csv_col_op_date"],
    ["Description", "th_description"],
    ["Montant", "th_amount"],
    ["Type", "th_type"],
    ["Catégorie", "th_category"],
    ["Date de rapprochement", "csv_col_reconciliation_date"],
    ["Répétition mensuelle", "csv_col_monthly_repeat"],
    ["Répétition annuelle", "csv_col_yearly_repeat"],
    ["Répétition bi-mensuelle", "csv_col_bimonthly_repeat"],
    ["Jour de récurrence 1", "csv_col_recurrence_day_1"],
    ["Jour de récurrence 2", "csv_col_recurrence_day_2"],
    ["Documents joints", "csv_col_attachments"],
    ["Bordereau de chèque", "csv_col_check_slip"],
    ["Depuis", "csv_col_from"],
    ["Vers", "csv_col_to"],
    ["ID", ""],
] as const;

export function ExportColumns({translate, selected, toggle}: {
    translate(key: string): string;
    selected?: ReadonlySet<string>;
    toggle?(column: string, checked: boolean): void;
}) {
    return <>{columns.map(([id, key]) => <label key={id} style={{display:'flex', alignItems:'center', gap:5, cursor:'pointer'}}>
        <input type="checkbox" className="export-col-cb" value={id} checked={selected?.has(id)}
            defaultChecked={selected ? undefined : true} onChange={event => toggle?.(id, event.currentTarget.checked)}/>
        {key ? translate(key) || id : id}
    </label>)}</>;
}

export function CsvExportDialog({translate, close, submit}: {
    translate(key: string): string;
    close(): void;
    submit(columns: string[]): void;
}) {
    const [selected,setSelected] = useState<ReadonlySet<string>>(() => new Set(columns.map(([id]) => id)));
    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape' && !event.defaultPrevented) close();
        }
        document.addEventListener('keydown',onKeyDown);
        return () => document.removeEventListener('keydown',onKeyDown);
    },[close]);
    function toggle(column: string, checked: boolean) {
        setSelected(current => {
            const next=new Set(current);
            if (checked) next.add(column);
            else next.delete(column);
            return next;
        });
    }
    return <div id="exportConfigModal" className="modal-overlay" style={{display:'flex'}}>
        <div role="dialog" aria-modal="true" aria-labelledby="exportConfigTitle" className="modal"
            style={{width:'min(450px, calc(100vw - 24px))', maxWidth:'95vw', padding:'22px', borderRadius:'9px'}}>
            <h3 id="exportConfigTitle" style={{marginBottom:'15px', display:'flex', alignItems:'center', gap:'8px'}}>
                <LineIcon name="gear-six"/> <span>{translate('modal_export_title')}</span>
            </h3>
            <p style={{color:'var(--text-muted)', fontSize:'13px', marginBottom:'15px'}}>{translate('modal_export_desc')}</p>
            <div id="exportColumnsContainer" style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'10px', marginBottom:'20px', fontSize:'14px'}}>
                <ExportColumns translate={translate} selected={selected} toggle={toggle}/>
            </div>
            <div style={{display:'flex', gap:'10px', justifyContent:'flex-end', flexWrap:'wrap'}}>
                <button type="button" className="btn btn-secondary" onClick={close}>{translate('btn_cancel')}</button>
                <button type="button" className="btn btn-primary" onClick={() => submit(columns.filter(([id]) => selected.has(id)).map(([id]) => id))}>{translate('btn_export')}</button>
            </div>
        </div>
    </div>;
}

let dismissExport: (() => void) | undefined;
let exportTrigger: HTMLElement | undefined;

export function openCsvExport(download: (columns: string[]) => void) {
    if (dismissExport) dismissExport();
    else exportTrigger=document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const close=() => {
        const dismiss=dismissExport;
        const trigger=exportTrigger;
        dismissExport=undefined;
        exportTrigger=undefined;
        dismiss?.();
        trigger?.focus({preventScroll:true});
    };
    dismissExport=mountDialog(() => <CsvExportDialog translate={key => window.i18n.t(key)} close={close} submit={selected => {
        if (!selected.length) {
            showInlineMessage(window.i18n.t('title_info'),window.i18n.t('msg_select_columns'));
            return;
        }
        close();
        download(selected);
    }}/>);
}
