import {LineIcon} from '../layout/LineIcon';
import { useEffect, useState } from 'react';
import type { AccountItem } from './AccountsScreen';

type SidebarAccount = Pick<AccountItem, 'name' | 'balance' | 'currency' | 'interest_rate'> & {
    id?: number; is_closed?: boolean; is_loan?: boolean;
};
export interface SidebarAccountsProps {
    accounts: SidebarAccount[];
    stats: { liquid_net_worth?: number; loan_total?: number };
    initialMode: string | null;
    persist(mode: 'loans' | 'liquid'): void;
    t(key: string): string;
    money(amount: number, currency?: string): string;
}
export function SidebarAccounts({accounts, stats, initialMode, persist, t, money}: SidebarAccountsProps) {
    const [mode, setMode] = useState(initialMode);
    const open = accounts.filter(account => !account.is_closed);
    const hasLoans = open.some(account => account.is_loan);
    useEffect(() => {
        if (!hasLoans && mode === 'loans') {
            setMode('liquid');
            persist('liquid');
        }
    }, [hasLoans, mode, persist]);
    const loans = hasLoans && mode === 'loans';
    const shown = open.filter(account => Boolean(account.is_loan) === loans);
    const balance = (account: SidebarAccount) => loans ? Math.abs(account.balance || 0) : account.balance || 0;
    const total = (loans ? stats.loan_total : stats.liquid_net_worth) ?? shown.reduce((sum, account) => sum + balance(account), 0);
    function toggle() {
        const next = loans ? 'liquid' : 'loans';
        setMode(next);
        persist(next);
    }
    return <>
        <div className="sidebar-accounts-heading"><h3 id="sidebarAccountsTitle">
            <span id="sidebarAccountsIcon">{loans ? <LineIcon name="file-text"/> : <LineIcon name="bank"/>}</span> <span id="sidebarAccountsLabel">{t(loans ? 'sidebar_loans' : 'sidebar_accounts')}</span></h3>
            <div id="sidebarAccountsNav" style={{display:hasLoans ? 'flex' : 'none'}}>
                <button id="sidebarAccPrevBtn" className="btn btn-secondary btn-sm" onClick={toggle} title={t('sidebar_previous_panel')}><LineIcon name="caret-left"/></button>
                <span id="sidebarAccModeBadge">{loans ? '2/2' : hasLoans ? '1/2' : '1/1'}</span>
                <button id="sidebarAccNextBtn" className="btn btn-secondary btn-sm" onClick={toggle} title={t('sidebar_next_panel')}><LineIcon name="caret-right"/></button>
            </div></div>
        <div id="accountsList" className="accounts-list">{shown.map(account => <div className="account-item" key={account.id ?? account.name}>
            <span>{account.name}{loans && Boolean(account.interest_rate) && <> <span className="sidebar-account-rate">({account.interest_rate}%)</span></>}</span>
            <strong className="privacy-blur" style={loans ? {color:'var(--danger)'} : undefined}>{money(balance(account), account.currency || 'EUR')}</strong>
        </div>)}</div>
        <div className="sidebar-accounts-total"><span id="sidebarTotalLabel">{t(loans ? 'sidebar_total_loans' : 'sidebar_total_liquid')}</span>
            <strong id="valNetWorth" style={{color:loans || total < 0 ? 'var(--danger)' : 'var(--success)'}}>{money(total)}</strong></div>
    </>;
}
