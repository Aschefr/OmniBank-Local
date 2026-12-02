import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import {PickerResults} from './PickerResults';
import type {PickerSession} from './categoryPicker';

interface Props {
    session: PickerSession;
    t(key:string):string;
    select(name:string):void;
    search(query:string):void;
    changeTab(tab:string):void;
    create():void;
}

const tabs = [
    ['all','cat_picker_all_types','Tout'],
    ['expense_var','cat_picker_variable','Variables'],
    ['expense_fixed','cat_picker_fixed','Fixes'],
];
const directions = {
    debit:['🔴','cat_direction_debit','Sortie (Débit)'],
    credit:['🟢','cat_direction_credit','Entrée (Crédit)'],
    transfer:['🔵','cat_direction_transfer','Virement'],
};

export function CategoryPopover({session, t, select, search, changeTab, create}: Props) {
    const {categories,allowedTypes,activeTab,direction,searchQuery,currentVal,visibleItems,highlightIndex} = session;
    const allows = (type:string) => !!allowedTypes?.includes(type);
    let label: keyof typeof directions | undefined;
    if (direction === 'debit' || ((allows('expense_var') || allows('expense_fixed')) && !allows('income'))) label = 'debit';
    else if (direction === 'credit' || (allows('income') && !allows('expense_var'))) label = 'credit';
    else if (direction === 'transfer' || allows('transfer')) label = 'transfer';
    const showTabs = !allowedTypes || (allows('expense_var') && allows('expense_fixed') && !allows('income'));
    return <>
        <div className="cat-picker-header">
            <div className="cat-picker-direction-banner">
                {label && <span className={'direction-pill direction-'+label}>{directions[label][0]} {t(directions[label][1]) || directions[label][2]}</span>}
                <button className="cat-picker-clear-btn" onClick={() => select('')} title="Désélectionner">✕ {t('cat_picker_no_category') || 'Sans catégorie'}</button>
            </div>
            {showTabs && <div className="cat-picker-type-tabs">{tabs.map(([id,key,fallback]) =>
                <button key={id} className={'cat-picker-tab-btn'+(activeTab === id ? ' active' : '')}
                    aria-pressed={activeTab === id} onClick={() => changeTab(id)}>
                    {t(key) || fallback} ({id === 'all' ? categories.length : categories.filter(c => c.type === id).length})
                </button>)}</div>}
        </div>
        <div className="cat-picker-search-wrap">
            <span className="cat-picker-search-icon">🔍</span>
            <input type="text" className="cat-picker-search-input" placeholder={t('cat_picker_search_placeholder') || 'Rechercher une catégorie...'}
                value={searchQuery} onChange={event => search(event.target.value)}/>
            <button className="cat-picker-search-clear" style={{display:searchQuery ? 'block':'none'}} onClick={event => {
                search('');
                event.currentTarget.parentElement?.querySelector('input')?.focus();
            }}>✕</button>
        </div>
        <div className="cat-picker-list" id="categoryPickerList" role="listbox">
            <PickerResults items={visibleItems || []} current={currentVal} highlight={highlightIndex} t={t} select={select}/>
        </div>
        <div className="cat-picker-footer"><button className="cat-picker-new-btn" onClick={create}>
            <span>➕</span> <span>{t('cat_picker_new_category') || '+ Nouvelle catégorie...'}</span>
        </button></div>
    </>;
}
export function renderCategoryPopover(host:HTMLElement, props:Props | null) {
    flushSync(() => containerRoot(host).render(props && <CategoryPopover {...props}/>));
}
