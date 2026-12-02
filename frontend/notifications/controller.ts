import {controllerMethods} from '../controllerMethods';
import {api} from '../common/api';
import {noticePresentation, noticeLink, type Notice, type Grouping} from './presentation';

type Tab = 'active' | 'archived';
interface PendingTransfer {amount:number; cross_profile_link_id:string; date_operation:string; from_account_name?:string; to_account_name?:string; origin_subject?:string}
interface Host {
    currentView:string; loadView(view:string):void;
    _cachedActiveNotifs:Notice[]; _cachedArchivedNotifs:Notice[]; _cachedPendingTransfers:PendingTransfer[];
    _notifDataMap:Record<number,Notice>; _collapsedNotifGroups:Set<string>; _knownNotifIds?:Set<number>;
    _notifTab:Tab; _notifGroupBy:Grouping; _notifSearchQuery:string;
    _notifInterval:number; _notifTimer:number | null; _fastPollingSafetyTimeout:number | null;
}

export const notifications = controllerMethods<Host & typeof noticePresentation>()({
    ...noticePresentation,

    _initNotifications() {
        const bellBtn = document.getElementById('notifBellBtn');
        const notifMenu = document.getElementById('notifMenu');
        if (!bellBtn || !notifMenu) return;

        this._notifTab = 'active'; // 'active' | 'archived'
        this._notifGroupBy = 'date'; // 'date' | 'type'
        this._notifSearchQuery = '';
        this._collapsedNotifGroups = new Set();
        this._cachedActiveNotifs = [];
        this._cachedArchivedNotifs = [];
        this._cachedPendingTransfers = [];

        bellBtn.onclick = (e) => {
            e.stopPropagation();
            if (notifMenu.style.display === 'none') {
                this.openNotificationsMenu();
            } else {
                this.closeNotificationsMenu();
            }
        };

        document.addEventListener('click', (e) => {
            if (e.target instanceof Node && !bellBtn.contains(e.target) && !notifMenu.contains(e.target)) {
                this.closeNotificationsMenu();
            }
        });

        // Load notifications initially
        this.loadNotifications();

        // Dynamic notification polling
        this._notifInterval = 15000; // Base: 15s (Zero F5 réactivité)
        this._notifTimer = null;
        this._startNotifPolling();

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                this.loadNotifications();
                this._startNotifPolling();
            }
        });
    },

    _startNotifPolling() {
        if (this._notifTimer) clearTimeout(this._notifTimer);

        const poll = async () => {
            if (document.hidden) {
                this._notifTimer = null;
                return;
            }
            await this.loadNotifications();
            this._notifTimer = window.setTimeout(poll, this._notifInterval);
        };
        this._notifTimer = window.setTimeout(poll, this._notifInterval);
    },

    setFastNotificationsPolling(active:boolean) {
        const newInterval = active ? 2500 : 15000;
        if (this._notifInterval !== newInterval) {
            this._notifInterval = newInterval;
            this._startNotifPolling();
        }
        // Auto-disable fast polling after a safety timeout (5 minutes) to avoid infinite polling if something goes wrong
        if (active) {
            if (this._fastPollingSafetyTimeout) clearTimeout(this._fastPollingSafetyTimeout);
            this._fastPollingSafetyTimeout = window.setTimeout(() => {
                this.setFastNotificationsPolling(false);
            }, 300000);
        } else {
            if (this._fastPollingSafetyTimeout) {
                clearTimeout(this._fastPollingSafetyTimeout);
                this._fastPollingSafetyTimeout = null;
            }
        }
    },

    switchNotifTab(tab:Tab) {
        this._notifTab = tab;
        const activeTabBtn = document.getElementById('notifTabActive');
        const archivedTabBtn = document.getElementById('notifTabArchived');
        const activeActions = document.getElementById('notifActiveActions');
        const archivedActions = document.getElementById('notifArchivedActions');

        if (activeTabBtn) activeTabBtn.classList.toggle('active', tab === 'active');
        if (archivedTabBtn) archivedTabBtn.classList.toggle('active', tab === 'archived');
        if (activeActions) activeActions.style.display = tab === 'active' ? 'flex' : 'none';
        if (archivedActions) archivedActions.style.display = tab === 'archived' ? 'flex' : 'none';

        this._renderNotificationList();
    },

    toggleNotifGroupBy() {
        this._notifGroupBy = this._notifGroupBy === 'date' ? 'type' : 'date';
        const icon = document.getElementById('notifGroupIcon');
        const label = document.getElementById('notifGroupLabel');
        if (icon) icon.textContent = this._notifGroupBy === 'date' ? '📅' : '🏷️';
        if (label && window.i18n) {
            label.textContent = this._notifGroupBy === 'date'
                ? (window.i18n.t('notif_group_date') || 'Période')
                : (window.i18n.t('notif_group_type') || 'Thème');
        }
        this._renderNotificationList();
    },

    onNotifSearchInput(query:string) {
        this._notifSearchQuery = (query || '').toLowerCase().trim();
        this._renderNotificationList();
    },

    toggleNotifGroup(groupKey:string) {
        if (this._collapsedNotifGroups.has(groupKey)) {
            this._collapsedNotifGroups.delete(groupKey);
        } else {
            this._collapsedNotifGroups.add(groupKey);
        }
        const container = document.getElementById(`notif-group-items-${groupKey}`);
        const chevron = document.getElementById(`notif-chevron-${groupKey}`);
        if (container && chevron) {
            const isCollapsed = this._collapsedNotifGroups.has(groupKey);
            container.style.display = isCollapsed ? 'none' : 'flex';
            chevron.classList.toggle('collapsed', isCollapsed);
        }
    },

    openNotificationsMenu() {
        const notifMenu = document.getElementById('notifMenu');
        const notifBackdrop = document.getElementById('notifBackdrop');
        if (notifMenu) {
            this.loadNotifications();
            notifMenu.classList.add('active');
            notifMenu.style.display = 'block';
            if (notifBackdrop && window.innerWidth <= 768) {
                notifBackdrop.classList.add('active');
                notifBackdrop.style.display = 'block';
            }
        }
    },

    closeNotificationsMenu() {
        const notifMenu = document.getElementById('notifMenu');
        const notifBackdrop = document.getElementById('notifBackdrop');
        if (notifMenu) {
            notifMenu.classList.remove('active');
            notifMenu.style.display = 'none';
        }
        if (notifBackdrop) {
            notifBackdrop.classList.remove('active');
            notifBackdrop.style.display = 'none';
        }
    },

    closeNotifMenu() {
        this.closeNotificationsMenu();
    },

    openNotifMenu() {
        this.openNotificationsMenu();
    },

    async loadNotifications(silent = true) {
        try {
            const opt = silent ? { silent: true } : {};
            const [activeNotifs, archivedNotifs, pendingTransfers] = await Promise.all([
                API.get('/api/notifications?archived=false', opt),
                API.get('/api/notifications?archived=true', opt),
                API.get('/api/cross-profile/pending', opt).catch(() => [])
            ]);

            this._cachedActiveNotifs = Array.isArray(activeNotifs) ? activeNotifs : [];
            this._cachedArchivedNotifs = Array.isArray(archivedNotifs) ? archivedNotifs : [];
            this._cachedPendingTransfers = Array.isArray(pendingTransfers) ? pendingTransfers : [];

            // Check for new unread notifications to display toast
            let hasBankSyncNotif = false;
            if (this._knownNotifIds) {
                let foundNew = false;
                const newUnread:Notice[] = [];
                this._cachedActiveNotifs.forEach(n => {
                    if (!n.is_read && !this._knownNotifIds?.has(n.id)) {
                        this._knownNotifIds?.add(n.id);
                        foundNew = true;
                        newUnread.push(n);
                        if (n.type === 'bank_sync' || n.type === 'file_import' || n.type === 'autopilot') {
                            hasBankSyncNotif = true;
                        }
                    }
                });
                if (foundNew) {
                    const errorNotif = newUnread.find(n => n.type === 'bank_sync_error' || (n.title && (n.title.includes('Échec') || n.title.includes('Sync failed'))));
                    const twofaNotif = newUnread.find(n => n.type === 'bank_sync_2fa' || (n.title && (n.title.includes('2FA') || n.title.includes('Validation'))));

                    if (errorNotif) {
                        let connLabel = noticeLink(errorNotif.link_data).conn_label || '';
                        if (!connLabel && errorNotif.title) {
                            connLabel = errorNotif.title.replace(/^⚠️\s*(?:Échec relevé|Sync failed for|Sync failed)\s*/i, '').trim();
                        }
                        const msg = connLabel
                            ? (window.i18n ? window.i18n.tp('notif_toast_sync_failed_conn', { label: connLabel }) : `Échec du relevé ${connLabel} : nouvelle notification reçue.`)
                            : (window.i18n ? window.i18n.t('notif_toast_sync_failed') : "Échec de la synchronisation bancaire : nouvelle notification reçue.");
                        showToast(msg, 'error', 6000, {
                            action: {
                                text: window.i18n ? window.i18n.t('notif_toast_view') || 'Voir' : 'Voir',
                                callback: () => this.openNotificationsMenu()
                            }
                        });
                    } else if (twofaNotif) {
                        const connId = noticeLink(twofaNotif.link_data).conn_id;
                        const msg = window.i18n ? window.i18n.t('notif_toast_2fa_required') || "Validation 2FA requise sur votre smartphone." : "Validation 2FA requise sur votre smartphone.";
                        showToast(msg, 'info', 6000, {
                            action: {
                                text: window.i18n ? window.i18n.t('bank_sync_btn_validate_2fa') || 'Valider' : 'Valider',
                                callback: () => {
                                    if (connId && window.BankSyncView && typeof window.BankSyncView.promptAndSync === 'function') {
                                        window.BankSyncView.promptAndSync(connId);
                                    } else {
                                        this.openNotificationsMenu();
                                    }
                                }
                            }
                        });
                    } else if (newUnread.some(n => n.type === 'chat_variant')) {
                        const variantNotif = newUnread.find(n => n.type === 'chat_variant');
                        const linkData = noticeLink(variantNotif?.link_data);
                        window.dispatchEvent(new CustomEvent('chat:variant_ready', { detail: linkData }));
                        const variantToast = window.i18n ? window.i18n.t('chat_variant_ready_toast') || "Version optimisée prête ✨" : "Version optimisée prête ✨";
                        showToast(variantToast, 'info', 5000, {
                            action: {
                                text: window.i18n ? window.i18n.t('chat_variant_switch_btn') || 'Afficher' : 'Afficher',
                                callback: () => {
                                    if (window.ChatView && linkData.session_id) {
                                        this.loadView('chat');
                                        if (window.ChatView.activeSessionId !== linkData.session_id) {
                                            window.ChatView.selectSession(linkData.session_id);
                                        }
                                        if (linkData.message_id && linkData.variant_index !== undefined) {
                                            setTimeout(() => {
                                                if (linkData.message_id && linkData.variant_index !== undefined) window.ChatView?.switchMessageVariant(linkData.message_id, linkData.variant_index);
                                            }, 300);
                                        }
                                    }
                                }
                            }
                        });
                    } else {
                        showToast(window.i18n ? window.i18n.t('notif_new_received') || "Nouvelle notification reçue" : "Nouvelle notification reçue", 'info');
                    }

                    if (hasBankSyncNotif) {
                        window.dispatchEvent(new CustomEvent('transactions_updated'));
                        window.dispatchEvent(new CustomEvent('bank_sync_completed'));
                        if (window.app && typeof window.app.refreshActiveView === 'function') {
                            window.app.refreshActiveView();
                        } else if (window.BankSyncView && typeof window.BankSyncView.refreshActiveViews === 'function') {
                            window.BankSyncView.refreshActiveViews();
                        } else if (window.BankSyncView && typeof window.BankSyncView.loadPendingSync === 'function') {
                            window.BankSyncView.loadPendingSync();
                        }
                        if (window.AutopilotView && typeof window.AutopilotView.refreshStatus === 'function') {
                            window.AutopilotView.refreshStatus();
                        }
                    }
                    this.setFastNotificationsPolling(false);
                }
            } else {
                this._knownNotifIds = new Set(this._cachedActiveNotifs.map(n => n.id));
            }

            // Update Badge Counts
            const activeUnread = this._cachedActiveNotifs.filter(n => !n.is_read).length;
            const crossProfileUnread = this._cachedPendingTransfers.length;
            const totalUnreadBadge = activeUnread + crossProfileUnread;

            const bellBadge = document.getElementById('notifCountBadge');
            if (bellBadge) {
                bellBadge.innerText = totalUnreadBadge > 99 ? '99+' : String(totalUnreadBadge);
                if (totalUnreadBadge > 0) {
                    bellBadge.style.setProperty('display', 'inline-flex', 'important');
                } else {
                    bellBadge.style.setProperty('display', 'none', 'important');
                }
            }

            const activeTabBadge = document.getElementById('notifActiveUnreadBadge');
            if (activeTabBadge) {
                activeTabBadge.innerText = `${activeUnread + crossProfileUnread}`;
                activeTabBadge.style.display = (activeUnread + crossProfileUnread) > 0 ? 'inline-block' : 'none';
            }

            const archivedBadge = document.getElementById('notifArchivedBadge');
            if (archivedBadge) {
                archivedBadge.innerText = `${this._cachedArchivedNotifs.length}`;
                archivedBadge.style.display = this._cachedArchivedNotifs.length > 0 ? 'inline-block' : 'none';
            }

            const markAllBtn = document.getElementById('markAllNotifsReadBtn');
            const archiveAllBtn = document.getElementById('archiveAllNotifsBtn');
            const clearArchivesBtn = document.getElementById('clearArchivesBtn');

            if (markAllBtn) {
                markAllBtn.style.display = this._cachedActiveNotifs.some(n => !n.is_read) ? 'inline-flex' : 'none';
            }
            if (archiveAllBtn) {
                archiveAllBtn.style.display = this._cachedActiveNotifs.length > 0 ? 'inline-flex' : 'none';
            }
            if (clearArchivesBtn) {
                clearArchivesBtn.style.display = this._cachedArchivedNotifs.length > 0 ? 'inline-flex' : 'none';
            }

            this._renderNotificationList();
        } catch (e) {
            console.error("Failed to load notifications", e);
        }
    },

    _renderNotificationList() {
        const container = document.getElementById('notifListContainer');
        if (!container) return;

        const isArchivedTab = this._notifTab === 'archived';
        let rawNotifs = isArchivedTab ? [...this._cachedArchivedNotifs] : [...this._cachedActiveNotifs];
        const pendingTransfers = isArchivedTab ? [] : [...this._cachedPendingTransfers];

        this._notifDataMap = {};
        [...this._cachedActiveNotifs, ...this._cachedArchivedNotifs].forEach(n => {
            this._notifDataMap[n.id] = n;
        });

        // Search Filter
        const query = this._notifSearchQuery;
        if (query) {
            rawNotifs = rawNotifs.filter(n => {
                const translated = this._translateNotification(n);
                const fields = [
                    translated.title,
                    translated.content,
                    n.type,
                    n.title,
                    n.content
                ];
                return window.permissiveMatch(fields, query);
            });
        }

        if (rawNotifs.length === 0 && pendingTransfers.length === 0) {
            const emptyMsg = isArchivedTab
                ? (window.i18n ? window.i18n.t('notif_no_archived') || "Aucune notification archivée dans l'historique." : "Aucune notification archivée dans l'historique.")
                : (window.i18n ? window.i18n.t('notif_no_active') || "Aucune notification active. Tout est à jour !" : "Aucune notification active. Tout est à jour !");
            const emptyIcon = isArchivedTab ? '🗄️' : '📥';
            container.innerHTML = `
                <div style="padding: 30px 20px; text-align: center; color: var(--text-muted);">
                    <div style="font-size: 28px; margin-bottom: 8px; opacity: 0.7;">${emptyIcon}</div>
                    <div style="font-size: 12.5px; font-weight: 500;">${emptyMsg}</div>
                </div>`;
            return;
        }

        // Render Cross-profile pending transfers at top of active tab if no search query or matches query
        let crossProfileHtml = '';
        if (pendingTransfers.length > 0 && (!query || 'virement inter-profils transfer'.includes(query))) {
            const acceptTxt = window.i18n ? window.i18n.t('cross_profile_btn_accept') || 'Accepter' : 'Accepter';
            const rejectTxt = window.i18n ? window.i18n.t('cross_profile_btn_reject') || 'Refuser' : 'Refuser';
            const detailsTxt = window.i18n ? window.i18n.t('cross_profile_btn_details') || 'Détails' : 'Détails';

            crossProfileHtml = pendingTransfers.map(tx => {
                const dateStr = tx.date_operation || '';
                const fromAcc = tx.from_account_name || 'Autre compte';
                const toAcc = tx.to_account_name || 'Ce compte';
                const amt = Math.abs(tx.amount || 0);
                const fmtAmt = amt.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
                const origSub = tx.origin_subject ? `<div style="font-size: 11.5px; color: var(--text-muted); margin-top: 3px; font-style: italic;">« ${window.escapeHtml ? window.escapeHtml(tx.origin_subject) : tx.origin_subject} »</div>` : '';

                return `
                <div class="notif-card" style="border-left: 4px solid #10b981; background: rgba(16, 185, 129, 0.04);">
                    <div class="notif-card-header">
                        <span style="font-weight: 700; font-size: 13px; color: #10b981; display: inline-flex; align-items: center; gap: 4px;">
                            <span>🔀</span> <span>${window.i18n ? window.i18n.t('cross_profile_notif_title') || 'Virement inter-profils en attente' : 'Virement inter-profils en attente'}</span>
                        </span>
                        <span class="notif-card-date">${dateStr}</span>
                    </div>
                    <div style="font-size: 12.5px; margin-top: 6px; line-height: 1.4; color: var(--text-main);">
                        <div><strong>${window.escapeHtml ? window.escapeHtml(fromAcc) : fromAcc}</strong> ➔ <strong>${window.escapeHtml ? window.escapeHtml(toAcc) : toAcc}</strong></div>
                        <div style="font-size: 13.5px; font-weight: 800; color: #10b981; margin-top: 4px;">+${fmtAmt}</div>
                        ${origSub}
                    </div>
                    <div style="display: flex; gap: 8px; justify-content: flex-end; align-items: center; margin-top: 10px;">
                        <button class="btn btn-secondary btn-sm" style="font-size:12px; padding:0 12px; border-radius:8px; height:32px;" onclick="event.stopPropagation(); window.FormView.openPendingModal()">${detailsTxt}</button>
                        <button class="btn btn-primary btn-sm" style="font-size:12px; padding:0 14px; border-radius:8px; height:32px; background:#10b981;" onclick="event.stopPropagation(); window.FormView.validatePendingTransfer('${tx.cross_profile_link_id}', 'accept')">${acceptTxt}</button>
                        <button class="btn btn-secondary btn-sm" style="font-size:12px; padding:0 12px; border-radius:8px; height:32px; color:#ef4444;" onclick="event.stopPropagation(); window.FormView.validatePendingTransfer('${tx.cross_profile_link_id}', 'reject')">${rejectTxt}</button>
                    </div>
                </div>`;
            }).join('');
        }

        // Grouping Engine
        const groups = this._groupNotifications(rawNotifs, this._notifGroupBy);

        let html = crossProfileHtml;

        groups.forEach(group => {
            if (group.items.length === 0) return;
            const isCollapsed = this._collapsedNotifGroups ? this._collapsedNotifGroups.has(group.key) : false;
            const chevronClass = isCollapsed ? 'notif-group-chevron collapsed' : 'notif-group-chevron';
            const itemsDisplay = isCollapsed ? 'none' : 'flex';

            html += `
            <div style="display: flex; flex-direction: column;">
                <div class="notif-group-header" onclick="window.app.toggleNotifGroup('${group.key}')">
                    <div class="notif-group-title">
                        <span>${group.icon}</span>
                        <span>${window.escapeHtml(group.title)}</span>
                        <span class="notif-group-badge">${group.items.length}</span>
                    </div>
                    <span id="notif-chevron-${group.key}" class="${chevronClass}">▼</span>
                </div>
                <div id="notif-group-items-${group.key}" style="display: ${itemsDisplay}; flex-direction: column;">
                    ${group.items.map(n => this._renderSingleNotificationCard(n, isArchivedTab)).join('')}
                </div>
            </div>`;
        });

        container.innerHTML = html;
    },

    _renderSingleNotificationCard(n:Notice, isArchived:boolean) {
        const lang = (window.i18n && window.i18n.lang) || 'fr';
        const dateStr = this._parseNotifDate(n.created_at).toLocaleString(lang, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const unreadClass = (!n.is_read && !isArchived) ? 'unread' : '';
        const isReport = n.type === 'ai_report';
        const clickCallback = (!n.is_read && !isArchived)
            ? `onclick="window.app.handleNotifClick(${n.id})" title="${window.i18n ? window.i18n.t('notif_btn_mark_read_tooltip') || 'Cliquer pour marquer comme lu' : 'Cliquer pour marquer comme lu'}" style="cursor: pointer;"`
            : '';

        const translated = this._translateNotification(n);
        let displayTitle = translated.title;
        let displayContent = translated.content || '';

        if (displayContent.includes('"summary"') || displayContent.trim().startsWith('{') || displayContent.trim().startsWith('```')) {
            try {
                const cleaned = displayContent.replace(/```(?:json)?/g, '').trim();
                const parsed = JSON.parse(cleaned);
                if (parsed.summary) displayContent = parsed.summary;
            } catch (e) {
                const match = displayContent.match(/"summary"\s*:\s*"([^"]+)"/);
                if (match && match[1]) displayContent = match[1];
            }
        }
        displayContent = displayContent.replace(/\\n/g, '\n').trim();

        // Context Action Button (e.g. Deepen AI report, Examine pending, Unlock vault, View accounts, Open Chat)
        let contextActionBtn = '';
        // Sans IA réglée (bilan du mode organisation calculé sans elle), rien à approfondir
        const aiReady = window.app?.config?.enable_ai === 'true' && !!window.app?.config?.ollama_model;
        if (isReport && aiReady) {
            const lblDeepen = window.i18n ? window.i18n.t('notif_btn_deepen') || "Approfondir avec l'IA" : "Approfondir avec l'IA";
            contextActionBtn = `<button class="btn-notif-action-main notif-action-btn" onclick="event.stopPropagation(); window.app.handleNotifAction(${n.id})">🤖 ${lblDeepen}</button>`;
        } else if (n.link_data) {
            try {
                const linkObj = noticeLink(n.link_data);
                const errStr = String(linkObj.error || n.content || '').toLowerCase();
                const isVaultOrPasswordIssue = linkObj.action === 'unlock_vault' ||
                    (n.type === 'bank_sync_error' && (
                        errStr.includes('mot de passe') ||
                        errStr.includes('password') ||
                        errStr.includes('coffre') ||
                        errStr.includes('vault') ||
                        errStr.includes('verrouill') ||
                        errStr.includes('identifiant')
                    ));

                const is2FA = n.type === 'bank_sync_2fa' || linkObj.action === 'bank_sync_2fa';
                if (linkObj.session_id) {
                    const lblChat = window.i18n ? window.i18n.t('notif_btn_open_chat') || 'Ouvrir la discussion' : 'Ouvrir la discussion';
                    contextActionBtn = `<button class="btn-notif-action-main notif-action-btn" onclick="event.stopPropagation(); window.app.handleNotifAction(${n.id})">💬 ${lblChat}</button>`;
                } else if (is2FA) {
                    const lbl2FA = window.i18n ? window.i18n.t('bank_sync_btn_validate_2fa') || 'Valider sur smartphone' : 'Valider sur smartphone';
                    contextActionBtn = `<button class="btn-notif-action-main notif-action-btn" style="background: linear-gradient(135deg, #f59e0b, #d97706); border: none; color: #fff; font-weight: 600;" onclick="event.stopPropagation(); window.app.handleNotifAction(${n.id})">📱 ${lbl2FA}</button>`;
                } else if (isVaultOrPasswordIssue) {
                    const lblVault = window.i18n ? window.i18n.t('notif_btn_unlock_vault') || 'Déverrouiller le coffre' : 'Déverrouiller le coffre';
                    contextActionBtn = `<button class="btn-notif-action-main notif-action-btn" onclick="event.stopPropagation(); window.app.handleNotifAction(${n.id})">🔐 ${lblVault}</button>`;
                } else if (linkObj.action === 'open_pending' || linkObj.action === 'last_statement' || ((linkObj.matches ?? 0) > 0 || (linkObj.new_txs ?? 0) > 0) || (n.type === 'autopilot' && ((linkObj.auto_reconciled ?? 0) > 0 || (linkObj.auto_committed ?? 0) > 0))) {
                    const lblExamine = window.i18n ? window.i18n.t('notif_btn_examine') || 'Examiner' : 'Examiner';
                    contextActionBtn = `<button class="btn-notif-action-main notif-action-btn" onclick="event.stopPropagation(); window.app.handleNotifAction(${n.id})">🔍 ${lblExamine}</button>`;
                } else if (linkObj.view === 'autopilot' || n.type === 'autopilot') {
                    const lblAp = window.i18n ? window.i18n.t('notif_btn_view_autopilot') || "Voir l'Auto-Pilote" : "Voir l'Auto-Pilote";
                    contextActionBtn = `<button class="btn-notif-action-main notif-action-btn" onclick="event.stopPropagation(); window.app.handleNotifAction(${n.id})">🤖 ${lblAp}</button>`;
                } else if (linkObj.view === 'accounts' || linkObj.view === 'accounts_manager' || linkObj.action === 'bank_sync' || n.type === 'bank_sync_error') {
                    const lblAcc = (n.type === 'bank_sync_error')
                        ? (window.i18n ? window.i18n.t('notif_btn_manage_connections') || 'Gérer les connexions' : 'Gérer les connexions')
                        : (window.i18n ? window.i18n.t('notif_btn_view_accounts') || 'Voir les comptes' : 'Voir les comptes');
                    const icon = (n.type === 'bank_sync_error') ? '⚙️' : '🏦';
                    contextActionBtn = `<button class="btn-notif-action-main notif-action-btn" onclick="event.stopPropagation(); window.app.handleNotifAction(${n.id})">${icon} ${lblAcc}</button>`;
                }
            } catch (e) {
                console.error("Error parsing link_data for notif action button", e);
            }
        }

        // Archive / Unarchive / Delete buttons
        let managementBtns = '';
        let archivedMeta = '';

        if (isArchived) {
            const unarchiveLabel = window.i18n ? window.i18n.t('notif_btn_unarchive') || 'Désarchiver' : 'Désarchiver';
            const deleteLabel = window.i18n ? window.i18n.t('notif_btn_delete_perm') || 'Supprimer' : 'Supprimer';

            if (n.archived_at) {
                const archDateStr = this._parseNotifDate(n.archived_at).toLocaleDateString(lang, { month: 'short', day: 'numeric' });
                archivedMeta = `<span class="notif-card-archived-meta">${window.i18n ? window.i18n.tp('notif_archived_on', { date: archDateStr }) : `Archivé le ${archDateStr}`}</span>`;
            }

            managementBtns = `
                <button class="btn-notif-unarchive notif-action-btn" onclick="event.stopPropagation(); window.app.unarchiveNotif(${n.id})" title="${unarchiveLabel}">${unarchiveLabel}</button>
                <button id="delete-notif-btn-${n.id}" class="btn-notif-del-perm notif-action-btn" onclick="event.stopPropagation(); window.app.deleteNotif(${n.id}, event)" title="${deleteLabel}">🗑️</button>`;
        } else {
            const archiveLabel = window.i18n ? window.i18n.t('notif_btn_archive') || 'Archiver' : 'Archiver';
            managementBtns = `
                <button class="btn-notif-archive notif-action-btn" onclick="event.stopPropagation(); window.app.archiveNotif(${n.id})" title="${archiveLabel}">${archiveLabel}</button>`;
        }

        return `
        <div class="notif-card ${unreadClass} ${isArchived ? 'archived' : ''}" ${clickCallback}>
            <div class="notif-card-header">
                <span class="notif-card-title" style="color: ${(!n.is_read && !isArchived) ? 'var(--accent)' : 'var(--text-main)'};">${window.escapeHtml(displayTitle)}</span>
                <span class="notif-card-date">${dateStr}</span>
            </div>
            <div class="notif-card-content">${window.escapeHtml(displayContent)}</div>
            <div class="notif-card-footer">
                ${archivedMeta}
                <div class="notif-card-actions">
                    ${contextActionBtn}
                    ${managementBtns}
                </div>
            </div>
        </div>`;
    },

    async handleNotifClick(id:number) {
        // Clicking the notification card only marks it as read
        await this.markNotifRead(id);
    },

    async handleNotifAction(id:number) {
        const n = this._notifDataMap && this._notifDataMap[id];
        if (!n) return;

        // 1. Mark as read
        if (!n.is_read) {
            await this.markNotifRead(id);
        }

        // 2. Perform the action
        if (n.type === 'ai_report') {
            if (window.app?.config?.enable_ai === 'true' && window.app?.config?.ollama_model) await this.deepenAIReportById(id);
            return;
        }

        if (n.link_data) {
            try {
                const linkObj = noticeLink(n.link_data);
                const notifMenu = document.getElementById('notifMenu');

                const errStr = String(linkObj.error || n.content || '').toLowerCase();
                const isVaultOrPasswordIssue = linkObj.action === 'unlock_vault' ||
                    (n.type === 'bank_sync_error' && (
                        errStr.includes('mot de passe') ||
                        errStr.includes('password') ||
                        errStr.includes('coffre') ||
                        errStr.includes('vault') ||
                        errStr.includes('verrouill') ||
                        errStr.includes('identifiant')
                    ));

                const is2FA = n.type === 'bank_sync_2fa' || linkObj.action === 'bank_sync_2fa';
                if (linkObj.session_id) {
                    if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem('chatActiveSessionId', String(linkObj.session_id));
                    else sessionStorage.setItem('chatActiveSessionId', String(linkObj.session_id));
                    if (window.ChatView) {
                        window.ChatView.activeSessionId = linkObj.session_id;
                    }
                    this.closeNotificationsMenu();
                    this.loadView('chat');
                } else if (is2FA) {
                    this.closeNotificationsMenu();
                    if (this.currentView !== 'accounts') {
                        await this.loadView('accounts');
                    }
                    if (linkObj.conn_id && window.BankSyncView && typeof window.BankSyncView.promptAndSync === 'function') {
                        window.BankSyncView.promptAndSync(linkObj.conn_id);
                    }
                } else if (isVaultOrPasswordIssue) {
                    this.closeNotificationsMenu();
                    if (window.BankSyncView && typeof window.BankSyncView.unlockVaultManually === 'function') {
                        window.BankSyncView.unlockVaultManually();
                    }
                } else if (linkObj.view === 'autopilot' && linkObj.action === 'open_feed') {
                    this.closeNotificationsMenu();
                    if (this.currentView !== 'autopilot') {
                        this.loadView('autopilot');
                    }
                } else if (linkObj.action === 'open_pending' || linkObj.action === 'last_statement' || ((linkObj.matches ?? 0) > 0 || (linkObj.new_txs ?? 0) > 0) || (n.type === 'autopilot' && ((linkObj.auto_reconciled ?? 0) > 0 || (linkObj.auto_committed ?? 0) > 0))) {
                    this.closeNotificationsMenu();
                    if (window.BankSyncView && window.BankSyncView.openPendingReviewModal) {
                        window.BankSyncView.openPendingReviewModal(null, null, linkObj.conn_id);
                    }
                } else if (linkObj.view === 'autopilot' || n.type === 'autopilot') {
                    this.closeNotificationsMenu();
                    if (this.currentView !== 'autopilot') {
                        this.loadView('autopilot');
                    }
                } else if (linkObj.view === 'accounts' || linkObj.view === 'accounts_manager' || linkObj.action === 'bank_sync' || n.type === 'bank_sync_error') {
                    this.closeNotificationsMenu();
                    if (this.currentView !== 'accounts') {
                        this.loadView('accounts');
                    }
                }
            } catch (e) {
                console.error("Failed to execute notif action", e);
            }
        }
    },

    async updateNotice(path:string, success?:{key:string; fallback:string}) {
        try {
            await api.put('/api/notifications/' + path);
            await this.loadNotifications();
            if (success) showToast(window.i18n?.t(success.key) || success.fallback, 'success', 2500);
        } catch (error) {
            console.error('Échec de la mise à jour des notifications', error);
        }
    },

    markNotifRead(id:number) {return this.updateNotice(id + '/read');},
    markAllNotifsRead() {return this.updateNotice('read-all');},
    archiveNotif(id:number) {
        return this.updateNotice(id + '/archive', {key:'notif_archived_toast',fallback:'Notification archivée'});
    },
    unarchiveNotif(id:number) {
        return this.updateNotice(id + '/unarchive', {key:'notif_unarchived_toast',fallback:'Notification restaurée'});
    },

    async archiveAllNotifs(event?:Event) {
        try {
            await api.put('/api/notifications/archive-all');
            await this.loadNotifications();
            if (typeof showToast === 'function') {
                const toastMsg = window.i18n ? window.i18n.t('notif_all_archived_toast') || 'Toutes les notifications ont été archivées' : 'Toutes les notifications ont été archivées';
                showToast(toastMsg, 'success', 3000);
            }
        } catch (e) {
            console.error("Failed to archive all notifications", e);
        }
    },

    async clearArchives(event?:Event) {
        const btn = event ? event.currentTarget : document.getElementById('clearArchivesBtn');
        if (!(btn instanceof HTMLElement)) return;

        // 2-step confirmation per Rule G-08
        if (btn.dataset.confirmState === "true") {
            try {
                await API.del('/api/notifications/archives/clear');
                await this.loadNotifications();
                if (typeof showToast === 'function') {
                    const toastMsg = window.i18n ? window.i18n.t('notif_archives_cleared_toast') || 'Archives vidées avec succès' : 'Archives vidées avec succès';
                    showToast(toastMsg, 'success', 3000);
                }
            } catch (e) {
                console.error("Failed to clear archives", e);
            }
        } else {
            btn.dataset.confirmState = "true";
            const originalText = btn.textContent;
            const confirmTxt = (window.i18n && window.i18n.t('notif_btn_clear_archives_confirm')) || (window.i18n && window.i18n.lang === 'en' ? "Confirm purge?" : "Confirmer la purge ?");
            btn.textContent = confirmTxt;
            btn.style.color = "#ef4444";
            btn.style.fontWeight = "700";

            const resetBtn = () => {
                if (btn && btn.dataset.confirmState === "true") {
                    btn.dataset.confirmState = "false";
                    btn.textContent = originalText;
                    btn.style.color = "#ff5630";
                    btn.style.fontWeight = "600";
                }
            };

            setTimeout(resetBtn, 3500);
        }
    },

    async deleteNotif(id:number, event?:Event) {
        const btn = event ? event.currentTarget : document.getElementById(`delete-notif-btn-${id}`);
        if (!(btn instanceof HTMLElement)) return;

        // 2-step confirmation per Rule G-08
        if (btn.dataset.confirmState === "true") {
            try {
                await API.del(`/api/notifications/${id}`);
                await this.loadNotifications();
            } catch (e) {
                console.error(e);
            }
        } else {
            btn.dataset.confirmState = "true";
            const originalText = btn.textContent;
            btn.textContent = window.i18n && window.i18n.lang === 'en' ? "Confirm?" : "Confirmer ?";
            btn.style.background = "#ff5630";
            btn.style.color = "white";
            btn.style.border = "1px solid #ff5630";

            const resetBtn = () => {
                if (btn && btn.dataset.confirmState === "true") {
                    btn.dataset.confirmState = "false";
                    btn.textContent = originalText;
                    btn.style.background = "rgba(239,68,68,0.05)";
                    btn.style.color = "#ef4444";
                    btn.style.border = "1px solid rgba(239,68,68,0.2)";
                }
            };
            setTimeout(resetBtn, 3000);
        }
    },

    deepenAIReportById(notifId:number) {
        const n = this._notifDataMap && this._notifDataMap[notifId];
        if (!n) {
            console.error("Notification data not found for id", notifId);
            return;
        }
        this.deepenAIReport(n.content || '', n.detailed_content || '', n.title || '');
    },

    async deepenAIReport(content:string, detailedContent?:string, notifTitle = '') {
        try {
            // Close popover
            this.closeNotificationsMenu();

            const isEn = window.i18n.lang === 'en';
            let sessionTitle = '';
            if (notifTitle) {
                const cleanT = notifTitle.replace(/[\u{1F300}-\u{1F9FF}]/gu, '').trim();
                if (cleanT) {
                    sessionTitle = `${cleanT} (${isEn ? 'Deepening' : 'Approfondissement'})`;
                }
            }
            if (!sessionTitle) {
                sessionTitle = isEn ? "AI Financial Report Deepening" : "Approfondissement Bilan IA";
            }

            // Helper to extract clean Markdown text from raw/escaped JSON
            const extractCleanText = (text?:string) => {
                if (!text) return '';
                let cleaned = text.trim();
                if (cleaned.includes('"detailed_analysis"') || cleaned.includes('"summary"') || cleaned.startsWith('{') || cleaned.startsWith('```')) {
                    try {
                        const jsonCandidate = cleaned.replace(/```(?:json)?/g, '').trim();
                        const parsed = JSON.parse(jsonCandidate);
                        if (parsed.detailed_analysis) return parsed.detailed_analysis.replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
                        if (parsed.summary) return parsed.summary.replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
                    } catch (e) {
                        const detMatch = cleaned.match(/"detailed_analysis"\s*:\s*"([\s\S]*?)(?<!\\)"/);
                        if (detMatch && detMatch[1]) {
                            return detMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
                        }
                        const sumMatch = cleaned.match(/"summary"\s*:\s*"([\s\S]*?)(?<!\\)"/);
                        if (sumMatch && sumMatch[1]) {
                            return sumMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
                        }
                    }
                }
                return cleaned.replace(/\\n/g, '\n').trim();
            };

            // Create a new session
            const newSession = await API.post<{id:number}>('/api/chat/sessions', {
                title: sessionTitle,
                role: "advisor"
            });

            const sessionId = newSession.id;

            // 1. Insert the detailed report as an ASSISTANT message (will render with full markdown)
            const cleanDetailed = extractCleanText(detailedContent);
            const cleanSummary = extractCleanText(content);
            const textReport = cleanDetailed || cleanSummary;
            const reportIntro = isEn
                ? `## 📊 Financial Health Report\n\n${textReport}`
                : `## 📊 Bilan de Santé Financière\n\n${textReport}`;

            await API.post(`/api/chat/sessions/${sessionId}/system-message`, {
                content: reportIntro,
                role: "assistant"
            });

            // 2. Save active session and navigate to chat
            if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem('chatActiveSessionId', String(sessionId));
            else sessionStorage.setItem('chatActiveSessionId', String(sessionId));
            if (window.ChatView) {
                window.ChatView.activeSessionId = sessionId;
            }

            this.loadView('chat');

            // 3. Pre-fill the suggested question into the chat input so user can send or customize
            setTimeout(() => {
                const textarea = document.querySelector<HTMLTextAreaElement>('#chatInput');
                if (textarea) {
                    const userPrompt = isEn
                        ? "Could you analyze my financial situation in detail based on this report? What are the key risks and what concrete actions do you recommend?"
                        : "Pouvez-vous analyser ma situation financière en détail à partir de ce bilan ? Quels sont les principaux risques et quelles actions concrètes me recommandez-vous ?";
                    textarea.value = userPrompt;
                    textarea.focus();
                }
            }, 300);

        } catch (e) {
            console.error("Failed to deepen AI report", e);
            const errToast = window.i18n.lang === 'en' ? "Failed to start conversation." : "Échec du lancement de la discussion.";
            showToast(errToast, 'error', 3000);
        }
    }
});
