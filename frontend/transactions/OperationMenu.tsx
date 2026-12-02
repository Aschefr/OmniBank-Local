import {useEffect, useRef, useState} from 'react';
import type {operationForm} from './formController';

const commands = {
    op_autopilot_toggle_btn: 'toggleAutopilotMode',
    op_dup_btn: 'duplicateCurrent',
    op_skip_btn: 'toggleSkipState',
    op_undo_last_btn: 'handleUndoDeleteBtn',
} as const;

type Command = keyof typeof commands;
type Item = {id: Command; label: string; disabled: boolean};

export function OperationMenu({form}: {form: Pick<typeof operationForm, typeof commands[Command]>}) {
    const trigger = useRef<HTMLButtonElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState<Item[]>([]);

    useEffect(() => {
        const modal = trigger.current?.closest('#operationModal');
        if (!(modal instanceof HTMLElement)) return;
        const sources = (Object.keys(commands) as Command[]).flatMap(id => {
            const button = modal.querySelector<HTMLButtonElement>('#' + id);
            return button ? [{id, button}] : [];
        });
        function refresh() {
            setItems(sources.filter(({button}) => button.style.display !== 'none').map(({id, button}) => ({
                id, disabled:button.disabled, label:Array.from(button.childNodes, n => n.textContent?.trim()).filter(Boolean).join(' '),
            })));
        }
        const observer = new MutationObserver(refresh);
        for (const {button} of sources) observer.observe(button, {
            attributes:true, attributeFilter:['style','disabled'], childList:true, characterData:true, subtree:true,
        });
        refresh();
        const visibility = new MutationObserver(() => {
            if (modal.style.display === 'none') setOpen(false);
        });
        visibility.observe(modal,{attributes:true,attributeFilter:['style']});
        return () => {observer.disconnect(); visibility.disconnect();};
    }, []);

    useEffect(() => {
        if (!open) return;
        function outside(event: MouseEvent) {
            const target = event.target;
            if (target instanceof Node && !trigger.current?.contains(target) && !menu.current?.contains(target)) setOpen(false);
        }
        document.addEventListener('click', outside, true);
        return () => document.removeEventListener('click', outside, true);
    }, [open]);

    return <>
        <button ref={trigger} type="button" id="op_m_more" className="btn btn-secondary op-m-only"
            hidden={!items.length} aria-controls="op_m_menu" aria-expanded={open && !!items.length}
            data-i18n-title="label_more_actions" title="Plus d'actions" onClick={() => setOpen(value => !value)}>⋯</button>
        <div ref={menu} id="op_m_menu" className="op-m-menu" hidden={!open || !items.length}>
            {items.map(({id, label, disabled}) => <button type="button" key={id} disabled={disabled}
                className={'op-m-menu-item' + (id === 'op_undo_last_btn' ? ' is-danger' : '')}
                onClick={event => {event.stopPropagation(); form[commands[id]]();}}>{label}</button>)}
        </div>
    </>;
}
