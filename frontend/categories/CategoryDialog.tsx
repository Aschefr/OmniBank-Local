import { useEffect, useRef, useState } from 'react';
import { types, type Category, type CategoryType, type CategoryServices, type CategoryInput } from './types';

export type Dialog = { mode: 'edit' | 'delete'; category: Category };

interface Props {
    dialog: Dialog;
    trigger: HTMLElement | null;
    categories: Category[];
    services: CategoryServices;
    busy: boolean;
    error: string;
    close: () => void;
    save: (category: CategoryInput) => void;
    remove: (target: string) => void;
}

export function CategoryDialog({ dialog, trigger, categories, services, busy, error, close, save, remove }: Props) {
    const { t, typeLabel } = services;
    const { category, mode } = dialog;
    const editing = mode === 'edit';
    const [name, setName] = useState(category.name);
    const [type, setType] = useState(category.type);
    const [closed, setClosed] = useState(category.is_closed);
    const [target, setTarget] = useState('');
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const element = ref.current!;
        element.showModal();
        return () => {
            element.close();
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
        };
    }, [trigger]);
    return <dialog ref={ref} className="category-dialog" id={editing ? 'catEditModal' : 'catDeleteModal'}
        aria-labelledby="category-dialog-title" onCancel={event => { event.preventDefault(); if (!busy) close(); }}
        onKeyDown={event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                if (!busy) close();
            }
        }}
        onClick={event => { if (!busy && event.target === ref.current) close(); }}>
        <form className="modal" onSubmit={event => {
            event.preventDefault();
            if (editing) save({ name: name.trim(), type, is_closed: closed });
            else remove(target);
        }}>
            <header className="modal-header">
                <h3 className="modal-header-title" id="category-dialog-title">{t(editing ? 'cat_edit' : 'cat_delete')}</h3>
                <button type="button" className="modal-close-btn" aria-label={t('btn_close')} onClick={close} disabled={busy}>✕</button>
            </header>
            <div className="category-dialog-fields">
                {error && <p role="alert">{error}</p>}
                {editing ? <>
                    <label>{t('cat_edit_name')}<input className="inline-input" id="edit_cat_name" value={name} onChange={e => setName(e.target.value)} autoFocus /></label>
                    <label>{t('th_type')}<select className="inline-input" id="edit_cat_type" value={type} onChange={e => setType(e.target.value as CategoryType)}>
                        {types.map(type => <option key={type} value={type}>{typeLabel(type)}</option>)}
                    </select></label>
                    <label><input id="edit_cat_closed" type="checkbox" checked={closed} onChange={e => setClosed(e.target.checked)} /> {t('cat_close')}</label>
                </> : <>
                    <label htmlFor="del_reallocate_target">{t('cat_reallocate_msg')} <strong>{category.name}</strong> ?</label>
                    <select className="inline-input" id="del_reallocate_target" value={target} onChange={e => setTarget(e.target.value)}>
                        <option value="">{t('cat_no_reallocate')}</option>
                        {categories.filter(c => c.id !== category.id && c.type === category.type && !c.is_closed)
                            .map(c => <option key={c.id} value={c.name}>{t('cat_reallocate_to')} {c.name}</option>)}
                    </select>
                </>}
            </div>
            <footer className="modal-footer-pinned">
                <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>{t('btn_cancel')}</button>
                <button className={'btn ' + (editing ? 'btn-primary' : 'btn-danger')} disabled={busy || (editing && !name.trim())}>{t(editing ? 'btn_save' : 'btn_delete')}</button>
            </footer>
        </form>
    </dialog>;
}
