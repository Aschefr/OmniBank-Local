import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { accountColors } from './AccountDialog';
import { AccountIcon, type AccountItem, type AccountsProps } from './AccountsScreen';

export interface AccountMenuActions {
    main(id: number): void;
    interest(account: AccountItem): void;
    color(id: number, color: string): void;
    toggle(id: number): void;
    remove(id: number): void;
}
export function AccountMenu({ a, screen: p, trigger, close }: {
    a: AccountItem; screen: AccountsProps; trigger: HTMLButtonElement; close(restoreFocus?: boolean): void;
}) {
    const actions = p.accountActions;
    const phone = window.matchMedia('(max-width: 768px)').matches;
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = ref.current!;
        if (!phone) {
            const box = trigger.getBoundingClientRect();
            el.style.left = Math.max(8, Math.min(box.right - el.offsetWidth, innerWidth - el.offsetWidth - 8)) + 'px';
            el.style.top = (box.bottom + 4 + el.offsetHeight > innerHeight - 8 ? Math.max(8, box.top - el.offsetHeight - 4) : box.bottom + 4) + 'px';
        }
        el.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    }, [trigger, phone]);
    useEffect(() => {
        function outside(event: Event) {
            if (event.target instanceof Node && !ref.current?.contains(event.target)) {
                if (event.type === 'click' && event.target instanceof Element && event.target.closest('.acc-more-btn')) return;
                close();
            }
        }
        function escape(event: KeyboardEvent) { if (event.key === 'Escape') close(true); }
        const resize = () => close();
        document.addEventListener('click', outside);
        document.addEventListener('scroll', outside, true);
        document.addEventListener('keydown', escape);
        window.addEventListener('resize', resize);
        return () => {
            document.removeEventListener('click', outside);
            document.removeEventListener('scroll', outside, true);
            document.removeEventListener('keydown', escape);
            window.removeEventListener('resize', resize);
        };
    }, [close]);
    const item = (icon: string, key: string, run: () => void, danger = false) =>
        <button type="button" role="menuitem" className={'acc-menu-item' + (danger ? ' is-danger' : '')} onClick={() => { close(); run(); }}>
            <AccountIcon name={icon} /><span>{p.t(key)}</span></button>;
    const menu = <div ref={ref} role="menu" aria-label={a.name} className={'acc-menu ' + (phone ? 'acc-sheet' : 'acc-dropdown')}>
        {phone && <><div className="acc-sheet-grab" /><div className="acc-sheet-head"><div className="acc-name">{a.name}</div><div className="acc-sub">{a.type} · {a.sourceText}</div></div></>}
        {phone && a.source === 'online' && item('zap', 'bank_sync_run_background_btn', p.sync)}
        {(phone || a.source === 'online') && item('download', 'btn_import_statement', () => p.importFile(a.id))}
        {phone && item('list', 'acc_view_history', () => p.transactions(a.id))}
        {phone && item('pencil', 'tooltip_edit', () => p.edit(a.id))}
        {a.id === p.mainId ? <div className="acc-menu-item is-static"><AccountIcon name="star" /><span>{p.t('acc_main_account')}</span></div> : item('star', 'acc_set_main', () => actions.main(a.id))}
        {a.group === 'savings' && Number(a.interest_rate) > 0 && item('gift', 'acc_btn_record_interest', () => actions.interest(a))}
        <div className="acc-menu-item is-static"><AccountIcon name="palette" /><span>{p.t('acc_th_color')}</span></div>
        <div className="acc-menu-colors">{accountColors.map(c => <button key={c} type="button" className={'acc-menu-color' + (c === (a.color || accountColors[0]) ? ' selected' : '')}
            style={{ '--swatch': c } as CSSProperties} title={c} aria-label={p.t('acc_th_color') + ' ' + c}
            onClick={() => { close(); actions.color(a.id,c); }} />)}</div>
        <div className="acc-menu-sep" role="separator" />
        {item(a.is_closed ? 'unlock' : 'lock', a.is_closed ? 'acc_menu_reopen' : 'acc_menu_close', () => actions.toggle(a.id))}
        {item('trash', 'acc_menu_delete', () => actions.remove(a.id), true)}
    </div>;
    return createPortal(phone ? <div className="acc-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) close(true); }}>{menu}</div> : menu, document.body);
}
