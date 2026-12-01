// static/js/views/chat/chat_renderer.js — Moteur de rendu des messages (Markdown, KaTeX, Bulles & Historique)
window.ChatView = Object.assign(window.ChatView || {}, {
    startEditMessage(msgId) {
        // Find bubble element and record its width to lock it
        const bubbleIndex = this.messages.findIndex(m => m.id === msgId);
        const bubbleEl = document.getElementById(`msg-${bubbleIndex}`);
        let recordedWidth = null;
        if (bubbleEl) {
            recordedWidth = bubbleEl.offsetWidth;
        }

        this.editingMsgId = msgId;
        this.renderHistory();

        if (recordedWidth && bubbleEl) {
            // Re-fetch bubble element now that it's re-rendered in edit mode
            const editBubbleEl = document.getElementById(`msg-${bubbleIndex}`);
            if (editBubbleEl) {
                editBubbleEl.style.width = recordedWidth + 'px';
            }
        }

        const textarea = document.getElementById(`editMsgTextarea-${msgId}`);
        textarea?.focus();
    },

    async saveEditedMessage(msgId) {
        const textarea = document.getElementById(`editMsgTextarea-${msgId}`);
        if (!textarea) return;

        const newContent = textarea.value.trim();
        if (!newContent) return;

        this.editingMsgId = null;
        
        // Truncate messages starting from the edited message index to match backend logic
        const msgIndex = this.messages.findIndex(m => m.id === msgId);
        if (msgIndex !== -1) {
            this.messages = this.messages.slice(0, msgIndex);
        }
        
        this.messages.push({ role: 'user', content: newContent });
        this.messages.push({ role: 'assistant', content: '<div class="typing-indicator"><span></span><span></span><span></span></div>' });
        const aiMsgIndex = this.messages.length - 1;
        this.renderHistory();

        const sendBtn = document.getElementById('chatSendBtn');
        const input = document.getElementById('chatInput');
        if (sendBtn) {
            sendBtn.classList.add('btn-stop');
            sendBtn.textContent = window.i18n.t('chat_btn_stop');

            sendBtn.disabled = false;
        }
        if (input) input.disabled = true;

        if (window.app && typeof window.app.setFastNotificationsPolling === 'function') {
            window.app.setFastNotificationsPolling(true);
        }
        try {
            this._activeAbortController = new AbortController();
            const response = await fetch(`/api/chat/messages/${msgId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content: newContent }),
                signal: this._activeAbortController.signal
            });
            await this.handleStreamingResponse(response, aiMsgIndex);
            this._activeAbortController = null;
        } catch (e) {
            this._activeAbortController = null;
            if (this._stopRequested || e.name === 'AbortError' || (e.message && (e.message.includes('aborted') || e.message.includes('cancel')))) {
                console.log('[Chat] Edit response aborted by user');
                return;
            }
            console.error(e);
            this.messages[aiMsgIndex].content = `*${window.i18n.t('chat_error_connection') || "Erreur de connexion"}: ${e.message}*`;
            this.messages[aiMsgIndex]._isError = true;
            this.renderHistory();
        } finally {
            if (window.app && typeof window.app.setFastNotificationsPolling === 'function') {
                window.app.setFastNotificationsPolling(false);
            }
            if (sendBtn) {
                sendBtn.disabled = false;
                sendBtn.classList.remove('btn-stop');
                sendBtn.textContent = window.i18n.t('chat_btn_send');

            }
            if (input) {
                input.disabled = false;
                input.focus();
            }
            if (this._stopRequested) {
                if (aiMsgIndex >= 0 && this.messages && this.messages[aiMsgIndex]) {
                    const stopMsg = window.i18n.t('chat_generation_stopped') || 'Generation stopped';
                    const cur = this.messages[aiMsgIndex].content || '';
                    this.messages[aiMsgIndex].content = (cur.includes('typing-indicator') || !cur.trim() ? '' : cur + '\n\n') + '🛑 _' + stopMsg + '_';
                    this.messages[aiMsgIndex].status = null;
                    delete this.messages[aiMsgIndex]._isError;
                    this._stopRequested = false;
                    this.renderHistory();

                    try {
                        await API.post(`/api/chat/sessions/${this.activeSessionId}/system-message`, {
                            content: this.messages[aiMsgIndex].content,
                            role: "assistant",
                            update_last_assistant: true
                        });
                    } catch (e) { console.error("Failed to persist cancel:", e); }
                    await this.loadMessages();
                }
            } else {
                const hasError = !!this.messages[aiMsgIndex]._isError;
                if (hasError) {
                    // Persist error message to DB so it survives F5
                    try {
                        await API.post(`/api/chat/sessions/${this.activeSessionId}/system-message`, {
                            content: this.messages[aiMsgIndex].content,
                            role: "assistant"
                        });
                    } catch (e) { console.error("Failed to persist error:", e); }
                }
                await this.loadMessages();
            }
        }
    },

    deleteMessage(msgId) {
        this.confirmDeleteMsgId = msgId;
        this.renderHistory();
    },

    async executeDeleteMessage(msgId) {
        this.confirmDeleteMsgId = null;
        try {
            const resp = await fetch(`/api/chat/messages/${msgId}`, {
                method: 'DELETE'
            });
            if (resp.ok) {
                await this.loadMessages();
            }
        } catch (e) {
            console.error("Error deleting message:", e);
        }
    },

    cancelDeleteMessage() {
        this.confirmDeleteMsgId = null;
        this.renderHistory();
    },

    async switchMessageVariant(msgId, variantIndex) {
        const msg = this.messages ? this.messages.find(m => m.id === msgId) : null;
        if (!msg || !msg.variants || variantIndex === msg.active_variant_index) return;

        try {
            const resp = await fetch(`/api/chat/messages/${msgId}/variant`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ variant_index: variantIndex })
            });
            if (resp.ok) {
                const data = await resp.json();
                msg.active_variant_index = data.active_variant_index;
                msg.content = data.content;
                this.renderHistory();
            }
        } catch (e) {
            console.error('[Chat] Failed to switch variant:', e);
        }
    },

    async deleteMessageVariant(msgId, variantIndex) {
        const msg = this.messages ? this.messages.find(m => m.id === msgId) : null;
        if (!msg || !msg.variants || msg.variants.length <= 1) return;

        const confirmMsg = window.i18n ? window.i18n.t('chat_variant_delete_confirm') : 'Voulez-vous supprimer cette version de la réponse ?';
        if (!window.confirm(confirmMsg)) return;

        try {
            const resp = await fetch(`/api/chat/messages/${msgId}/variants/${variantIndex}`, {
                method: 'DELETE'
            });
            if (resp.ok) {
                const data = await resp.json();
                msg.variants.splice(variantIndex, 1);
                msg.active_variant_index = data.active_variant_index;
                msg.content = data.content;
                this.renderHistory();
            }
        } catch (e) {
            console.error('[Chat] Failed to delete variant:', e);
        }
    },


    renderMath() {
        // Point d'entrée post-rendu commun (historique + streaming) : hydrate aussi les mini-diffs des cartes d'action
        if (typeof this.hydrateActionDiffs === 'function') this.hydrateActionDiffs();
        if (window.renderMathInElement) {
            renderMathInElement(document.getElementById('chatMessages'), {
                delimiters: [
                    {left: "$$", right: "$$", display: true},
                    {left: "\\[", right: "\\]", display: true},
                    {left: "$", right: "$", display: false},
                    {left: "\\(", right: "\\)", display: false}
                ]
            });
        }
    },

    get autoScrollEnabled() {
        if (this._autoScrollEnabled === undefined) {
            try {
                const stored = localStorage.getItem('chat_autoscroll_enabled');
                this._autoScrollEnabled = stored !== 'false';
            } catch (_) {
                this._autoScrollEnabled = true;
            }
        }
        return this._autoScrollEnabled;
    },

    set autoScrollEnabled(val) {
        this._autoScrollEnabled = !!val;
        try {
            localStorage.setItem('chat_autoscroll_enabled', this._autoScrollEnabled ? 'true' : 'false');
        } catch (_) {}
    },

    updateAutoScrollUI() {
        const container = document.getElementById('chatAutoScrollContainer');
        const toggle = document.getElementById('chatAutoScrollToggle');
        const text = document.getElementById('chatAutoScrollText');
        if (!container || !toggle || !text) return;

        toggle.checked = this.autoScrollEnabled;

        if (!this.autoScrollEnabled) {
            container.classList.remove('debraye');
            container.classList.add('disabled');
            container.title = window.i18n ? window.i18n.t('chat_autoscroll_tooltip_disabled') : "Auto-scroll désactivé — Aucun défilement automatique";
            text.textContent = window.i18n ? window.i18n.t('chat_autoscroll_disabled') : "Auto-scroll : Off";
        } else if (this.userHasScrolledUp) {
            container.classList.add('debraye');
            container.classList.remove('disabled');
            container.title = window.i18n ? window.i18n.t('chat_autoscroll_tooltip_debraye') : "Auto-scroll débrayé par défilement manuel — Cliquez pour réaligner";
            text.textContent = window.i18n ? window.i18n.t('chat_autoscroll_debraye') : "Auto-scroll (débrayé)";
        } else {
            container.classList.remove('debraye', 'disabled');
            container.title = window.i18n ? window.i18n.t('chat_autoscroll_tooltip_active') : "Auto-scroll actif lors de la génération";
            text.textContent = window.i18n ? window.i18n.t('chat_autoscroll_active') : "Auto-scroll";
        }
    },

    toggleAutoScroll(enabled) {
        this.autoScrollEnabled = !!enabled;
        if (this.autoScrollEnabled) {
            this.userHasScrolledUp = false;
            this.scrollToBottom(true);
        }
        this.updateAutoScrollUI();
    },

    onAutoScrollTextClick(e) {
        if (this.autoScrollEnabled && this.userHasScrolledUp) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }
            this.reengageAutoScroll();
        }
    },

    disengageAutoScroll() {
        if (!this.userHasScrolledUp) {
            this.userHasScrolledUp = true;
            this.updateAutoScrollUI();
        }
        this._lastUserScrollUpTime = Date.now();
    },

    reengageAutoScroll() {
        this.autoScrollEnabled = true;
        this.userHasScrolledUp = false;
        this._lastUserScrollUpTime = 0;
        this.scrollToBottom(true);
        this.updateAutoScrollUI();
    },

    _suppressScrollDetect(ms = 80) {
        this._ignoreScrollUntil = Date.now() + ms;
    },

    scrollToBottom(force = false) {
        if (!force && (!this.autoScrollEnabled || this.userHasScrolledUp)) return;
        const container = document.getElementById('chatMessages');
        if (container) {
            this._isProgrammaticScroll = true;
            container.scrollTop = container.scrollHeight;
            clearTimeout(this._programmaticScrollTimer);
            this._programmaticScrollTimer = setTimeout(() => {
                this._isProgrammaticScroll = false;
            }, 60);
        }
    },

    askDefaultQuestion() {
        const session = this.sessions.find(s => s.id === this.activeSessionId);
        const role = session ? session.role : 'advisor';
        const input = document.getElementById('chatInput');
        if (!input) return;
        
        if (role === 'advisor') {
            input.value = window.i18n.t('chat_report_advisor');
        } else if (role === 'simulator') {
            input.value = window.i18n.t('chat_report_simulator');
        } else if (role === 'alerts') {
            input.value = window.i18n.t('chat_report_alerts');
        } else if (role === 'optimizer') {
            input.value = window.i18n.t('chat_report_optimizer');
        } else if (role === 'budget_planner') {
            input.value = window.i18n.t('chat_report_budget_planner');
        } else if (role === 'forecaster') {
            input.value = window.i18n.t('chat_report_forecaster');
        } else if (role === 'auditor') {
            input.value = window.i18n.t('chat_report_auditor');
        }
        
        this.sendMessage();
    },

    navigateToRecurrences(recId, recName) {
        const popover = document.getElementById('aiEntityPopover');
        if (popover) { popover.style.display = 'none'; popover.classList.remove('visible'); }
        if (window.app) {
            if (window.RecurrenceView) {
                if (recId) window.RecurrenceView._pendingHighlightTemplateId = recId;
                if (recName) window.RecurrenceView.searchQuery = recName;
            }
            window.app.loadView('recurrences');
        }
    },

    navigateToTransaction(txId, txDescription, dateOperation = null) {
        const popover = document.getElementById('aiEntityPopover');
        if (popover) { popover.style.display = 'none'; popover.classList.remove('visible'); }
        if (window.app) {
            if (window.AllOperationsView) {
                const pending = { search: txDescription || '', backToView: 'chat' };
                if (dateOperation) {
                    pending.monthKey = dateOperation.substring(0, 7);
                }
                window.AllOperationsView.pendingFilter = pending;
            }
            window.app.loadView('all_operations');
        }
    },

    // Même règle que le serveur (announces_prepared_action) : le texte affirme avoir préparé une action
    _PROMISE_RE: /\bj['’]ai (?:également |aussi )?prépar[ée]|\bje (?:vous )?(?:ai |viens d['’])?prépar[ée]|valider ci-dessous|\bi(?: have|'ve) (?:also )?prepared\b|validate (?:it |them )?below|review and (?:validate|confirm)/i,

    _hasPromisedAction(rawContent) {
        if (!rawContent || typeof rawContent !== 'string') return false;
        if (rawContent.includes('🛑')) return false;
        // « Souhaitez-vous que je prépare… ? » propose une action, elle ne l'annonce pas
        return this._PROMISE_RE.test(rawContent.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\bque je (?:vous )?prépare\b/gi, ''));
    },

    async recoverActionsForMessage(msgId, btnElement = null) {
        if (!msgId) return;
        if (btnElement) {
            btnElement.disabled = true;
            btnElement.innerHTML = `<span class="spinner-border-sm" style="width:12px; height:12px; border:2px solid; border-right-color:transparent; border-radius:50%; animation:spin 0.7s linear infinite; display:inline-block;"></span> <span>${window.i18n.t('budget_loading') || 'Extraction...'}</span>`;
        }

        try {
            const res = await API.post(`/api/chat/messages/${msgId}/recover-actions?lang=${encodeURIComponent(window.i18n.lang || 'fr')}`);
            if (res && res.ok && res.actions && res.actions.length > 0) {
                // Update message in memory
                const msg = (this.messages || []).find(m => m.id === msgId);
                if (msg) {
                    msg.content = res.new_content;
                }
                const succMsg = window.i18n ? window.i18n.tp('chat_action_recovery_success', { count: res.actions.length }) : `${res.actions.length} action(s) générée(s) avec succès`;
                if (window.showToast) window.showToast(succMsg, 'success');
                // Re-render history reactively (Zero F5)
                this.renderHistory();
            } else {
                const emptyMsg = window.i18n ? window.i18n.t('chat_action_recovery_empty') : "Aucune action spécifique n'a pu être extraite du message.";
                if (window.showToast) window.showToast(emptyMsg, 'warning');
                if (btnElement) {
                    btnElement.disabled = false;
                    btnElement.innerHTML = `<span>🪄</span> <span>${window.i18n ? window.i18n.t('chat_btn_recover_action') : "Générer les cartes d'actions"}</span>`;
                }
            }
        } catch (e) {
            console.error('[Chat] Error recovering actions:', e);
            if (window.showToast) window.showToast(e.message || "Erreur lors de la récupération des actions", "error");
            if (btnElement) {
                btnElement.disabled = false;
                btnElement.innerHTML = `<span>🪄</span> <span>${window.i18n ? window.i18n.t('chat_btn_recover_action') : "Générer les cartes d'actions"}</span>`;
            }
        }
    },

    navigateToBudget(budgetId, budgetName, year, month) {
        const popover = document.getElementById('aiEntityPopover');
        if (popover) { popover.style.display = 'none'; popover.classList.remove('visible'); }
        if (window.app) {
            if (window.BudgetsView) {
                window.BudgetsView.backToView = 'chat';
                if (year && month) {
                    const targetMonth = `${year}-${String(month).padStart(2, '0')}`;
                    window.BudgetsView.monthlyMonth = targetMonth;
                    if (window.ProfileStorage) {
                        ProfileStorage.set('budget_monthly_month', targetMonth);
                    }
                }
            }
            window.app.loadView('budgets');
            setTimeout(() => {
                const backBtn = document.getElementById('btnBudgetsBackToSource');
                if (backBtn) {
                    backBtn.classList.add('visible');
                    backBtn.style.display = 'inline-flex';
                }
                if (window.BudgetsView && typeof window.BudgetsView.showDetail === 'function') {
                    window.BudgetsView.showDetail(budgetId, budgetName, year, month);
                }
            }, 250);
        }
    },

    navigateToHistory(searchTerm, snapshotContext = null) {
        const popover = document.getElementById('aiEntityPopover');
        if (popover) { popover.style.display = 'none'; popover.classList.remove('visible'); }
        if (window.app) {
            if (window.AllOperationsView) {
                const isBudget = this._entityCache?.budgets?.some(b => b.name.toLowerCase() === searchTerm.toLowerCase());
                const pending = isBudget
                    ? { budgetEnvelopeName: searchTerm, backToView: 'chat' }
                    : { search: searchTerm, category: searchTerm, backToView: 'chat' };

                if (snapshotContext?.is_yearly) {
                    pending.budgetEnvelopeName = searchTerm;
                    delete pending.monthKey;
                } else if (snapshotContext?.snapshot_year && snapshotContext?.snapshot_month) {
                    const y = snapshotContext.snapshot_year;
                    const m = String(snapshotContext.snapshot_month).padStart(2, '0');
                    pending.monthKey = `${y}-${m}`;
                } else if (snapshotContext?.snapshot_date) {
                    pending.monthKey = snapshotContext.snapshot_date.substring(0, 7);
                }

                window.AllOperationsView.pendingFilter = pending;
            }
            window.app.loadView('all_operations');
        }
    },

    // Starter questions shown on an empty conversation, adapted to its role (click = send)
    _renderStarterQuestions() {
        const session = (this.sessions || []).find(s => s.id === this.activeSessionId);
        const roles = ['advisor', 'simulator', 'alerts', 'optimizer', 'budget_planner', 'forecaster', 'auditor'];
        const role = roles.includes(session && session.role) ? session.role : 'advisor';
        const chips = [1, 2, 3, 4].map(n => {
            const key = `chat_starter_${role}_${n}`;
            const text = window.i18n.t(key);
            if (!text || text === key) return '';
            return `<button type="button" class="chat-suggestion-chip chat-starter-chip" data-prompt="${window.escapeHtml(text)}">
                        <span class="chat-suggestion-chip-text">${window.escapeHtml(text)}</span>
                    </button>`;
        }).join('');
        return `
            <div class="chat-starters">
                <p class="chat-starters-title">${window.escapeHtml(window.i18n.t('chat_starters_title'))}</p>
                <p class="chat-starters-hint">${window.escapeHtml(window.i18n.t('chat_starters_hint'))}</p>
                <div class="chat-starters-list">${chips}</div>
            </div>`;
    },

    _formatToolFallback(t) {
        if (!t) return 'Outil';
        let clean = t.startsWith('tool_') ? t.substring(5) : t;
        return clean.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    },

    sendQuickSuggestion(promptText) {
        if (!promptText) return;
        if (this.isStreaming || this._streamReader || window.ChatView?.isStreaming || window.ChatView?._streamReader) return;
        const input = document.getElementById('chatInput');
        if (!input) return;
        input.value = promptText;
        if (typeof this.sendMessage === 'function') {
            this.sendMessage();
        } else if (window.ChatView && typeof window.ChatView.sendMessage === 'function') {
            window.ChatView.sendMessage();
        }
    }
});


