import {LineIcon} from '../layout/LineIcon';
import {translateUi} from '../locale/translateUi';
import {useEffect, type ReactNode} from 'react';
import {useDismissibleMenu} from '../layout/useDismissibleMenu';
import {notificationMenuEvent} from './menuRequest';

export function NotificationMenu({children, refresh, closeLabel, unread = 0}: {children:ReactNode; refresh():void; closeLabel:string; unread?:number}) {
    const {open, setOpen, wrapper, trigger} = useDismissibleMenu();
    useEffect(() => {
        const requested = (event:Event) => setOpen((event as CustomEvent<boolean>).detail);
        document.addEventListener(notificationMenuEvent, requested);
        return () => document.removeEventListener(notificationMenuEvent, requested);
    }, [setOpen]);
    return <>
        <div id="notifBackdrop" className={open ? 'notif-backdrop active' : 'notif-backdrop'} onClick={() => setOpen(false)}></div>
        <div ref={wrapper} className="notifications-dropdown" style={{position: 'relative', display: 'inline-block'}}>
            <button ref={trigger} aria-expanded={open} aria-controls="notifMenu" onClick={event => {
                event.stopPropagation();
                if (open) setOpen(false);
                else { setOpen(true); refresh(); }
            }} id="notifBellBtn" data-i18n-title="notif_title_notifications" title={translateUi("notif_title_notifications", "Notifications")} style={{fontSize: '16px', lineHeight: '1', position: 'relative'}}>
                <LineIcon name="bell" size={17} />
                <span id="notifCountBadge" style={{display: unread ? 'inline-flex' : 'none', position: 'absolute', top: '-4px', right: '-4px', background: 'var(--accent)', color: 'white', fontSize: '8.5px', fontWeight: '700', padding: '2px 4.5px', borderRadius: '50%', lineHeight: '1'}}>{unread > 99 ? '99+' : unread}</span>
            </button>
            <div id="notifMenu" className={open ? "active" : undefined} role="dialog" aria-modal={open ? true : undefined} aria-label={translateUi("notif_title_notifications", "Notifications")} style={{display: open ? 'block' : 'none', position: 'absolute', top: '100%', right: '0', marginTop: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px', boxShadow: 'var(--shadow-lg)', zIndex: '10000', width: 'min(510px, calc(100vw - 24px))', overflow: 'hidden', fontSize: '13px', color: 'var(--text-main)'}}>
                <div className="notif-mobile-titlebar">
                    <div className="notif-mobile-title">
                        <LineIcon name="bell" />
                        <span data-i18n="notif_title_notifications">{translateUi("notif_title_notifications", "Notifications")}</span>
                    </div>
                    <button type="button" className="notif-mobile-close-btn" aria-label={closeLabel} onClick={() => setOpen(false)}>✕</button>
                </div>
                {children}
            </div>
        </div>
    </>;
}
