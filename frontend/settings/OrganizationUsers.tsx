import {useEffect, useRef, useState} from 'react';
import {renderContainer} from '../containerRoot';

type User = {name: string};
interface SwitcherProps {
    current: string | null;
    load(): Promise<User[]>;
    select(name: string): void;
    lock(): void;
    lockLabel: string;
}

export function OrganizationSwitcher({current, load, select, lock, lockLabel}: SwitcherProps) {
    const [open, setOpen] = useState(false);
    const [users, setUsers] = useState<User[] | null>(null);
    const wrapper = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        void load().then(list => { if (!cancelled) setUsers(list); });
        function dismiss(event: MouseEvent) {
            if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false);
        }
        document.addEventListener('click', dismiss);
        return () => {
            cancelled = true;
            document.removeEventListener('click', dismiss);
            setUsers(null);
        };
    }, [open, load]);
    return <div ref={wrapper}>
        <button type="button" id="userSwitcherBtn" aria-expanded={open} onClick={() => setOpen(!open)} className="user-switcher-btn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={{flexShrink: '0'}}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" /></svg>
            <span id="currentUserLabel" className="user-switcher-name">{current || '—'}</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" style={{opacity: '0.5', flexShrink: '0'}}><path d="M7 10l5 5 5-5z" /></svg>
        </button>
        {open && users && <div id="userSwitcherMenu" className="user-switcher-menu">
            {users.map(({name}) => <button type="button" key={name} data-user={name}
                className={'user-switcher-item' + (current === name ? ' active' : '')}
                onClick={() => { setOpen(false); select(name); }}>
                {current === name ? <span className="user-item-dot"/> : <span style={{width: 8}}/>}
                <span>👤 {name}</span>
            </button>)}
            <button type="button" id="userSwitcherLockBtn" className="user-switcher-item user-switcher-lock"
                onClick={() => { setOpen(false); lock(); }}>
                <span style={{fontSize: 12}}>🔒</span><span data-i18n="user_switcher_lock">{lockLabel}</span>
            </button>
        </div>}
    </div>;
}

export function OrganizationBadges({users, select}: {users: User[]; select(name: string): void}) {
    const chosen = useRef(false);
    return <>{users.map(({name}) => <button type="button" className="user-picker-badge" key={name} data-user={name}
        onClick={() => {
            if (chosen.current) return;
            chosen.current = true;
            select(name);
        }}>
        <span className="user-picker-badge-avatar">👤</span>
        <span className="user-picker-badge-name">{name}</span>
    </button>)}</>;
}

export function renderOrganizationSwitcher(host: HTMLElement, props: SwitcherProps | null) {
    host.style.display = props ? 'block' : 'none';
    renderContainer(host, props && <OrganizationSwitcher {...props}/>);
}

export function renderOrganizationBadges(host: HTMLElement, users: User[], select: (name: string) => void) {
    renderContainer(host, <OrganizationBadges users={users} select={select}/>);
}
