import {LineIcon} from '../layout/LineIcon';
import {useState} from 'react';
import type {Category} from '../categories/types';
import type {smartLabels} from './smartLabels';

const groups = [['expense_var','cat_picker_variable'],['expense_fixed','cat_picker_fixed'],['income','cat_picker_income'],['transfer','cat_picker_transfer']];
export function AddSmartLabel({categories,save,t}: {categories: Category[];save: typeof smartLabels.addMapping;t(key:string):string}) {
    const [mode,setMode] = useState('map');
    const [raw,setRaw] = useState('');
    const [clean,setClean] = useState('');
    const [category,setCategory] = useState('');
    const [pending,setPending] = useState(false);
    function changeMode(next:string) {
        setMode(next);
        if (next !== 'map') setCategory('');
        if (next === 'ignore') setClean('');
    }
    async function add() {
        if (pending) return;
        setPending(true);
        try {
            if (await save(mode,raw,clean,category)) { setRaw(''); setClean(''); setCategory(''); }
        } finally { setPending(false); }
    }
    return <form onSubmit={event => { event.preventDefault(); void add(); }} style={{display: 'flex', gap: '10px', marginBottom: '12px', flexWrap: 'wrap', alignItems: 'center', background: 'var(--bg-base)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)'}}>
    <select id="smart_label_action_select" className="inline-input" style={{minWidth: '170px', fontSize: '12px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px', fontWeight: '600'}} aria-label={t('smart_label_section_title')} value={mode} onChange={event => changeMode(event.currentTarget.value)}>
        <option value="map">{t('smart_label_action_map')}</option>
        <option value="multi">{t('smart_label_action_multi')}</option>
        <option value="ignore">{t('smart_label_action_ignore')}</option>
    </select>
    <input type="text" id="smart_label_raw_input" value={raw} onChange={event => setRaw(event.currentTarget.value)} className="inline-input" placeholder={t('smart_label_raw_placeholder')} style={{flex: '1', minWidth: '140px', fontSize: '12px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}} />
    <input type="text" id="smart_label_clean_input" disabled={mode === 'ignore'} value={clean} onChange={event => setClean(event.currentTarget.value)} className="inline-input" placeholder={t(mode === 'ignore' ? 'smart_label_ignored_placeholder' : 'smart_label_clean_placeholder')} style={{flex: '1', minWidth: '160px', fontSize: '12px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}} />
    <select id="smart_label_cat_select" aria-label={t('smart_label_edit_cat')} disabled={mode !== 'map'} value={category} onChange={event => setCategory(event.currentTarget.value)} className="inline-input" style={{flex: '1', minWidth: '130px', fontSize: '12px', padding: '6px 10px', border: '1px solid var(--border-color)', borderRadius: '6px'}}>
        <option value="">{t('smart_label_no_cat')}</option>
        {groups.map(([type,label]) => {
            const options = categories.filter(item => item.type === type);
            return options.length ? <optgroup key={type} label={t(label)}>{options.map(item =>
                <option key={item.id} value={item.name}>{item.name}</option>)}</optgroup> : null;
        })}
    </select>
    <button className="btn btn-primary" type="submit" disabled={pending} style={{fontSize: '12px', padding: '6px 14px', borderRadius: '6px', fontWeight: '700', whiteSpace: 'nowrap'}}>
        <LineIcon name="plus"/> <span data-i18n="smart_label_add_rule">{t('smart_label_add_rule')}</span>
    </button>
</form>;
}
