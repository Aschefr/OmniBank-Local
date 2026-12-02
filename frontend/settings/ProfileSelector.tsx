import {useEffect, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import type {Profile} from './profiles';

interface Props {
    profiles: Profile[];
    activeId: string;
    translate(key: string, fallback: string): string;
    select(profile: Profile): void;
    edit(): void;
    create(): void;
    lock(): void;
}

export function ProfileSelector({profiles, activeId, translate, select, edit, create, lock}: Props) {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    const active = profiles.find(profile => profile.id === activeId) ?? profiles[0];
    useEffect(() => {
        if (!open) return;
        const dismiss = (event: MouseEvent) => {
            if (event.target instanceof Node && !trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener('click', dismiss);
        return () => document.removeEventListener('click', dismiss);
    }, [open]);

    const run = (action: () => void) => {
        setOpen(false);
        action();
    };
    return <>
        <button ref={trigger} id="profileBtn" className="profile-badge" title="Changer de profil" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span id="profileDot" className="profile-dot" style={{backgroundColor: active?.color || '#6366f1'}}/>
            <span id="profileName" className="profile-name">{(active ? (active.icon ? active.icon + ' ' : '') : '👤 ') + (active?.name || 'Mon Profil')}</span>
            <span className="profile-chevron">▾</span>
        </button>
        <div ref={menu} id="profileDropdown" className="profile-dropdown" style={{display: open ? 'block' : 'none'}}>
            {profiles.map(profile => {
                const current = profile.id === activeId;
                return <div key={profile.id} className={'profile-dropdown-item' + (current ? ' active' : '')} data-profile-id={profile.id}
                    style={{display:'flex', alignItems:'center', justifyContent:'space-between', gap:8}}
                    onClick={() => run(() => { if (!current) select(profile); })}>
                    <div style={{display:'flex', alignItems:'center', gap:8, overflow:'hidden'}}>
                        <span className="profile-dot" style={{backgroundColor:profile.color || '#6366f1'}}/>
                        <span style={{fontSize:13}}>{profile.icon || '👤'}</span>
                        <span style={{overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{profile.name}</span>
                        {current && <span style={{fontSize:10, opacity:0.6, marginLeft:4}}>✓</span>}
                    </div>
                    <div style={{display:'flex', alignItems:'center', gap:6, marginLeft:'auto', flexShrink:0}}>
                        {profile.has_pin && <span style={{fontSize:11, opacity:0.7}}>🔒</span>}
                        {current && <button className="profile-hdr-edit-btn" title="Éditer le profil"
                            style={{background:'var(--accent-subtle)', border:'1px solid var(--accent-border)', color:'var(--text-main)', fontSize:12, padding:'3px 6px', borderRadius:6, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', transition:'all 0.15s'}}
                            onClick={event => { event.stopPropagation(); run(edit); }}>✏️</button>}
                    </div>
                </div>;
            })}
            <div className="profile-dropdown-add" id="profileAddBtn" onClick={() => run(create)}>
                <span>➕</span><span data-i18n="profiles_create">{translate('profiles_create', 'Créer un profil')}</span>
            </div>
            {active?.has_pin && <div className="profile-dropdown-add" id="profileLockBtn" style={{borderTop:'1px solid var(--border-color)', color:'var(--text-muted)', marginTop:2}} onClick={() => run(lock)}>
                <span>🔒</span><span data-i18n="profiles_lock_session">{translate('profiles_lock_session', 'Verrouiller la session')}</span>
            </div>}
        </div>
    </>;
}

export function mountProfileSelector(host: HTMLElement, props: Props) {
    flushSync(() => containerRoot(host).render(<ProfileSelector {...props}/>));
}
