import {IconText} from '../layout/IconText';
import {translateUi} from '../locale/translateUi';
import {useEffect, useRef, useState} from 'react';

export interface OperationCommand {
    id: string;
    label: string;
    run(): void;
    active?: boolean;
    danger?: boolean;
}

export function OperationMenu({items}: {items: OperationCommand[]}) {
    const menu = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (!open) return;
        function outside(event: MouseEvent) {
            const target = event.target;
            if (target instanceof Node && !trigger.current?.contains(target) && !menu.current?.contains(target)) setOpen(false);
        }
        function key(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setOpen(false);
                trigger.current?.focus();
            }
        }
        document.addEventListener('click', outside, true);
        document.addEventListener('keydown', key);
        return () => {
            document.removeEventListener('click', outside, true);
            document.removeEventListener('keydown', key);
        };
    }, [open]);
    return <>
        <button ref={trigger} type="button" id="op_m_more" className="btn btn-secondary op-m-only"
            hidden={!items.length} aria-controls="op_m_menu" aria-expanded={open && !!items.length}
            data-i18n-title="label_more_actions" title={translateUi("label_more_actions", "Plus d'actions")} onClick={() => setOpen(value => !value)}>⋯</button>
        <div ref={menu} id="op_m_menu" className="op-m-menu" hidden={!open || !items.length}>
            {items.map(item => <button type="button" key={item.id} aria-pressed={item.active}
                className={'op-m-menu-item' + (item.danger ? ' is-danger' : '')}
                onClick={item.run}><IconText text={item.label}/></button>)}
        </div>
    </>;
}
