import {chatActivity} from './activity';
import {controllerMethods} from '../controllerMethods';
import type {Session, SidebarState} from './ChatSidebar';

interface ChatSession extends Session {last_activity_at?: string; created_at?: string}
interface Message {role: string; content: string}
interface SessionHost extends Omit<SidebarState, 'groups'> {
    sessions: ChatSession[]; messages: Message[];
    _creatingSession: boolean; _activeAbortController: AbortController | null; _streamDetached: boolean;
    autoScrollEnabled: boolean; userHasScrolledUp: boolean; isCompressing: boolean;
    compressedContext: string | null; lastCompressedMessageId: number | null; bubbleAfterMsgId: number | null;
    compressionStack: unknown; tokenUsage: {used: number; limit: number}; _entityCache?: unknown;
    _generationPollTimer: number | null;
    renderHistory(restore?: boolean): void; scrollToBottom(): void;
    loadEntityCache?(): Promise<void>; _checkCompressionStatus(): void;
}
export const chatSessions = controllerMethods<SessionHost>()({
    async loadSessions(preventSelectSession = false) {
        try {
            const resp = await fetch('/api/chat/sessions');
            if (resp.ok) {
                this.sessions = await resp.json();
                this.renderSidebarList();

                if (this.sessions.length > 0 && !preventSelectSession) {
                    const sessionExists = this.activeSessionId && this.sessions.some(s => s.id === this.activeSessionId);
                    if (sessionExists && this.activeSessionId) {
                        await this.selectSession(this.activeSessionId, true);
                    } else {
                        await this.selectSession(this.sessions[0].id);
                    }
                } else if (!this._creatingSession && this.sessions.length === 0) {
                    // Create first session if none exists (with guard against loops)
                    await this.createNewSession();
                }
            }
        } catch (e) {
            console.error("[Assistant] Chargement des conversations impossible", e);
        }
    },

    async selectSession(sessionId: number, isRestore = false) {
        if (!sessionId) return;
        // Detach any ongoing stream without canceling it — let backend continue and notify on finish
        if (this._activeAbortController) {
            this._streamDetached = true;
            fetch(`/api/chat/sessions/${this.activeSessionId}/notify-on-complete`, { method: 'POST' }).catch(() => {});
            this._activeAbortController = null;
        }

        if (this.activeSessionId !== sessionId) chatActivity.reset();
        this.activeSessionId = sessionId;
        if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem('chatActiveSessionId', String(sessionId));
        else sessionStorage.setItem('chatActiveSessionId', String(sessionId));

        if (this.autoScrollEnabled) {
            this.userHasScrolledUp = false;
        }
        this.renderSidebarList();
        await this.loadMessages(isRestore);
        if (this.autoScrollEnabled && !isRestore) {
            this.scrollToBottom();
        }
    },

    async createNewSession(selectedRole = 'advisor') {
        if (this._creatingSession) return;
        this._creatingSession = true;

        try {
            const resp = await fetch('/api/chat/sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: selectedRole })
            });
            if (resp.ok) {
                const newSession = await resp.json();
                await this.loadSessions(true);
                if (!this.sessions.some(s => s.id === newSession.id)) this.sessions.unshift(newSession);
                await this.selectSession(newSession.id);
            }
        } catch (e) {
            console.error("[Assistant] Création de la conversation impossible", e);
        } finally {
            this._creatingSession = false;
        }
    },

    _groupSessionsByDate(sessions: ChatSession[]) {
        if (!sessions || sessions.length === 0) return [];
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const yesterdayStart = todayStart - 86400000;
        const last7Start = todayStart - 6 * 86400000;
        const last30Start = todayStart - 29 * 86400000;

        const groups: SidebarState['groups'] = [
            { key: 'today', title: (window.i18n ? window.i18n.t('chat_section_today') : 'Aujourd\'hui'), items: [] },
            { key: 'yesterday', title: (window.i18n ? window.i18n.t('chat_section_yesterday') : 'Hier'), items: [] },
            { key: 'last7', title: (window.i18n ? window.i18n.t('chat_section_last_7_days') : '7 derniers jours'), items: [] },
            { key: 'last30', title: (window.i18n ? window.i18n.t('chat_section_last_30_days') : '30 derniers jours'), items: [] },
            { key: 'older', title: (window.i18n ? window.i18n.t('chat_section_older') : 'Plus ancien'), items: [] },
        ];

        sessions.forEach(s => {
            const rawDate = s.last_activity_at || s.created_at;
            const ts = rawDate ? new Date(rawDate).getTime() : 0;
            if (ts >= todayStart) {
                groups[0].items.push(s);
            } else if (ts >= yesterdayStart) {
                groups[1].items.push(s);
            } else if (ts >= last7Start) {
                groups[2].items.push(s);
            } else if (ts >= last30Start) {
                groups[3].items.push(s);
            } else {
                groups[4].items.push(s);
            }
        });

        return groups.filter(g => g.items.length > 0);
    },

    renderSidebarList() {
        window.app.mountedScreen?.updateSidebar?.({
            groups: this._groupSessionsByDate(this.sessions),
            activeSessionId: this.activeSessionId,
            deletingSessionId: this.deletingSessionId,
            deletingGroupKey: this.deletingGroupKey,
        });
    },

    startDeleteGroup(groupKey: string) {
        this.deletingGroupKey = groupKey;
        this.renderSidebarList();
    },

    cancelDeleteGroup() {
        this.deletingGroupKey = null;
        this.renderSidebarList();
    },

    async confirmDeleteGroup(groupKey: string) {
        const groups = this._groupSessionsByDate(this.sessions);
        const targetGroup = groups.find(g => g.key === groupKey);
        if (!targetGroup || targetGroup.items.length === 0) {
            this.cancelDeleteGroup();
            return;
        }
        const sessionIds = targetGroup.items.map(s => s.id);
        const isActiveInGroup = this.activeSessionId !== null && sessionIds.includes(this.activeSessionId);
        this.deletingGroupKey = null;

        try {
            const resp = await fetch('/api/chat/sessions/bulk-delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ session_ids: sessionIds })
            });
            if (resp.ok) {
                if (isActiveInGroup) {
                    this.activeSessionId = null;
                }
                await this.loadSessions();
                if (window.showToast) {
                    window.showToast(window.i18n ? window.i18n.t('chat_group_delete_success') : "Conversations supprimées !", "success", 2000);
                }
            }
        } catch (e) {
            console.error("[Assistant] Suppression du groupe impossible", e);
            await this.loadSessions();
        }
    },

    async saveSessionRename(sessionId: number, title: string) {
        try {
            const resp = await fetch(`/api/chat/sessions/${sessionId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: title })
            });
            if (resp.ok) {
                const session = this.sessions.find(s => s.id === sessionId);
                if (session) session.title = title;

                this.renderSidebarList();
                return true;
            }
        } catch (e) {
            console.error("[Assistant] Échec du renommage", e);
        }
        return false;
    },

    async regenerateSessionTitle(sessionId: number) {
        if (!sessionId) return;
        try {
            const resp = await fetch(`/api/chat/sessions/${sessionId}/regenerate-title`, { method: 'POST' });
            if (resp.ok) {
                const data = await resp.json();
                const session = this.sessions.find(s => s.id === sessionId);
                if (session) session.title = data.title;
                this.renderSidebarList();
                if (window.showToast) {
                    window.showToast(window.i18n ? window.i18n.t('chat_title_regenerated') : "Titre actualisé !", "info", 2000);
                }
            }
        } catch (e) {
            console.error("[Assistant] Régénération du titre impossible", e);
            this.renderSidebarList();
        }
    },

    async changeSessionRole(newRole: string) {
        const sessionId = this.activeSessionId;
        if (!sessionId) return;
        try {
            const resp = await fetch(`/api/chat/sessions/${sessionId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: newRole })
            });
            if (resp.ok) {
                const session = this.sessions.find(s => s.id === sessionId);
                if (session) session.role = newRole;
                this.renderSidebarList();
                if (sessionId === this.activeSessionId && !this.messages.length) this.renderHistory();
            }
        } catch (e) {
            console.error("[Assistant] Modification du rôle impossible", e);
        }
    },

    async deleteSession(sessionId: number) {
        this.deletingSessionId = sessionId;
        this.renderSidebarList();
    },

    async confirmDeleteSession(sessionId: number) {
        try {
            const resp = await fetch(`/api/chat/sessions/${sessionId}`, {
                method: 'DELETE'
            });
            if (resp.ok) {
                if (this.activeSessionId === sessionId) {
                    this.activeSessionId = null;
                }
                this.deletingSessionId = null;
                await this.loadSessions();
            }
        } catch (e) {
            console.error("[Assistant] Suppression de la conversation impossible", e);
        }
    },

    cancelDeleteSession() {
        this.deletingSessionId = null;
        this.renderSidebarList();
    },

    async loadMessages(isRestore = false) {
        const sessionId = this.activeSessionId;
        if (!sessionId) return;
        try {
            const resp = await fetch(`/api/chat/sessions/${sessionId}/messages?lang=${encodeURIComponent(window.i18n.lang || 'fr')}`);
            if (resp.ok) {
                const data = await resp.json();
                if (this.activeSessionId !== sessionId) return;
                this.messages = data.messages;
                this.compressedContext = data.compressed_context;
                this.lastCompressedMessageId = data.last_compressed_message_id;
                this.bubbleAfterMsgId = data.bubble_after_id || null;
                this.compressionStack = data.compression_stack || null;
                this.isCompressing = data.compressing || false;
                if (data.token_usage) {
                    this.tokenUsage = data.token_usage;
                }
                if (!this._entityCache && this.loadEntityCache) {
                    await this.loadEntityCache();
                }
                this.renderHistory(isRestore);

                // Check compression status if compressing
                this._checkCompressionStatus();

                // Check if the server is still generating a response for this session
                await this._checkAndPollGeneration();
            }
        } catch (e) {
            console.error("[Assistant] Chargement des messages impossible", e);
        }
    },

    async _checkAndPollGeneration() {
        if (!this.activeSessionId) return;
        try {
            const statusResp = await API.get<{generating: boolean}>(`/api/chat/sessions/${this.activeSessionId}/generating`);
            if (statusResp && statusResp.generating) {
                // Show typing indicator as a placeholder AI message if not already present
                if (!this.messages.some(m => m.role === 'assistant' && m.content && m.content.includes('typing-indicator'))) {
                    this.messages.push({
                        role: 'assistant',
                        content: '<div class="typing-indicator"><span></span><span></span><span></span></div>'
                    });
                    this.renderHistory();
                }

                if (this._generationPollTimer) {
                    clearInterval(this._generationPollTimer ?? undefined);
                }
                // Start polling until generation completes
                this._generationPollTimer = window.setInterval(async () => {
                    try {
                        const check = await API.get<{generating: boolean}>(`/api/chat/sessions/${this.activeSessionId}/generating`);
                        if (!check || !check.generating) {
                            clearInterval(this._generationPollTimer ?? undefined);
                            this._generationPollTimer = null;
                            await this.loadMessages();
                        }
                    } catch (e) {
                        clearInterval(this._generationPollTimer ?? undefined);
                        this._generationPollTimer = null;
                    }
                }, 1500);
            }
        } catch (e) {
            console.error("[Assistant] Vérification de la génération impossible", e);
        }
    },

    async saveContextEdit(newContext:string) {
        const sessionId = this.activeSessionId;
        if (!sessionId) return false;
        try {
            const resp = await fetch(`/api/chat/sessions/${sessionId}/context`, {
                method:'PUT', headers:{'Content-Type':'application/json'},
                body:JSON.stringify({compressed_context:newContext})
            });
            if (!resp.ok) return false;
            if (this.activeSessionId === sessionId) {
                this.compressedContext = newContext;
                this.renderHistory();
            }
            return true;
        } catch (error) {
            console.error('[Assistant] Mise à jour du contexte impossible',error);
            return false;
        }
    },

    // Tool emoji map — shared by badges and info panel
    _toolEmojiMap: {
        'get_financial_summary': '💰',
        'get_upcoming_expenses': '🗓️',
        'get_net_worth': '🏦',
        'get_account_balances': '💳',
        'search_transactions': '🔍',
        'get_spending_analytics': '📊',
        'get_budgets_status': '💸',
        'get_recurrence_templates': '🔄',
        'get_net_worth_history': '📉',
        'get_envelopes_impact': '🔮',
        'suggest_transaction_category': '🏷️',
        'forecast_balances_history': '📅',
        'get_monthly_overview': '📋',
        'detect_anomalies_and_subscriptions': '🔎',
        'apply_transaction_correction': '✏️',
        'get_saving_recommendations': '💡',
        'search_similar_past_spends': '📆',
        'generate_csv_export_link': '📥',
        'simulate_loan_amortization': '🏠',
        'get_recent_transactions': '📝',
        'create_budget_envelope': '📁',
        'update_budget_envelope': '✏️',
        'delete_budget_envelope': '🗑️',
        'allocate_savings_funds': '🐷',
        'create_recurrence_template': '🔁',
        'update_recurrence_template': '✏️',
        'close_recurrence_template': '⏹️',
        'delete_recurrence_template': '🗑️',
        'create_category': '🏷️',
        'delete_category': '🗑️',
        'set_predicted_paycheck': '💵',
        'delete_transaction': '🗑️',
        'store_financial_fact': '🧠',
        'forget_financial_fact': '🧹',
        'get_application_knowledge': '📚',
        'audit_transactions_integrity': '🛡️',
        'simulate_financial_scenario': '🔮',
        'get_spending_trends': '📈',
        'get_dashboard_synthesis': '🎛️'
    },


});
