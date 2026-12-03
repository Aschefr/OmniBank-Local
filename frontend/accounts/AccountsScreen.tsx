import { Fragment, useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { AccountMenu, type AccountMenuActions } from './AccountMenu';
import { AccountDialog, type AccountDialogProps } from './AccountDialog';
import { ConnectionList, SyncButton, type ConnectionsProps } from '../banking/BankSyncScreen';

export interface AccountItem {
    id: number; name: string; type: string; color?: string; is_closed: boolean;
    initial_balance: number; currency?: string; interest_rate?: number; monthly_payment?: number;
    balance: number; group: 'checking' | 'savings' | 'loans'; estimatedInterest: number;
    source: 'online' | 'file' | 'manual'; sourceText: string;
}
export interface AccountsProps {
    connections?: ConnectionsProps;
    accountActions: AccountMenuActions;
    dialog?: AccountDialogProps;
    accounts: AccountItem[];
    mainId: number | null;
    base: string;
    hasConnections: boolean;
    t: (key: string) => string;
    money: (v: number, currency: string) => string;
    rate: (v: number) => string;
    add: () => void;
    sync: () => void;
    importFile: (id?: number) => void;
    link: () => void;
    transactions: (id: number) => void;
    edit: (id: number) => void;
}

export function AccountIcon({ name, size = 15 }: { name: string; size?: number }) {
    return <svg className="acc-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><use href={'/static/img/account-icons.svg#' + name} /></svg>;
}

const groups = [
    ['checking', 'acc_section_checking', 'acc_total_available'],
    ['savings', 'acc_section_savings', 'acc_total_saved'],
    ['loans', 'acc_section_loans', 'acc_total_crd'],
] as const;

function AccountRow({ account: a, screen, expanded, toggle }: { account: AccountItem; screen: AccountsProps; expanded: boolean; toggle: (trigger: HTMLButtonElement) => void }) {
    const { t, money, rate } = screen;
    const currency = a.currency || 'EUR';
    const parts: ReactNode[] = [a.type];
    if (currency !== screen.base) parts.push(currency);
    if (a.group === 'savings' && a.interest_rate && a.interest_rate > 0) {
        parts.push(rate(a.interest_rate), <>{t('acc_estimated_interest')} : <b className="acc-pos privacy-blur">+{money(a.estimatedInterest, currency)}</b></>);
    }
    if (a.group === 'loans') {
        const payment = a.monthly_payment || 0;
        const annualRate = a.interest_rate || 0;
        if (annualRate > 0) parts.push(rate(annualRate));
        if (payment > 0) {
            const interest = annualRate > 0 ? Math.round(Math.abs(a.balance) * (annualRate / 100) / 12 * 100) / 100 : 0;
            const capital = Math.round(Math.max(0, payment - interest) * 100) / 100;
            parts.push(<>{t('acc_monthly_payment_label')} <b className="privacy-blur">{money(payment, currency)}</b> <span className="acc-nowrap">(<span className="privacy-blur">{t('acc_capital_label')} {money(capital, currency)}</span> · <span className="privacy-blur">{t('acc_interest_label')} {money(interest, currency)}</span>)</span></>);
        }
    }
    const online = a.source === 'online';
    const actions = [
        { icon: online ? 'zap' : 'download', label: online ? 'acc_btn_sync_tooltip' : 'acc_btn_import_tooltip', click: () => online ? screen.sync() : screen.importFile(a.id) },
        { icon: 'list', label: 'acc_view_history', click: () => screen.transactions(a.id) },
        { icon: 'pencil', label: 'tooltip_edit', click: () => screen.edit(a.id) },
    ];
    return <tr className={'acc-row' + (a.is_closed ? ' is-closed' : '')} style={{ '--acc-color': a.color || '#3366ff' } as CSSProperties}>
        <td className="acc-col-name"><div className="acc-name-line"><span className="acc-name">{a.name}</span>
            {a.id === screen.mainId && <span className="acc-main-mark" title={t('acc_main_account')} aria-label={t('acc_main_account')}><AccountIcon name="star" size={12} /></span>}
            {a.is_closed && <span className="acc-closed-badge">{t('badge_closed')}</span>}</div>
            <div className="acc-sub">{parts.map((part, i) => <Fragment key={i}>{i > 0 && ' · '}{part}</Fragment>)}<span className="acc-src-inline"> · {a.sourceText}</span></div>
        </td>
        <td className="acc-col-src"><span className={'acc-src acc-src-' + a.source} title={a.sourceText}><AccountIcon name={online ? 'link' : a.source === 'file' ? 'file' : 'hand'} size={13} /><span>{a.sourceText}</span></span></td>
        <td className="acc-col-num acc-init"><span className="privacy-blur">{money(a.initial_balance, currency)}</span></td>
        <td className={'acc-col-num acc-cur' + (a.balance < 0 ? ' acc-neg' : '')}><span className="privacy-blur">{money(a.balance, currency)}</span></td>
        <td className="acc-col-act"><div className="acc-act-wrap">{actions.map(item =>
            <button key={item.icon} type="button" className="acc-ib acc-desk" title={t(item.label)} aria-label={t(item.label)} onClick={item.click}><AccountIcon name={item.icon} /></button>)}
            <button type="button" className={'acc-ib acc-more-btn' + (expanded ? ' is-open' : '')} aria-haspopup="menu" aria-expanded={expanded} title={t('acc_more_actions')} aria-label={t('acc_more_actions')} onClick={e => toggle(e.currentTarget)}><AccountIcon name="dots" size={16} /></button>
        </div></td>
    </tr>;
}

export function AccountsScreen(p: AccountsProps) {
    const { t } = p;
    const [menu, setMenu] = useState<{id:number; trigger:HTMLButtonElement} | null>(null);
    const menuAccount = p.accounts.find(a => a.id === menu?.id);
    const close = useCallback((restoreFocus = false) => {
        setMenu(null);
        if (restoreFocus) menu?.trigger.focus({preventScroll:true});
    }, [menu]);
    useEffect(() => {
        if (menu && (!menuAccount || p.dialog)) close();
    }, [menu, menuAccount, p.dialog, close]);
    return <>
        <div className="view-header-bar acc-head"><div className="view-header-title-group"><h2 className="view-header-title">🏦 <span>{t('acc_header_title')}</span></h2>
            <button className="btn btn-primary acc-new-icon-btn" title={t('acc_new_account')} aria-label={t('acc_new_account')} onClick={p.add}><AccountIcon name="plus" size={18} /></button></div>
            <div className="acc-head-actions">
                <SyncButton t={t} visible={p.hasConnections} run={p.sync} />
                <button className="btn btn-secondary acc-head-btn" onClick={() => p.importFile()}><AccountIcon name="download" /><span>{t('btn_import_statement')}</span></button>
                <button className="btn btn-primary acc-head-btn acc-new-btn" onClick={p.add}><AccountIcon name="plus" /><span>{t('acc_new_account')}</span></button>
            </div></div>
        <div className="acc-sync-zone"><div className="acc-sync-row"><span id="bankSyncVaultPill" className="bank-sync-vault-wrapper" /><div id="bankSyncAutoSyncCompact" className="bank-sync-auto-sync-widget" style={{ display: 'none' }} /></div><div id="bankPendingSyncBox" style={{ display: 'none' }} /></div>
        <div className="accounts-table-card acc-list-card"><table className="acc-t"><thead><tr>
            {['name', 'feed', 'initial_balance', 'current_balance', 'actions'].map((key, i) => <th key={key} className={'acc-col-' + ['name','src','num','num','act'][i]}><span className={i === 4 ? 'acc-sr' : undefined}>{t('acc_th_' + key)}</span></th>)}
        </tr></thead><tbody id="accountsBody">
            {!p.accounts.length && <tr className="acc-empty-tr"><td colSpan={5}><div className="acc-empty"><span>{t('no_accounts')}</span>
                <button className="btn btn-primary acc-head-btn" onClick={p.add}><AccountIcon name="plus" /><span>{t('acc_new_account')}</span></button></div></td></tr>}
            {groups.map(([group, title, label]) => {
                const rows = p.accounts.filter(a => a.group === group);
                if (!rows.length) return null;
                const totals: Record<string, number> = {};
                for (const a of rows) {
                    const currency = a.currency || 'EUR';
                    if (!a.is_closed) totals[currency] = (totals[currency] || 0) + a.balance;
                }
                if (!Object.keys(totals).length) totals[p.base] = 0;
                const currencies = Object.keys(totals).sort((a,b) => a === p.base ? -1 : b === p.base ? 1 : a.localeCompare(b));
                return <Fragment key={group}><tr className="acc-group-tr"><td colSpan={5}><div className="acc-group-row">
                    <span className="acc-group-title">{t(title)} <span className="acc-group-count">{rows.length}</span></span>
                    <span className="acc-group-total"><span className="acc-group-label">{t(label)}</span> {currencies.map((c,i) => {
                        const total = Math.round(totals[c] * 100) / 100;
                        return <Fragment key={c}>{i > 0 && <span className="acc-dot-sep">·</span>}<b className={'privacy-blur' + (total < 0 ? ' acc-neg' : '')}>{p.money(total,c)}</b></Fragment>;
                    })}</span></div></td></tr>{rows.map(a => <AccountRow key={a.id} account={a} screen={p} expanded={menu?.id === a.id}
                        toggle={trigger => menu?.id === a.id ? close(true) : setMenu({id:a.id, trigger})} />)}</Fragment>;
            })}
        </tbody></table></div>
        <div className="acc-conn-head"><h3 className="acc-sect-title">{t('acc_section_connections')}</h3>
            <button id="accLinkBankBtn" className="btn btn-secondary acc-head-btn" style={{ display: p.hasConnections ? 'inline-flex' : 'none' }} onClick={p.link}><AccountIcon name="plus" size={14} /><span>{t('bank_link_add_btn')}</span></button></div>
        <div id="bankConnectionsList">{p.connections && <ConnectionList {...p.connections} />}</div>
        {menu && menuAccount && !p.dialog && <AccountMenu a={menuAccount} screen={p} trigger={menu.trigger} close={close} />}
        {p.dialog && <AccountDialog key={p.dialog.mode + '-' + (p.dialog.account.id ?? 'new')} {...p.dialog} />}
    </>;
}
