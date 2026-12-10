import { transactionColumns } from './columnPreferences';

// Largeur fixe (px) des colonnes au contenu court ; la description prend la place restante (width:100% :
// sans cela, les colonnes masquées que couvre la ligne d'espacement du défilement en prennent une part).
// Avec « Depuis » et « Vers », le tableau tient dans ~880 px (Journal avec le résumé ouvert à droite).
const widths: Record<keyof typeof transactionColumns, number> = {
    dateSaisie: 106, date: 106, desc: 0, type: 104, cat: 104, amount: 92, budget: 116, depuis: 116, vers: 116,
    recurrence: 90, slip: 80, attachments: 56, createdBy: 110, modifiedBy: 110, recon: 120,
};
const DESC_MIN = 140;
const ACTIONS = 84;
// Fenêtre étroite (1025–1180 px, sans le résumé de droite) : badges et catégories plus serrés
const narrow: typeof widths = {...widths, type: 96, cat: 96, budget: 96, depuis: 84, vers: 84, createdBy: 96, modifiedBy: 96};
const NARROW_DESC_MIN = 120;

function sizing(settings: Record<string, boolean>, table: typeof widths, descMin: number) {
    const visible = Object.entries(table).filter(([key]) => settings[key]);
    const minimum = visible.reduce((n, [key, px]) => n + (key === 'desc' ? descMin : px), ACTIONS);
    const sized = visible.filter(([key]) => key !== 'desc').map(([key, px]) => '.timeline-table .col-' + key + ' { width:' + px + 'px; }');
    return '.timeline-table {min-width:' + minimum + 'px;}\n' + sized.join('\n') + '\n';
}

export function transactionColumnCss(settings: Record<string, boolean>) {
    const hidden = Object.keys(widths).filter(key => !settings[key]);
    const hiddenRules = (table: string) => hidden.map(key => table + ' .col-' + key + ' { display:none!important; }').join('\n');
    return '@media (min-width:1025px) { ' + sizing(settings, widths, DESC_MIN)
        + '.timeline-table .col-actions { width:' + ACTIONS + 'px; }\n.timeline-table .col-desc { width:100%; }\n' + hiddenRules('.timeline-table') + '}\n'
        + '@media (min-width:1025px) and (max-width:1180px) { ' + sizing(settings, narrow, NARROW_DESC_MIN) + '}\n'
        + '@media (max-width:1024px) { .mobile-card-table {min-width:0!important;width:100%!important;max-width:100%!important;}\n' + hiddenRules('.mobile-card-table') + '}';
}
