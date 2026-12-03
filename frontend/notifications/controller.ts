import {requestNotificationMenu} from './menuRequest';
import {noticeAction} from './actions';
import {notificationFeed, type NotificationData} from './feed';
import {controllerMethods} from '../controllerMethods';
import {api} from '../common/api';
import {noticePresentation, noticeLink, type Notice} from './presentation';

interface Host {
    currentView:string; loadView(view:string):void;
    _knownNotifIds?:Set<number>;
    _notifInterval:number; _notifTimer:number | null; _fastPollingSafetyTimeout:number | null;
}

export const notifications = controllerMethods<Host & typeof noticePresentation>()({
    ...noticePresentation,

    _initNotifications() {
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

    openNotificationsMenu() {
        this.loadNotifications();
        requestNotificationMenu(true);
    },

    closeNotificationsMenu() {
        requestNotificationMenu(false);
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

            const data:NotificationData = {
                active:Array.isArray(activeNotifs) ? activeNotifs : [],
                archived:Array.isArray(archivedNotifs) ? archivedNotifs : [],
                transfers:Array.isArray(pendingTransfers) ? pendingTransfers : [],
            };
            notificationFeed.publish(data);

            // Check for new unread notifications to display toast
            let hasBankSyncNotif = false;
            if (this._knownNotifIds) {
                let foundNew = false;
                const newUnread:Notice[] = [];
                data.active.forEach(n => {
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
                this._knownNotifIds = new Set(data.active.map(n => n.id));
            }

        } catch (e) {
            console.error("Failed to load notifications", e);
        }
    },

    async handleNotifClick(id:number) {
        // Clicking the notification card only marks it as read
        await this.markNotifRead(id);
    },

    async handleNotifAction(id:number) {
        const n = notificationFeed.find(id);
        if (!n) return;

        // 1. Mark as read
        if (!n.is_read) {
            await this.markNotifRead(id);
        }

        // 2. Perform the action
        const action = noticeAction(n,window.app?.config?.enable_ai === 'true' && !!window.app?.config?.ollama_model);
        if (action === 'report') { await this.deepenAIReportById(id); return; }
        if (action) {
            try {
                const link = noticeLink(n.link_data);
                this.closeNotificationsMenu();
                switch (action) {
                    case 'chat':
                        if (link.session_id) {
                            if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem('chatActiveSessionId',String(link.session_id));
                            else sessionStorage.setItem('chatActiveSessionId',String(link.session_id));
                            if (window.ChatView) window.ChatView.activeSessionId = link.session_id;
                        }
                        this.loadView('chat');
                        break;
                    case 'phone':
                        if (this.currentView !== 'accounts') await this.loadView('accounts');
                        if (link.conn_id) window.BankSyncView?.promptAndSync?.(link.conn_id);
                        break;
                    case 'vault': window.BankSyncView?.unlockVaultManually?.(); break;
                    case 'review': window.BankSyncView?.openPendingReviewModal?.(null,null,link.conn_id); break;
                    case 'autopilot':
                        if (this.currentView !== 'autopilot') this.loadView('autopilot');
                        break;
                    default:
                        if (this.currentView !== 'accounts') this.loadView('accounts');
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

    async archiveAllNotifs() {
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

    async clearConfirmedArchives() {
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
    },

    async _deleteConfirmedNotice(id:number) {
        try {
            await API.del(`/api/notifications/${id}`);
            await this.loadNotifications();
        } catch (error) {
            console.error('Échec de la suppression de la notification',error);
        }
    },

    deepenAIReportById(notifId:number) {
        const n = notificationFeed.find(notifId);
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
