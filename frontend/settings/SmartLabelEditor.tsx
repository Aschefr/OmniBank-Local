import {IconText} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
import {useEffect,useRef,useState} from 'react';
import {permissiveMatch} from '../common/format';
import type {Category} from '../categories/types';
import type {Mapping, MappingChanges} from './smartLabels';
export function SmartLabelEditor({mapping,categories,t,save,close}: {
    mapping: Mapping; categories: Category[]; t(key:string):string;
    save(values:MappingChanges): Promise<boolean | undefined>; close():void;
}) {
    const [clean,setClean] = useState(mapping.clean_description ?? '');
    const [multi,setMulti] = useState(!!mapping.is_multi_category);
    const [manual,setManual] = useState(!!mapping.is_manual);
    const [category,setCategory] = useState(mapping.category ?? '');
    const [query,setQuery] = useState('');
    const [pending,setPending] = useState(false);
    const search = useRef<HTMLInputElement>(null);
    const select = useRef<HTMLSelectElement>(null);
    const cleanInput = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const opener = document.activeElement;
        cleanInput.current?.focus();
        return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); };
    }, []);
    const none = t('smart_label_no_cat');
    const matches = categories.filter(item => permissiveMatch(item.name, query.trim()));
    const showNone = !query.trim() || permissiveMatch([none,'sans categorie'],query);
    function filter(value:string) {
        setQuery(value);
        const options = categories.filter(item => permissiveMatch(item.name,value));
        if (value.trim() && options.length === 1) setCategory(options[0].name);
    }
    function clearSearch() { setQuery(''); search.current?.focus(); }
    function dismiss() { if (!pending) close(); }
    async function submit(selected:string) {
        if (pending) return;
        setPending(true);
        try {
            if (await save({clean_description:clean.trim() || null,category:multi ? null : selected || null,is_multi_category:multi,is_manual:manual})) close();
        } finally { setPending(false); }
    }
    return <div id="smartLabelEditModal" className="modal-overlay" onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); dismiss(); } }} role="dialog" aria-modal="true" aria-labelledby="smartLabelEditTitle" style={{display: 'flex', position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.6)', zIndex: '10000', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)'}} onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <div className="modal" style={{width: 'min(500px, calc(100vw - 24px))', maxWidth: '95vw', maxHeight: '90vh', borderRadius: '9px', boxShadow: '0 25px 60px -12px rgba(0,0,0,0.6)', padding: '0', overflow: 'hidden', display: 'flex', flexDirection: 'column', background: 'var(--bg-surface)'}}>
        <div className="modal-header">
            <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                <div className="modal-header-icon-badge"><LineIcon name="pencil-simple"/></div>
                <div className="modal-header-info">
                    <h3 id="smartLabelEditTitle" className="modal-header-title">{t('smart_label_edit_title')}</h3>
                    <div className="modal-header-desc">{t('smart_label_edit_subtitle')}</div>
                </div>
            </div>
            <button type="button" className="modal-close-btn" onClick={() => dismiss()} aria-label={t('btn_close')} title={t('btn_close')}>✕</button>
        </div>
        <div style={{padding: '20px 24px', overflowY: 'auto', flex: '1', display: 'flex', flexDirection: 'column', gap: '14px'}}>
            <div>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '4px'}}>{t('smart_label_edit_raw')}</label>
                <div id="smartLabelEditRaw" style={{fontFamily: 'monospace', fontSize: '12px', fontWeight: '700', padding: '8px 12px', background: 'var(--bg-base)', borderRadius: '6px', border: '1px solid var(--border-color)', color: 'var(--text-main)', wordBreak: 'break-all'}}>{mapping.raw_pattern}</div>
            </div>
            <div>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '4px'}}>{t('smart_label_edit_clean')}</label>
                <input type="text" id="smartLabelEditClean" ref={cleanInput} aria-label={t('smart_label_edit_clean')} value={clean} onChange={event => setClean(event.currentTarget.value)} className="inline-input" style={{width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border-color)'}} placeholder={t('smart_label_clean_placeholder')} />
            </div>
            <div>
                <label style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', color: 'var(--text-main)', marginBottom: '8px'}}>
                    <input type="checkbox" id="smartLabelEditIsMulti" checked={multi} onChange={event => setMulti(event.currentTarget.checked)} style={{transform: 'scale(1.15)', cursor: 'pointer'}} />
                    <span>{t('smart_label_edit_multi')}</span>
                </label>
                <div id="smartLabelEditCatWrap" style={{display: multi ? 'none' : 'block',transition: 'opacity 0.2s ease'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
                        <label style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)'}}>{t('smart_label_edit_cat')}</label>
                        <span id="smartLabelEditCatBadge" style={{fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)'}}>{t('smart_label_edit_cat_matches').replace('{count}', String(matches.length))}</span>
                    </div>
                    <div style={{position: 'relative', marginBottom: '6px'}}>
                        <input type="text" id="smartLabelEditCatSearch" className="inline-input" style={{width: '100%', fontSize: '12px', padding: '6px 26px 6px 28px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-base)'}} placeholder={t('smart_label_edit_cat_search_ph')} ref={search} value={query} onChange={event => filter(event.currentTarget.value)} onKeyDown={event => {
                    if (event.key === 'ArrowDown') { event.preventDefault(); select.current?.focus(); }
                    if (event.key === 'Enter') { event.preventDefault(); void submit(category || (!showNone ? matches[0]?.name : '') || ''); }
                    if (event.key === 'Escape' && query) { event.stopPropagation(); clearSearch(); }
                }} />
                        <span style={{position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', fontSize: '12px', color: 'var(--text-muted)', pointerEvents: 'none'}}><LineIcon name="magnifying-glass"/></span>
                        <button type="button" id="smartLabelEditCatSearchClear" onClick={clearSearch} style={{display: query ? 'block' : 'none', position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '12px', padding: '0 4px'}} title={t('btn_clear')}>✕</button>
                    </div>
                    <select id="smartLabelEditCat" size={5} className="inline-input" style={{width: '100%', fontSize: '12px', padding: '4px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', height: '110px', overflowY: 'auto'}} ref={select} aria-label={t('smart_label_edit_cat')} value={category} onChange={event => setCategory(event.currentTarget.value)} onDoubleClick={() => void submit(category)}>
                        {showNone && <option value="">{none}</option>}
                {matches.map(item => <option key={item.id} value={item.name}>🏷️ {item.name}</option>)}
                {!matches.length && !showNone && <option value="" disabled>⚠️ {t('smart_label_edit_cat_no_match')}</option>}
            </select>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '5px'}}>
                        <div id="smartLabelEditCatCurrent" style={{fontSize: '12px', fontWeight: '600'}}><span style={{color:'var(--text-muted)'}}>{t('smart_label_edit_cat_selection')}</span> <IconText text={category ? '🏷️ '+category : none}/></div>
                        <button type="button" onClick={() => setCategory('')} style={{fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer', padding: '0'}}>
                            {t('smart_label_edit_cat_clear_btn')}
                        </button>
                    </div>
                </div>
            </div>
            <div style={{paddingTop: '6px', borderTop: '1px solid var(--border-color)'}}>
                <label style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', color: 'var(--text-main)'}}>
                    <input type="checkbox" id="smartLabelEditIsManual" checked={manual} onChange={event => setManual(event.currentTarget.checked)} style={{transform: 'scale(1.15)', cursor: 'pointer'}} />
                    <span>{t('smart_label_edit_manual')}</span>
                </label>
            </div>
        </div>
        <div className="modal-footer-pinned">
            <button type="button" className="btn btn-secondary" onClick={() => dismiss()}>{t('btn_cancel')}</button>
            <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void submit(category)}>{t('btn_save')}</button>
        </div>
    </div>
</div>;
}
