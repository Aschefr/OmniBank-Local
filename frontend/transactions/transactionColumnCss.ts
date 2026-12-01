import { transactionColumns } from './TransactionColumns';

const sizes: Record<keyof typeof transactionColumns, [number, number]> = {
    dateSaisie: [1,95], date: [1,95], desc: [2.2,160], type: [1.3,110], cat: [1.5,125],
    amount: [1.1,100], recon: [1.6,135], budget: [1.4,125], depuis: [1.3,120], vers: [1.3,120],
    recurrence: [1,95], slip: [1,85], attachments: [0.8,60], createdBy: [1,105], modifiedBy: [1,115],
};

export function transactionColumnCss(settings: Record<string, boolean>) {
    const entries = Object.entries(sizes);
    const visible = entries.filter(([key]) => settings[key]);
    visible.push(['actions', [1.8,180]]);
    const weight = visible.reduce((n, [, [w]]) => n + w, 0);
    const minimum = visible.reduce((n, [, [, px]]) => n + px, 0);
    const hidden = entries.filter(([key]) => !settings[key]);
    const hiddenRules = (table: string) => hidden.map(([key]) => table + ' .col-' + key + ' { display:none!important; }').join('\n');
    const widths = visible.map(([key,[w,px]]) => '.timeline-table .col-' + key + ' { width:' + (100 * w / weight).toFixed(1) + '%;min-width:' + px + 'px; }');
    return '@media (min-width:1025px) { .timeline-table {min-width:' + minimum + 'px;}\n' + widths.join('\n') + hiddenRules('.timeline-table') + '}\n'
        + '@media (max-width:1024px) { .mobile-card-table {min-width:0!important;width:100%!important;max-width:100%!important;}\n' + hiddenRules('.mobile-card-table') + '}';
}
