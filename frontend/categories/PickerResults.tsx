import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import type {Category} from './types';

interface ResultsProps {items: Category[]; current: string; t(key: string): string; select(name: string): void}
const labels: Record<string, [string,string]> = {
    expense_var:['cat_picker_variable','Variable'], expense_fixed:['cat_picker_fixed','Fixe'],
    income:['cat_picker_income','Recette'], transfer:['cat_picker_transfer','Virement'],
};
export function PickerResults({items, current, t, select}: ResultsProps) {
    if (!items.length) return <div className="cat-picker-empty-state">{t('cat_picker_no_results') || 'Aucune catégorie trouvée'}</div>;
    return items.map((category,index) => {
        const selected = category.name.toLowerCase() === current.toLowerCase();
        const label = labels[category.type];
        return <div key={category.id ?? category.name} role="option" aria-selected={selected} className={'cat-picker-item' + (selected ? ' is-selected' : '')}
            data-index={index} data-name={category.name} onClick={() => select(category.name)}>
            <span className={'cat-picker-color-dot type-' + category.type}/>
            <span className="cat-picker-item-name">{category.name}</span>
            <span className={'cat-picker-item-type-badge type-' + category.type}>{label ? t(label[0]) || label[1] : category.type}</span>
            {selected && <span className="cat-picker-item-check">✓</span>}
        </div>;
    });
}
export function renderPickerResults(host: HTMLElement, props: ResultsProps) {
    host.setAttribute('role','listbox');
    flushSync(() => containerRoot(host).render(<PickerResults {...props}/>));
}
