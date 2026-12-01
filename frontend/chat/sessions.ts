import {controllerMethods} from '../controllerMethods';
import type {Session, SidebarState} from './ChatSidebar';

interface ChatSession extends Session {last_activity_at?: string; created_at?: string}
interface Fact {id: number; session_id: number | null; fact_key: string; fact_value: string}
interface Message {role: string; content: string}
interface SessionHost extends Omit<SidebarState, 'groups'> {
    sessions: ChatSession[]; messages: Message[];
    _creatingSession: boolean; _activeAbortController: AbortController | null; _streamDetached: boolean;
    editingContext: boolean; editingMsgId: number | null; confirmDeleteMsgId: number | null;
    autoScrollEnabled: boolean; userHasScrolledUp: boolean; isCompressing: boolean;
    compressedContext: string | null; lastCompressedMessageId: number | null; bubbleAfterMsgId: number | null;
    compressionStack: unknown; tokenUsage: {used: number; limit: number}; _entityCache?: unknown;
    _generationPollTimer: number | null; _menuOutsideListener: ((event: MouseEvent) => void) | null;
    _menuEscListener: ((event: KeyboardEvent) => void) | null;
    renderHistory(restore?: boolean): void; scrollToBottom(): void; updateAutoScrollUI?(): void;
    loadEntityCache?(): Promise<void>; _checkCompressionStatus(): void;
}
function currentUser() {
    return (window.ProfileSessionStorage ?? sessionStorage).getItem('omni_current_user') || '';
}
function profileFacts(user: string) {
    return API.get<Fact[]>('/api/chat/facts' + (user ? '?user_name=' + encodeURIComponent(user) : ''));
}
function setFactPrivacy(sessionId: number | null) {
    const container = document.getElementById('new_fact_private_container');
    const input = document.querySelector<HTMLInputElement>('#new_fact_private');
    if (container && input) {
        container.style.display = sessionId ? 'flex' : 'none';
        input.checked = Boolean(sessionId);
    }
}

