import {IconText} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
import {useEffect, useState, useSyncExternalStore} from 'react';
import type {App} from '../app';
import {permissiveMatch} from '../common/format';
import {noticeAction, noticeSummary} from './actions';
import {notificationFeed, type NotificationData} from './feed';
import {NoticeList, type NoticeCardData} from './NoticeList';
import {NotificationMenu} from './NotificationMenu';
import {noticePresentation, type Grouping} from './presentation';

type Actions = Pick<App, 'loadNotifications' | 'markAllNotifsRead' | 'archiveAllNotifs' | 'clearConfirmedArchives' |
    'handleNotifClick' | 'handleNotifAction' | 'archiveNotif' | 'unarchiveNotif' | '_deleteConfirmedNotice'>;
type Locale = Pick<typeof window.i18n, 'lang' | 't' | 'tp'>;

export function NotificationCenter({app, locale}:{app:App; locale:Locale}) {
    const data = useSyncExternalStore(notificationFeed.subscribe, notificationFeed.snapshot);
    return <NotificationPanel app={app} locale={locale} data={data}
        aiReady={app.config?.enable_ai === 'true' && !!app.config?.ollama_model}/>;
}

export function NotificationPanel({app, locale, data, aiReady}:{app:Actions; locale:Locale; data:NotificationData; aiReady:boolean}) {
    const [archived, setArchived] = useState(false);
    const [grouping, setGrouping] = useState<Grouping>('date');
    const [search, setSearch] = useState('');
    const [collapsed, setCollapsed] = useState(new Set<string>());
    const [confirmClear, setConfirmClear] = useState(false);
    useEffect(() => {
        if (!confirmClear) return;
        const timer = window.setTimeout(() => setConfirmClear(false),3500);
        return () => window.clearTimeout(timer);
    }, [confirmClear]);
    const t = (key:string) => locale.t(key);
    const unread = data.active.filter(n => !n.is_read).length;
    const badge = unread + data.transfers.length;
    const query = search.trim().toLowerCase();
    const notices = (archived ? data.archived : data.active).filter(n => {
        if (!query) return true;
        const translated = noticePresentation._translateNotification(n);
        return permissiveMatch([translated.title, translated.content, n.type, n.title, n.content], query);
    });
    const lang = locale.lang || 'fr';
    const groups = noticePresentation._groupNotifications(notices, grouping).map(group => ({
        ...group, collapsed:collapsed.has(group.key),
        items:group.items.map((n):NoticeCardData => {
            const translated = noticePresentation._translateNotification(n);
            const date = noticePresentation._parseNotifDate(n.created_at);
            const archivedDate = archived && n.archived_at && noticePresentation._parseNotifDate(n.archived_at)
                .toLocaleDateString(lang,{month:'short',day:'numeric'});
            return {id:n.id, title:translated.title, content:noticeSummary(translated.content || ''), unread:!archived && !n.is_read,
                date:date.toLocaleString(lang,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}),
                archivedDate:archivedDate ? locale.tp('notif_archived_on',{date:archivedDate}) : '', action:noticeAction(n,aiReady)};
        }),
    }));
    function toggleGroup(key:string) {
        setCollapsed(previous => {
            const next = new Set(previous);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }
    return <NotificationMenu refresh={() => app.loadNotifications()} closeLabel={t('btn_close')} unread={badge}>
        <div className="notif-menu-header">
            <div className="notif-header-top">
                <div className="notif-tabs">
                    <button id="notifTabActive" className={'notif-tab-btn'+(archived ? '' : ' active')} onClick={() => setArchived(false)}>
                        <LineIcon name="tray"/> <span>{t('notif_tab_active')}</span> <span id="notifActiveUnreadBadge" className="notif-tab-badge" style={{display:badge ? 'inline-block' : 'none'}}>{badge}</span>
                    </button>
                    <button id="notifTabArchived" className={'notif-tab-btn'+(archived ? ' active' : '')} onClick={() => setArchived(true)}>
                        <LineIcon name="folder-simple"/> <span>{t('notif_tab_archived')}</span> <span id="notifArchivedBadge" className="notif-tab-badge" style={{display:data.archived.length ? 'inline-block' : 'none'}}>{data.archived.length}</span>
                    </button>
                </div>
                <div id="notifActiveActions" className="notif-header-actions" style={{display:archived ? 'none' : 'flex'}}>
                    <a id="markAllNotifsReadBtn" href="#" className="notif-action-btn" style={{display:unread ? 'inline-flex' : 'none'}}
                        title={t('notif_btn_mark_all_read')} onClick={e => {e.preventDefault(); app.markAllNotifsRead();}}>
                        <span>✓</span> <span>{t('notif_btn_mark_all_read')}</span>
                    </a>
                    <a id="archiveAllNotifsBtn" href="#" className="notif-action-btn" style={{display:data.active.length ? 'inline-flex' : 'none'}}
                        title={t('notif_btn_archive_all')} onClick={e => {e.preventDefault(); app.archiveAllNotifs();}}>
                        <span><LineIcon name="package"/></span> <span>{t('notif_btn_archive_all')}</span>
                    </a>
                </div>
                <div id="notifArchivedActions" className="notif-header-actions" style={{display:archived ? 'flex' : 'none'}}>
                    <a id="clearArchivesBtn" href="#" className="notif-action-btn btn-danger" title={t('notif_btn_clear_archives')}
                        style={{display:data.archived.length ? 'inline-flex' : 'none', ...(confirmClear && {color:'var(--danger)',fontWeight:700})}}
                        onClick={e => {e.preventDefault(); if (confirmClear) app.clearConfirmedArchives(); setConfirmClear(!confirmClear);}}>
                        {confirmClear ? t('notif_btn_clear_archives_confirm') : <><span><LineIcon name="trash"/></span> <span>{t('notif_btn_clear_archives')}</span></>}
                    </a>
                </div>
            </div>
            <div className="notif-toolbar">
                <div className="notif-search-box"><span className="notif-search-icon"><LineIcon name="magnifying-glass"/></span>
                    <input id="notifSearchInput" className="notif-search-input" placeholder={t('notif_search_placeholder')} value={search} onChange={e => setSearch(e.currentTarget.value)}/>
                </div>
                <button id="notifGroupToggleBtn" className="notif-group-toggle" title={t('notif_group_by')} onClick={() => setGrouping(grouping === 'date' ? 'type' : 'date')}>
                    <span id="notifGroupIcon"><IconText text={grouping === 'date' ? '📅' : '🏷️'}/></span> <span id="notifGroupLabel">{t('notif_group_'+grouping)}</span>
                </button>
            </div>
        </div>
        <div id="notifListContainer" style={{maxHeight:420, overflowY:'auto',display:'flex',flexDirection:'column'}}>
            <NoticeList groups={groups} transfers={!archived && (!query || 'virement inter-profils transfer'.includes(query)) ? data.transfers : []}
                archived={archived} lang={lang} t={t} group={toggleGroup} read={id => app.handleNotifClick(id)} act={id => app.handleNotifAction(id)}
                archive={id => app.archiveNotif(id)} restore={id => app.unarchiveNotif(id)} remove={id => app._deleteConfirmedNotice(id)}
                details={() => window.FormView?.openPendingModal()} transfer={(id,choice) => window.FormView?.validatePendingTransfer(id,choice)}/>
        </div>
    </NotificationMenu>;
}
