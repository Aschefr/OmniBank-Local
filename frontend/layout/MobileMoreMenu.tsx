import {useEffect, useRef, useState, type ReactNode} from 'react';

// Bouton « ⋯ » des en-têtes de page sur téléphone : regroupe les actions secondaires.
// Caché sur ordinateur (mobile-headers.css), où les boutons d'origine restent affichés.
export interface MobileMoreItem {
    label: string;
    icon?: string;
    onSelect(): void;
}

export function MobileMoreMenu({label, items}: {label: string; items: MobileMoreItem[]}): ReactNode {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const dismiss = (event: Event) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
        document.addEventListener('click', dismiss);
        window.addEventListener('keydown', escape);
        return () => { document.removeEventListener('click', dismiss); window.removeEventListener('keydown', escape); };
    }, [open]);
    return <div ref={root} className="mobile-more">
        <button type="button" className="btn btn-secondary mobile-more-btn" aria-label={label} title={label}
            aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>⋯</button>
        {open && <div className="mobile-more-menu" role="menu">
            {items.map(item => <button type="button" role="menuitem" className="mobile-more-item" key={item.label}
                onClick={() => { setOpen(false); item.onSelect(); }}>
                {item.icon && <svg className="ico" width={18} height={18} aria-hidden="true"><use href={'#ni-' + item.icon} /></svg>}
                <span>{item.label}</span>
            </button>)}
        </div>}
    </div>;
}