export const chatSessions = controllerMethods<SessionHost>()({
    toggleSidebar() {
        const sidebar = document.getElementById('chatSidebar');
        const backdrop = document.getElementById('chatSidebarBackdrop');
        if (sidebar && backdrop) {
            sidebar.classList.toggle('open');
            backdrop.classList.toggle('open');
        }
    },

    toggleInfoPanel() {
        const panel = document.getElementById('chatInfoPanel');
        if (panel) panel.classList.toggle('open');
    },

    toggleMemoryModal() {
        const panel = document.getElementById('chatMemoryPanel');
        if (panel) {
            const isOpen = panel.classList.toggle('open');
            if (isOpen) {
                // Ensure correct default checkbox state and visibility
                setFactPrivacy(this.activeSessionId);
                this.fetchFacts();
            }
        }
    },

    async fetchFacts() {
        const container = document.getElementById('aiMemoryListContainer');
        if (!container) return;

        try {
            const activeUser = currentUser();
            const facts = await profileFacts(activeUser);
            if (!facts || facts.length === 0) {
                container.innerHTML = `
                    <tr>
                        <td colspan="4" style="text-align: center; color: var(--text-muted); padding: 15px;" data-i18n="config_ai_memory_no_facts">
                            ${window.i18n.t('config_ai_memory_no_facts')}
                        </td>
                    </tr>
                `;
                return;
            }

            container.innerHTML = facts.map(f => {
                const scopeLabel = f.session_id
                    ? `<span class="badge" style="background: rgba(51, 102, 255, 0.1); color: var(--accent); font-size: 10px; padding: 2px 6px; border-radius: 4px;">${window.i18n.t('config_ai_memory_scope_session')} (ID: ${f.session_id})</span>`
                    : `<span class="badge" style="background: rgba(0, 200, 83, 0.1); color: var(--color-income); font-size: 10px; padding: 2px 6px; border-radius: 4px;">${window.i18n.t('config_ai_memory_scope_global')}</span>`;

                // Desktop: table row — Mobile: card via CSS classes
                return `
                    <tr id="fact-row-${f.id}" class="ai-memory-row">
                        <td class="ai-memory-cell-key" data-label="${window.i18n.t('config_ai_memory_col_key')}">${window.escapeHtml(f.fact_key)}</td>
                        <td class="ai-memory-cell-val" data-label="${window.i18n.t('config_ai_memory_col_value')}">
                            <input type="text" id="fact-input-${f.id}" class="inline-input ai-memory-input" value="${window.escapeHtml(f.fact_value)}" onchange="window.ChatView.saveFactInline(${f.id})">
                        </td>
                        <td class="ai-memory-cell-scope" data-label="${window.i18n.t('config_ai_memory_col_scope')}">${scopeLabel}</td>
                        <td class="ai-memory-cell-action">
                            <button class="btn btn-secondary ai-memory-del-btn" onclick="window.ChatView.deleteFact(${f.id})">
                                🗑️ ${window.i18n.t('config_ai_memory_btn_delete')}
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');
        } catch (e) {
            console.error("[Assistant] Lecture des faits impossible", e);
        }
    },

    async saveFactInline(id: number) {
        const input = document.getElementById(`fact-input-${id}`) as HTMLInputElement | null;
        if (!input) return;

        try {
            const activeUser = currentUser();
            const facts = await profileFacts(activeUser);
            const fact = facts.find(f => f.id === id);
            if (!fact) return;

            await API.post('/api/chat/facts', {
                fact_key: fact.fact_key,
                fact_value: input.value,
                session_id: fact.session_id,
                private_to_session: !!fact.session_id,
                user_name: activeUser
            });
            showToast("Mémoire mise à jour !", "success", 2000);
            this.fetchFacts();
        } catch (e) {
            console.error("[Assistant] Enregistrement du fait impossible", e);
            showToast("Erreur de sauvegarde", "error", 2000);
        }
    },

    async deleteFact(id: number) {
        if (!confirm("Voulez-vous vraiment oublier cette information ?")) return;
        try {
            await API.del(`/api/chat/facts/${id}`);
            showToast("Information oubliée !", "success", 2000);
            this.fetchFacts();
        } catch (e) {
            console.error("[Assistant] Suppression du fait impossible", e);
            showToast("Erreur de suppression", "error", 2000);
        }
    },

    async addFactManual() {
        const keyInput = document.getElementById('new_fact_key') as HTMLInputElement | null;
        const valInput = document.getElementById('new_fact_value') as HTMLInputElement | null;
        const privateCheckbox = document.getElementById('new_fact_private') as HTMLInputElement | null;
        if (!keyInput || !valInput) return;

        const key = keyInput.value.trim();
        const val = valInput.value.trim();
        if (!key || !val) {
            showToast("Veuillez remplir la clé et la valeur.", "error", 2000);
            return;
        }

        try {
            const activeUser = currentUser();
            const privateToSession = privateCheckbox ? privateCheckbox.checked : false;

            await API.post('/api/chat/facts', {
                fact_key: key,
                fact_value: val,
                session_id: privateToSession ? this.activeSessionId : null,
                private_to_session: privateToSession,
                user_name: activeUser
            });
            keyInput.value = '';
            valInput.value = '';
            showToast("Fait ajouté !", "success", 2000);
            this.fetchFacts();
        } catch (e) {
            console.error("[Assistant] Ajout du fait impossible", e);
            showToast("Erreur d'ajout", "error", 2000);
        }
    },

    populateInfoToolsList() {
        const container = document.getElementById('chatInfoToolsList');
        if (!container) return;

        const groups = [
            {
                emoji: '📊',
                name: window.i18n.t('chat_group_analysis_name') || 'Analyse & Soldes',
                access: 'readonly',
                desc: window.i18n.t('chat_group_analysis_desc') || 'Consultation en temps réel du reste à vivre, du calendrier des dépenses à venir, du patrimoine net global, des soldes de comptes bancaires et de l\'état d\'avancement des enveloppes budgétaires.',
                tools: 'get_financial_summary, get_upcoming_expenses, get_spending_trends, get_dashboard_synthesis, get_monthly_overview, get_net_worth, get_account_balances, get_spending_analytics, get_budgets_status, get_recurrence_templates, get_net_worth_history, get_recent_transactions'
            },
            {
                emoji: '🔍',
                name: window.i18n.t('chat_group_search_name') || 'Recherche & Classification',
                access: 'readonly',
                desc: window.i18n.t('chat_group_search_desc') || 'Recherche d\'opérations multicritères, audit de cohérence, suggestion intelligente de catégories, détection d\'anomalies ou abonnements et génération d\'exports CSV.',
                tools: 'search_transactions, search_similar_past_spends, suggest_transaction_category, detect_anomalies_and_subscriptions, audit_transactions_integrity, generate_csv_export_link'
            },
            {
                emoji: '📈',
                name: window.i18n.t('chat_group_simulation_name') || 'Simulations & Projections',
                access: 'readonly',
                desc: window.i18n.t('chat_group_simulation_desc') || 'Projections de solde à 30/60/90 jours, simulation de scénarios What-If, impact d\'un achat sur un budget, calcul d\'amortissement de prêt et préconisations d\'épargne.',
                tools: 'forecast_balances_history, simulate_financial_scenario, get_envelopes_impact, simulate_loan_amortization, get_saving_recommendations'
            },
            {
                emoji: '📚',
                name: window.i18n.t('chat_group_knowledge_name') || 'Documentation & Connaissances',
                access: 'readonly',
                desc: window.i18n.t('chat_group_knowledge_desc') || 'Consultation des règles financières OmniBank, formules exactes (reste à vivre, cadence), cycles de paie, enveloppes dynamiques EMA et fonctionnement de l\'Auto-Pilote.',
                tools: 'get_application_knowledge'
            },
            {
                emoji: '⚡',
                name: window.i18n.t('chat_group_write_name') || 'Actions & Modifications',
                access: 'validation',
                desc: window.i18n.t('chat_group_write_desc') || 'Création, modification et suppression d\'enveloppes de budget, charges récurrentes, tirelires, enregistrement de virements prévisionnels et déclenchement du relevé bancaire en ligne. (Actions locales soumises à votre validation, réversibles à 100% via l\'historique).',
                tools: 'apply_transaction_correction, delete_transaction, create_planned_transfer, trigger_bank_sync, create_budget_envelope, update_budget_envelope, delete_budget_envelope, allocate_savings_funds, create_recurrence_template, update_recurrence_template, close_recurrence_template, delete_recurrence_template, create_category, delete_category, set_predicted_paycheck'
            },
            {
                emoji: '🧠',
                name: window.i18n.t('chat_group_memory_name') || 'Mémoire',
                access: 'memory',
                desc: window.i18n.t('chat_group_memory_desc') || 'Mémorisation et oubli de faits financiers persistants à travers les conversations (loyer, objectifs d\'épargne, événements récurrents…).',
                tools: 'store_financial_fact, forget_financial_fact'
            }
        ];


        const rows = groups.map(g => {
            const i18nKey = g.access === 'validation' ? 'chat_info_access_validation'
                          : g.access === 'memory'     ? 'chat_info_access_memory'
                          :                             'chat_info_access_readonly';
            const accessBadge = `<span class="access-badge badge-${g.access}">
                ${window.i18n.t(i18nKey)}
            </span>`;


            const toolsHtml = g.tools.split(', ').map(t => {
                const toolLabel = (window.i18n && window.i18n.t(`tool_${t}`)) || t;
                const toolDesc = (window.i18n && window.i18n.t(`tool_${t}_desc`)) || toolLabel;
                return `<code title="${window.escapeHtml(toolDesc)}" class="chat-info-tool-code">${toolLabel}</code>`;
            }).join(' ');

            // Card layout (works both on desktop and mobile via CSS)
            return `<div class="chat-info-group-card">
                <div class="chat-info-group-header">
                    <span class="chat-info-group-emoji">${g.emoji}</span>
                    <div class="chat-info-group-meta">
                        <strong class="chat-info-group-name">${window.escapeHtml(g.name)}</strong>
                        ${accessBadge}
                    </div>
                </div>
                <p class="chat-info-group-desc">${window.escapeHtml(g.desc)}</p>
                <div class="chat-info-group-tools">${toolsHtml}</div>
            </div>`;
        }).join('');

        container.innerHTML = `<div class="chat-info-groups-list">${rows}</div>`;
    },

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

        this.activeSessionId = sessionId;
        this.closeSessionMenu();
        if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem('chatActiveSessionId', String(sessionId));
        else sessionStorage.setItem('chatActiveSessionId', String(sessionId));
        this.editingContext = false;
        this.editingMsgId = null;
        this.confirmDeleteMsgId = null;

        // Close drawer if on mobile
        const sidebar = document.getElementById('chatSidebar');
        const backdrop = document.getElementById('chatSidebarBackdrop');
        if (sidebar?.classList.contains('open')) {
            sidebar.classList.remove('open');
            backdrop?.classList.remove('open');
        }

        const session = this.sessions.find(s => s.id === sessionId);
        if (session) {
            const titleHeader = document.getElementById('chatSessionActiveTitle');
            if (titleHeader) titleHeader.textContent = session.title;

            const roleSelect = document.getElementById('chatRoleSelect') as HTMLSelectElement | null;
            if (roleSelect) roleSelect.value = session.role;
        }

        // Refresh facts modal if open
        const panel = document.getElementById('chatMemoryPanel');
        if (panel && panel.classList.contains('open')) {
            setFactPrivacy(this.activeSessionId);
            this.fetchFacts();
        }

        if (this.autoScrollEnabled) {
            this.userHasScrolledUp = false;
        }
        this.renderSidebarList();
        await this.loadMessages(isRestore);
        if (this.autoScrollEnabled && !isRestore) {
            this.scrollToBottom();
        }
        this.updateAutoScrollUI?.();
    },

    async createNewSession() {
        this.closeSessionMenu();
        const roleSelect = document.getElementById('chatRoleSelect') as HTMLSelectElement | null;
        const selectedRole = roleSelect ? roleSelect.value : 'advisor';

        try {
            const resp = await fetch('/api/chat/sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: selectedRole })
            });
            if (resp.ok) {
                const newSession = await resp.json();
                this.activeSessionId = newSession.id;
                this._creatingSession = true;
                await this.loadSessions();
                await this.selectSession(newSession.id);
                this._creatingSession = false;
            }
        } catch (e) {
            console.error("[Assistant] Création de la conversation impossible", e);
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
            renamingSessionId: this.renamingSessionId,
            openMenuSessionId: this.openMenuSessionId,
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

    toggleSessionMenu(event: Pick<Event, "preventDefault" | "stopPropagation">, sessionId: number) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        if (this.openMenuSessionId === sessionId) {
            this.closeSessionMenu();
            return;
        }
        this.openMenuSessionId = sessionId;
        this.renderSidebarList();

        if (!this._menuOutsideListener) {
            this._menuOutsideListener = (evt) => {
                const menu = document.getElementById(`session-dropdown-${this.openMenuSessionId}`);
                const btn = document.getElementById(`session-more-btn-${this.openMenuSessionId}`);
                if (menu && evt.target instanceof Node && !menu.contains(evt.target) && (!btn || !btn.contains(evt.target))) {
                    this.closeSessionMenu();
                }
            };
            this._menuEscListener = (evt) => {
                if (evt.key === 'Escape') {
                    this.closeSessionMenu();
                }
            };
            setTimeout(() => {
                if (this._menuOutsideListener) document.addEventListener('click', this._menuOutsideListener);
                if (this._menuEscListener) document.addEventListener('keydown', this._menuEscListener);
            }, 10);
        }
    },

    closeSessionMenu() {
        if (this.openMenuSessionId !== null) {
            this.openMenuSessionId = null;
            this.renderSidebarList();
        }
        if (this._menuOutsideListener) {
            document.removeEventListener('click', this._menuOutsideListener);
            if (this._menuEscListener) document.removeEventListener('keydown', this._menuEscListener);
            this._menuOutsideListener = null;
            this._menuEscListener = null;
        }
    },

    onMenuRegenerateTitle(sessionId: number) {
        this.closeSessionMenu();
        this.regenerateSessionTitle(sessionId);
    },

    onMenuRename(sessionId: number) {
        this.closeSessionMenu();
        this.startRenameSession(sessionId);
    },

    onMenuDelete(sessionId: number) {
        this.closeSessionMenu();
        this.deleteSession(sessionId);
    },

    startRenameSession(sessionId: number) {
        this.renamingSessionId = sessionId;
        this.renderSidebarList();
    },

    cancelRenameSession() {
        this.renamingSessionId = null;
        this.renderSidebarList();
    },

    handleRenameKey(event: KeyboardEvent, sessionId: number) {
        if (event.key === 'Enter') {
            event.preventDefault();
            this.saveSessionRename(sessionId);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            this.cancelRenameSession();
        }
    },

    async saveSessionRename(sessionId: number) {
        const input = document.getElementById(`rename-input-${sessionId}`) as HTMLInputElement | null;
        const title = input ? input.value.trim() : '';
        if (!title) {
            this.cancelRenameSession();
            return;
        }

        try {
            const resp = await fetch(`/api/chat/sessions/${sessionId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: title })
            });
            if (resp.ok) {
                const session = this.sessions.find(s => s.id === sessionId);
                if (session) session.title = title;

                if (sessionId === this.activeSessionId) {
                    const titleHeader = document.getElementById('chatSessionActiveTitle');
                    if (titleHeader) titleHeader.textContent = title;
                }
                this.renamingSessionId = null;
                this.renderSidebarList();
            } else {
                this.cancelRenameSession();
            }
        } catch (e) {
            console.error("[Assistant] Renommage de la conversation impossible", e);
            this.cancelRenameSession();
        }
    },

    async regenerateSessionTitle(sessionId: number) {
        if (!sessionId) return;
        const btn = document.getElementById(`session-more-btn-${sessionId}`);
        const headerBtn = document.getElementById('chatHeaderRegenBtn');
        if (btn) btn.textContent = '⏳';
        if (headerBtn && sessionId === this.activeSessionId) headerBtn.textContent = '⏳';

        try {
            const resp = await fetch(`/api/chat/sessions/${sessionId}/regenerate-title`, { method: 'POST' });
            if (resp.ok) {
                const data = await resp.json();
                const session = this.sessions.find(s => s.id === sessionId);
                if (session) session.title = data.title;
                if (sessionId === this.activeSessionId) {
                    const titleHeader = document.getElementById('chatSessionActiveTitle');
                    if (titleHeader) titleHeader.textContent = data.title;
                }
                this.renderSidebarList();
                if (window.showToast) {
                    window.showToast(window.i18n ? window.i18n.t('chat_title_regenerated') : "Titre actualisé !", "info", 2000);
                }
            }
        } catch (e) {
            console.error("[Assistant] Régénération du titre impossible", e);
            this.renderSidebarList();
        } finally {
            if (btn) btn.textContent = '⋮';
            if (headerBtn) headerBtn.textContent = '🪄';
        }
    },

    regenerateActiveSessionTitle() {
        if (this.activeSessionId) {
            this.regenerateSessionTitle(this.activeSessionId);
        }
    },

    startRenameActiveSession() {
        if (this.activeSessionId) {
            this.startRenameSession(this.activeSessionId);
        }
    },

    async changeSessionRole(newRole: string) {
        if (!this.activeSessionId) return;
        try {
            const resp = await fetch(`/api/chat/sessions/${this.activeSessionId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: newRole })
            });
            if (resp.ok) {
                const session = this.sessions.find(s => s.id === this.activeSessionId);
                if (session) session.role = newRole;
                this.renderSidebarList();
                if (!this.messages || !this.messages.length) this.renderHistory();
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
        if (!this.activeSessionId) return;
        try {
            const resp = await fetch(`/api/chat/sessions/${this.activeSessionId}/messages?lang=${encodeURIComponent(window.i18n.lang || 'fr')}`);
            if (resp.ok) {
                const data = await resp.json();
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

    async saveContextEdit() {
        const textarea = document.getElementById('editContextTextarea') as HTMLTextAreaElement | null;
        if (!textarea) return;

        const newContext = textarea.value.trim();
        try {
            const resp = await fetch(`/api/chat/sessions/${this.activeSessionId}/context`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ compressed_context: newContext })
            });
            if (resp.ok) {
                this.compressedContext = newContext;
                this.editingContext = false;
                this.renderHistory();
            }
        } catch (e) {
            console.error("[Assistant] Mise à jour du contexte impossible", e);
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
