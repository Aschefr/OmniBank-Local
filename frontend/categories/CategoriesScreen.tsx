import { SheetIcon, usePhoneSheet } from '../PhoneSheet';
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { CategoryDialog, type Dialog } from './CategoryDialog';
import { types, type Category, type CategoryServices, type CategoryType } from './types';
import {MobileMoreMenu} from '../layout/MobileMoreMenu';
import {LineIcon} from '../layout/LineIcon';

export interface CategoryHandle { refresh: () => Promise<void> }

export function CategoriesScreen({ services, ref }: { services: CategoryServices; ref?: Ref<CategoryHandle> }) {
    const { t, typeLabel } = services;
    const [categories, setCategories] = useState<Category[]>([]);
    const [query, setQuery] = useState('');
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [fetchError, setFetchError] = useState('');
    const [loaded, setLoaded] = useState(false);
    const [labelsSaved, setLabelsSaved] = useState(false);
    const [labelDrafts, setLabelDrafts] = useState<Record<string, string>>({});
    const [newName, setNewName] = useState('');
    const [newType, setNewType] = useState<CategoryType>(types[0]);
    const sheet = usePhoneSheet();
    const dialogTrigger = useRef<HTMLElement | null>(null);
    const version = useRef(0);
    const refresh = useCallback(async () => {
        const request = ++version.current;
        try {
            const rows = await services.list();
            if (version.current === request) {
                setCategories(rows);
                setFetchError('');
                setLoaded(true);
            }
        } catch (e) {
            if (version.current === request) setFetchError(e instanceof Error ? e.message : t('title_error'));
        }
    }, [services, t]);
    useImperativeHandle(ref, () => ({ refresh }), [refresh]);
    useEffect(() => {
        void refresh();
        return () => { version.current++; };
    }, [refresh]);

    const open = (mode: Dialog['mode'], category: Category, trigger: HTMLElement) => {
        dialogTrigger.current = trigger;
        setError('');
        setDialog({ mode, category });
    };
    async function submit(work: () => Promise<void>, fallback: string) {
        setBusy(true);
        setError('');
        try {
            await work();
        } catch (e) {
            setError(e instanceof Error && e.message ? e.message : t(fallback));
        } finally {
            setBusy(false);
        }
    }
    function toggle(category: Category) {
        void submit(async () => {
            const { name, type, is_closed } = category;
            const action = await services.update(category.id, { name, type, is_closed: !is_closed });
            services.notify(t('msg_category_updated'), action);
            await refresh();
        }, 'msg_cannot_update');
    }
    function phone(category: Category, trigger: HTMLElement | null) {
        if (trigger && window.matchMedia('(max-width: 768px)').matches && !busy) {
            sheet.open({trigger, className:'category-actions-sheet', header:<>
                <div className="plist-sheet-title">{category.name}</div>
                <div className="plist-sheet-sub">{typeLabel(category.type)}{category.is_closed && ' · ' + t('badge_closed_cat')}</div></>,
                actions:[
                    {icon:<SheetIcon name="edit"/>, label:t('tooltip_edit'), run:() => open('edit',category,trigger)},
                    {icon:<SheetIcon name={category.is_closed ? 'unlock' : 'lock'}/>, label:t(category.is_closed ? 'cat_action_reopen' : 'cat_action_close'), run:() => toggle(category)},
                    {icon:<SheetIcon name="remove"/>, label:t('tooltip_delete'), danger:true, run:() => open('delete',category,trigger)},
                ],
            });
        }
    }
    const typeOptions = types.map(type => <option key={type} value={type}>{typeLabel(type)}</option>);
    return <>
        <header className="view-header-bar categories-heading">
            <div className="view-header-title-group"><h2 className="view-header-title"><LineIcon name="tag" size={20} className="view-title-ico" /> <span>{t('nav_categories')}</span></h2>
                <MobileMoreMenu label={t('label_more_actions')} items={[{label: t('smart_label_automations_btn'), icon: 'robot', onSelect: services.openAutomations}]} /></div>
            <div className="view-header-toolbar">
                <input id="categoryViewSearch" className="inline-input" type="search" aria-label={t('cat_search_ph')} placeholder={t('cat_search_ph')} value={query} onChange={e => setQuery(e.target.value)} />
                <button id="btnCategoriesAutomations" className="btn btn-secondary toolbar-btn" onClick={services.openAutomations} title={t('smart_label_automations_title')}><LineIcon name="gear-six"/> {t('smart_label_automations_btn')}</button>
            </div>
        </header>
        <div className="cat-page">
            {(fetchError || (!dialog && error)) && <p role="alert">{fetchError || error}</p>}
            <form className="categories-type-card" onSubmit={event => {
                event.preventDefault();
                const labels: Record<string, string> = {};
                for (const type of types) {
                    const value = (labelDrafts[type] ?? typeLabel(type)).trim();
                    if (value) labels['type_label_' + type] = value;
                }
                void submit(async () => { await services.saveLabels(labels); setLabelsSaved(true); }, 'title_error');
            }}>
                <div className="category-card-heading"><h3>{t('cat_custom_types')}</h3>
                    <button className="btn btn-secondary toolbar-btn" disabled={busy}>{labelsSaved ? '✓ ' + t('msg_saved') : t('btn_save_names')}</button>
                </div>
                <div className="category-type-fields">{types.map(type => <label key={type}>{t('type_' + type)}
                    <input className="inline-input" id={'type_label_' + type} name={'type_label_' + type} value={labelDrafts[type] ?? typeLabel(type)} placeholder={t('type_' + type)}
                        onChange={event => { const value = event.target.value; setLabelDrafts(previous => ({ ...previous, [type]: value })); setLabelsSaved(false); }} />
                </label>)}</div>
            </form>
            <section className="categories-add-card"><h3>{t('cat_new')}</h3>
                <form className="categories-add-form" onSubmit={event => {
                    event.preventDefault();
                    const name = newName.trim();
                    if (!name) return services.message(t('title_info'), t('msg_name_required'));
                    void submit(async () => {
                        const action = await services.create({ name, type: newType });
                        setNewName(current => current === newName ? '' : current);
                        services.notify(t('msg_category_added'), action);
                        await refresh();
                    }, 'msg_category_exists');
                }}>
                    <input id="cat_name" name="name" aria-label={t('cat_name_ph')} className="inline-input" placeholder={t('cat_name_ph')}
                        value={newName} onChange={event => setNewName(event.target.value)} />
                    <select id="cat_type" name="type" aria-label={t('th_type')} className="inline-input"
                        value={newType} onChange={event => setNewType(event.target.value as CategoryType)}>{typeOptions}</select>
                    <button className="btn btn-primary" disabled={busy} data-i18n="btn_add">{t('btn_add')}</button>
                </form>
            </section>
            <div id="categoriesContainer" aria-busy={!loaded && !fetchError}>{types.map(type => {
                const rows = categories.filter(c => c.type === type && (!query.trim() || services.matches(c.name, query.trim())));
                return <section key={type} className="category-group-card" data-cat-type={type}>
                    <h4><span className="category-group-badge">{typeLabel(type)}</span> <small>({rows.length})</small></h4>
                    <table className="data-table cat-table"><thead><tr>
                        <th>{t('th_name')}</th><th>{t('th_status')}</th><th className="cat-col-actions">{t('th_actions')}</th>
                    </tr></thead><tbody>
                        {loaded && !rows.length && <tr><td colSpan={3} className="category-empty">{t('cat_empty_list')}</td></tr>}
                        {rows.map(c => <tr key={c.id} className={'cat-row' + (c.is_closed ? ' is-closed' : '')}
                            onClick={e => phone(c, e.currentTarget.querySelector('.cat-more'))}>
                            <td className="cat-c-name"><strong>{c.name}</strong>{c.is_closed && <span className="cat-closed-phone">{t('badge_closed_cat')}</span>}</td>
                            <td><span className={'cat-status-badge ' + (c.is_closed ? 'is-closed' : 'is-active')}>{t(c.is_closed ? 'badge_closed_cat' : 'badge_active')}</span></td>
                            <td className="cat-c-actions" onClick={e => e.stopPropagation()}>
                                <button className="btn btn-secondary cat-action-btn" disabled={busy} onClick={event => open('edit', c, event.currentTarget)} title={t('tooltip_edit')}><LineIcon name="pencil-simple"/></button>
                                <button className="btn btn-secondary cat-action-btn" disabled={busy} onClick={() => toggle(c)} title={t(c.is_closed ? 'cat_action_reopen' : 'cat_action_close')}>{c.is_closed ? <LineIcon name="lock-simple-open"/> : <LineIcon name="lock-simple"/>}</button>
                                <button className="btn btn-danger cat-action-btn" disabled={busy} onClick={event => open('delete', c, event.currentTarget)} title={t('tooltip_delete')}>✕</button>
                                <button className="cat-more" disabled={busy} aria-label={t('acc_more_actions')} aria-haspopup="menu" onClick={e => phone(c, e.currentTarget)}>⋯</button>
                            </td>
                        </tr>)}
                    </tbody></table>
                </section>;
            })}</div>
        </div>
        {sheet.element}
        {dialog && <CategoryDialog dialog={dialog} trigger={dialogTrigger.current} categories={categories} services={services} busy={busy} error={error}
            close={() => { setDialog(null); setError(''); }}
            save={data => void submit(async () => {
                const action = await services.update(dialog.category.id, data);
                setDialog(null);
                services.notify(t('msg_category_updated'), action);
                await refresh();
            }, 'msg_cannot_update')}
            remove={target => void submit(async () => {
                const action = await services.remove(dialog.category.id, target);
                setDialog(null);
                services.notify(t('msg_category_deleted'), action);
                await refresh();
            }, 'msg_cannot_delete')} />}
    </>;
}
