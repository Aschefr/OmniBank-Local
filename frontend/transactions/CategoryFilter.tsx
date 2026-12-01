import { useEffect, useRef, useState } from 'react';

export interface CategoryFilterProps {
    id: string;
    items: string[];
    selected: string[];
    t(key: string): string;
    matches(value: string, query: string): boolean;
    change(selected: string[]): void;
    journal: boolean;
}

export function CategoryFilter({ id, items, selected, t, matches, change, journal }: CategoryFilterProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const container = useRef<HTMLDivElement>(null);
    const search = useRef<HTMLInputElement>(null);
    const trigger = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        search.current?.focus();
        const outside = (event: MouseEvent) => {
            if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener('click', outside);
        return () => document.removeEventListener('click', outside);
    }, [open]);
    const toggle = () => { setQuery(''); setOpen(!open); };
    const title = selected.length > 1 ? selected.length + ' ' + t('filter_categories_count') : selected[0] ?? t('filter_all_categories');
    return <div ref={container} id={id} className={'multi-select' + (open ? ' open' : '')}
        style={{ minWidth:journal ? 130 : 120, maxWidth:journal ? 180 : 170 }}
        onKeyDown={e => { if (open && e.key === 'Escape') { setOpen(false); trigger.current?.focus(); } }}>
        <div ref={trigger} className="multi-select-trigger" role="button" tabIndex={0} aria-expanded={open}
            onClick={toggle} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
            <span className="ms-label">{title}</span>
            <span className="ms-badge" style={{ display:selected.length > 1 ? 'inline-block' : 'none' }}>{selected.length > 1 && selected.length}</span>
            <span className="ms-arrow">▼</span>
        </div>
        <div className="multi-select-dropdown">
            <input ref={search} className="ms-search" placeholder={t('ph_search')} aria-label={t('filter_all_categories')} value={query} onChange={e => setQuery(e.target.value)}/>
            <div className="ms-items">
                <label className="ms-item ms-all"><input type="checkbox" checked={!selected.length} onChange={() => change([])}/><span>{t('filter_all_categories')}</span></label>
                {items.map(name => <label key={name} className="ms-item" style={{ display:!query || matches(name, query) ? 'flex' : 'none' }}>
                    <input type="checkbox" value={name} checked={selected.includes(name)}
                        onChange={e => change(e.target.checked ? [...selected, name] : selected.filter(value => value !== name))}/><span>{name}</span>
                </label>)}
            </div>
        </div>
    </div>;
}
