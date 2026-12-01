import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';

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

export function ExportColumns({translate}: {translate(key: string): string}) {
    return <>{columns.map(([id, key]) => <label key={id} style={{display:'flex', alignItems:'center', gap:5, cursor:'pointer'}}>
        <input type="checkbox" className="export-col-cb" value={id} defaultChecked/>
        {key ? translate(key) || id : id}
    </label>)}</>;
}

export function showExportColumns(host: HTMLElement) {
    flushSync(() => containerRoot(host).render(<ExportColumns translate={key => window.i18n.t(key)}/>));
    for (const checkbox of host.querySelectorAll<HTMLInputElement>('input')) checkbox.checked = true;
}
