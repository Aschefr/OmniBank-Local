import {useDismissibleMenu} from '../layout/useDismissibleMenu';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export interface Session { id: number; title: string; role: string }
export interface SidebarState {
    groups: { key: string; title: string; items: Session[] }[];
    activeSessionId: number | null;
    deletingSessionId: number | null;
    renamingSessionId: number | null;
    deletingGroupKey: string | null;
}
export interface SessionActions {
    selectSession(id: number): void;
    startRenameSession(id: number): void;
    saveSessionRename(id: number): void;
    cancelRenameSession(): void;
    regenerateSessionTitle(id:number):void;
    deleteSession(id:number):void;
    confirmDeleteSession(id: number): void;
    cancelDeleteSession(): void;
    startDeleteGroup(key: string): void;
    confirmDeleteGroup(key: string): void;
    cancelDeleteGroup(): void;
}
type SidebarProps = { selectSession(id:number):void; actions: SessionActions; state: SidebarState; t: (key: string) => string };

interface MenuProps {
    menuOpen:boolean; toggleMenu():void; closeMenu():void;
    wrapper:RefObject<HTMLDivElement|null>; trigger:RefObject<HTMLButtonElement|null>;
}
function SessionRow({actions,state,t,selectSession,session,menuOpen,toggleMenu,closeMenu,wrapper,trigger}:SidebarProps & MenuProps & {session:Session}) {
    const { id, title, role } = session;
    const editing = state.renamingSessionId === id;
    const deleting = state.deletingSessionId === id;
    const [dropup,setDropup] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (editing) { input.current?.focus(); input.current?.select(); }
    }, [editing]);
    useLayoutEffect(() => {
        if (!menuOpen || !menu.current) { setDropup(false); return; }
        const bottom = menu.current.getBoundingClientRect().bottom;
        const sidebar = menu.current.closest('.chat-sidebar-list');
        setDropup(bottom > Math.min(innerHeight - 20, sidebar?.getBoundingClientRect().bottom ?? innerHeight));
    }, [menuOpen]);
    const emoji = <span style={{ fontSize: 14, flexShrink: 0, lineHeight: 1.2 }}>{role === 'simulator' ? '📐' : role === 'alerts' ? '⚠️' : '💬'}</span>;
    if (editing) return <div className="chat-session-item editing active">{emoji}<div className="chat-session-rename-form">
        <input ref={input} id={'rename-input-' + id} className="chat-session-rename-input" defaultValue={title} maxLength={60}
            onKeyDown={event => {
                if (event.key === 'Enter') { event.preventDefault(); actions.saveSessionRename(id); }
                if (event.key === 'Escape') { event.preventDefault(); actions.cancelRenameSession(); }
            }} />
        <div className="chat-session-rename-actions">
            <button className="chat-session-btn chat-session-btn-save" title={t('chat_rename_save')} onClick={() => actions.saveSessionRename(id)}>✔️</button>
            <button className="chat-session-btn chat-session-btn-cancel" title={t('chat_rename_cancel')} onClick={() => actions.cancelRenameSession()}>✕</button>
        </div>
    </div></div>;
    return <div ref={menuOpen ? wrapper : undefined} className={['chat-session-item', state.activeSessionId === id && 'active', deleting && 'deleting'].filter(Boolean).join(' ')}
        title={title} onClick={() => {closeMenu();selectSession(id);}} onDoubleClick={() => actions.startRenameSession(id)}>
        {emoji}<span className="chat-session-title" id={'session-title-container-' + id}><span className="chat-session-title-inner" id={'session-title-text-' + id}>{title}</span></span>
        {deleting ? <div className="chat-session-inline-confirm" onClick={e => e.stopPropagation()}>
            <button className="chat-session-btn" title={t('chat_confirm_delete')} style={{ color: '#ef4444', fontWeight: 'bold' }} onClick={() => actions.confirmDeleteSession(id)}>✔️</button>
            <button className="chat-session-btn" title={t('chat_cancel')} onClick={() => actions.cancelDeleteSession()}>❌</button>
        </div> : <button className={'chat-session-more-btn' + (menuOpen ? ' active' : '')} id={'session-more-btn-' + id}
            ref={menuOpen ? trigger : undefined} aria-expanded={menuOpen} onClick={event => {event.preventDefault();event.stopPropagation();toggleMenu();}} title={t('chat_session_menu_title')} aria-label={t('chat_session_menu_title')}>⋮</button>}
        {menuOpen && !deleting && <div ref={menu} className={'chat-session-dropdown'+(dropup ? ' dropup' : '')} id={'session-dropdown-' + id} onClick={e => e.stopPropagation()}>
            {(['regenerateSessionTitle', 'startRenameSession', 'deleteSession'] as const).map((action, index) =>
                <Fragment key={action}>{index === 2 && <div className="chat-session-dropdown-divider" />}
                    <button className={'chat-session-dropdown-item' + (index === 2 ? ' danger' : '')} onClick={() => {closeMenu();actions[action](id);}}>
                        <span className="chat-session-dropdown-icon">{['🪄', '✏️', '🗑️'][index]}</span>
                        <span className="chat-session-dropdown-label">{t(['chat_session_regen_title', 'chat_session_rename', 'chat_session_delete'][index])}</span>
                    </button>
                </Fragment>)}
        </div>}
    </div>;
}

export function ChatSidebar(props: SidebarProps) {
    const { state, actions, t } = props;
    const {open,setOpen,wrapper,trigger} = useDismissibleMenu<number>();
    useEffect(() => {setOpen(false);},[state.activeSessionId,setOpen]);
    useEffect(() => {
        if (open !== false && !state.groups.some(group => group.items.some(item => item.id === open))) setOpen(false);
    },[state.groups,open,setOpen]);
    if (!state.groups.length) return <div className="chat-sidebar-loading">{t('chat_no_sessions')}</div>;
    return state.groups.map(group => <Fragment key={group.key}>
        {state.deletingGroupKey === group.key ? <div className="chat-sidebar-group-header confirming">
            <span className="chat-group-confirm-label">{t('chat_group_delete_confirm')} ({group.items.length}) ?</span>
            <div className="chat-group-confirm-actions">
                <button className="chat-group-btn-confirm" title={t('chat_confirm_delete')} onClick={() => actions.confirmDeleteGroup(group.key)}>✔️</button>
                <button className="chat-group-btn-cancel" title={t('chat_cancel')} onClick={() => actions.cancelDeleteGroup()}>❌</button>
            </div>
        </div> : <div className="chat-sidebar-group-header"><span>{group.title}</span>
            <button className="chat-group-delete-btn" title={t('chat_group_delete_tooltip')} onClick={() => actions.startDeleteGroup(group.key)}>🗑️</button>
        </div>}
        {group.items.map(session => <SessionRow key={session.id} {...props} session={session}
            menuOpen={open === session.id} toggleMenu={() => setOpen(open === session.id ? false : session.id)}
            closeMenu={() => setOpen(false)} wrapper={wrapper} trigger={trigger}/>)}
    </Fragment>);
}
