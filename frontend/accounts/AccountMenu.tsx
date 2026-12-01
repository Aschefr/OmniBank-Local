import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { accountColors } from './AccountDialog';
import { AccountIcon, type AccountItem, type AccountsProps } from './AccountsScreen';

export interface AccountMenuActions {
    trigger: HTMLButtonElement;
    id: number;
    close: (restoreFocus?: boolean) => void;
    main: () => void;
    interest: () => void;
    color: (color: string) => void;
    toggle: () => void;
    remove: () => void;
}
export function AccountMenu({ a, screen: p, actions }: { a: AccountItem; screen: AccountsProps; actions: AccountMenuActions }) {
    const phone = window.matchMedia('(max-width: 768px)').matches;
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = ref.current!;
        if (!phone) {
            const box = actions.trigger.getBoundingClientRect();
            el.style.left = Math.max(8, Math.min(box.right - el.offsetWidth, innerWidth - el.offsetWidth - 8)) + 'px';
            el.style.top = (box.bottom + 4 + el.offsetHeight > innerHeight - 8 ? Math.max(8, box.top - el.offsetHeight - 4) : box.bottom + 4) + 'px';
        }
        el.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    }, [actions.trigger, phone]);
    const item = (icon: string, key: string, run: () => void, danger = false) =>
        <button type="button" role="menuitem" className={'acc-menu-item' + (danger ? ' is-danger' : '')} onClick={() => { actions.close(); run(); }}>
            <AccountIcon name={icon} /><span>{p.t(key)}</span></button>;
    const menu = <div ref={ref} role="menu" aria-label={a.name} className={'acc-menu ' + (phone ? 'acc-sheet' : 'acc-dropdown')}>
        {phone && <><div className="acc-sheet-grab" /><div className="acc-sheet-head"><div className="acc-name">{a.name}</div><div className="acc-sub">{a.type} · {a.sourceText}</div></div></>}
        {phone && a.source === 'online' && item('zap', 'bank_sync_run_background_btn', p.sync)}
        {(phone || a.source === 'online') && item('download', 'btn_import_statement', () => p.importFile(a.id))}
        {phone && item('list', 'acc_view_history', () => p.transactions(a.id))}
        {phone && item('pencil', 'tooltip_edit', () => p.edit(a.id))}
        {a.id === p.mainId ? <div className="acc-menu-item is-static"><AccountIcon name="star" /><span>{p.t('acc_main_account')}</span></div> : item('star', 'acc_set_main', actions.main)}
        {a.group === 'savings' && Number(a.interest_rate) > 0 && item('gift', 'acc_btn_record_interest', actions.interest)}
        <div className="acc-menu-item is-static"><AccountIcon name="palette" /><span>{p.t('acc_th_color')}</span></div>
        <div className="acc-menu-colors">{accountColors.map(c => <button key={c} type="button" className={'acc-menu-color' + (c === (a.color || accountColors[0]) ? ' selected' : '')}
            style={{ '--swatch': c } as CSSProperties} title={c} aria-label={p.t('acc_th_color') + ' ' + c}
            onClick={() => { actions.close(); actions.color(c); }} />)}</div>
        <div className="acc-menu-sep" role="separator" />
        {item(a.is_closed ? 'unlock' : 'lock', a.is_closed ? 'acc_menu_reopen' : 'acc_menu_close', actions.toggle)}
        {item('trash', 'acc_menu_delete', actions.remove, true)}
    </div>;
    return createPortal(phone ? <div className="acc-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) actions.close(true); }}>{menu}</div> : menu, document.body);
}
