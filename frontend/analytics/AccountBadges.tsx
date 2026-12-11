export function AccountBadges({accounts, selectedAccounts, allLabel, toggle}: {
    accounts: {id:number; name:string; color?:string}[]; selectedAccounts:number[] | null;
    allLabel:string; toggle(id:number | null):void;
}) {
    if (accounts.length <= 1) return null;
    const choices = [{ id: null, name: allLabel, color: 'var(--accent)' }, ...accounts];
    return choices.map(acc => {
        const all = acc.id === null;
        const color = acc.color || '#3366ff';
        const active = !selectedAccounts || (!all && selectedAccounts.includes(acc.id));
        return <button key={acc.id ?? 'all'} className={'account-badge' + (all ? ' account-badge-all' : '')} aria-pressed={active} onClick={() => toggle(acc.id)}
            style={{ cursor: 'pointer', fontSize: 12, padding: '4px 12px', background: active ? (all ? color : color + '20') : 'var(--bg-surface)',
                color: active ? (all ? '#fff' : color) : 'var(--text-muted)', border: '1px solid ' + (active ? (all ? color : color + '60') : 'var(--border-color)'), opacity: active || all ? 1 : 0.5 }}>{acc.name}</button>;
    });
}
