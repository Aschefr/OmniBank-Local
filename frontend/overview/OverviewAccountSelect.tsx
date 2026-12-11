import {EmojiIcon} from '../layout/IconText';
import { useEffect, useRef, useState } from 'react';
import {LineIcon} from '../layout/LineIcon';
type Account = NonNullable<Window['app']['accounts']>[number];
export interface OverviewAccounts { accounts: Account[]; selected: string }
const sections = [
    { id: 'checking', icon: '💳', key: 'acc_section_checking' },
    { id: 'savings', icon: '📈', key: 'acc_section_savings' },
    { id: 'loans', icon: '🏷️', key: 'acc_section_loans' },
] as const;
function section(type: string) {
    if (/prêt|pret|emprunt|loan|crédit|credit/i.test(type)) return 'loans';
    if (/livret|saving|epargne|épargne|pea|assurance|per|titres/i.test(type)) return 'savings';
    return 'checking';
}
function Dot({ color }: { color?: string }) { return <span className="overview-acc-color-dot" style={{ backgroundColor: color || 'var(--accent)' }} />; }
function Option({ account, label, selected, choose, money }: { account?: Account; label: string; selected: boolean; choose(): void; money(n: number): string }) {
    return <div className={'overview-acc-item' + (selected ? ' selected' : '')} role="option" aria-selected={selected} tabIndex={0}
        onClick={choose} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } }}>
        <div className="overview-acc-item-left">{account ? <Dot color={account.color} /> : <span className="overview-acc-item-icon"><LineIcon name="bank" /></span>}
            <span className="overview-acc-item-name">{label}</span></div>
        <div className="overview-acc-item-right">{account && <span className="overview-acc-item-balance privacy-blur">{money(account.balance)}</span>}
            {selected && <span className="overview-acc-item-check">✓</span>}</div>
    </div>;
}
export function OverviewAccountSelect({ model, t, money, choose }: { model?: OverviewAccounts; t(key: string): string; money(n: number): string; choose(id: string): void }) {
    const [open, setOpen] = useState(false);
    const [selectedId, setSelectedId] = useState(model?.selected ?? '');
    useEffect(() => { setSelectedId(model?.selected ?? ''); }, [model?.selected]);
    const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
    const accounts = (model?.accounts || []).filter(a => !a.is_closed);
    const selected = accounts.find(a => String(a.id) === selectedId);
    const all = t('overview_filter_all_accounts');
    useEffect(() => {
        if (!open) return;
        function outside(event: MouseEvent) { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); }
        document.addEventListener('click', outside);
        return () => document.removeEventListener('click', outside);
    }, [open]);
    function select(id: string) { setSelectedId(id); setOpen(false); trigger.current?.focus(); choose(id); }
    return <div id="ovAccountSelect" ref={root} className={'overview-acc-dropdown' + (open ? ' open' : '')}
        onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); trigger.current?.focus(); } }}>
        <button type="button" ref={trigger} className="overview-acc-trigger" onClick={() => setOpen(value => !value)}
            aria-haspopup="listbox" aria-controls="ovAccountMenu" aria-expanded={open}>
            <span className="overview-acc-icon" id="ovAccountTriggerIcon">{selected ? <Dot color={selected.color} /> : <LineIcon name="bank" />}</span>
            <span className="overview-acc-label" id="ovAccountTriggerLabel">{selected ? <>{selected.name} (<span className="privacy-blur">{money(selected.balance)}</span>)</> : all}</span>
            <span className="overview-acc-chevron">▼</span></button>
        <div className="overview-acc-menu" id="ovAccountMenu" role="listbox" style={{ display: open ? 'block' : 'none' }}>
            <Option label={all} selected={!selectedId} choose={() => select('')} money={money} /><div className="overview-acc-divider" />
            {sections.map(group => {
                const members = accounts.filter(a => section(a.type || '') === group.id);
                return members.length > 0 && <div key={group.id} className="overview-acc-group"><div className="overview-acc-group-header">
                    <span className="overview-acc-group-icon"><EmojiIcon emoji={group.icon}/></span> <span>{t(group.key)}</span></div>
                    <div className="overview-acc-group-items">{members.map(a => <Option key={a.id} account={a} label={a.name}
                        selected={a === selected} choose={() => select(String(a.id))} money={money} />)}</div></div>;
            })}
        </div></div>;
}
