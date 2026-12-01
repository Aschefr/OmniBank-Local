// static/js/views/chat/chat_renderer.js — Moteur de rendu des messages (Markdown, KaTeX, Bulles & Historique)
window.ChatView = Object.assign(window.ChatView || {}, {
    renderHistory(isRestore = false) {
        const container = document.getElementById('chatMessages');
        if (!container) return;

        let html = '';

        // Build context bubble HTML for each historical stack entry + the current context
        // Parse stack entries (prior compressions)
        let stackEntries = [];
        if (this.compressionStack) {
            try { stackEntries = JSON.parse(this.compressionStack); } catch (e) {}
        }

        // Collect all bubbles with their anchor position
        let bubbles = [];

        // Stack entries are read-only (historical)
        stackEntries.forEach((entry, idx) => {
            // Même ratio que le serveur (TEXT_CHARS_PER_TOKEN)
            const tokenEstimate = Math.ceil((entry.context || '').length / 3.6);
            bubbles.push({
                after_id: entry.after_id,
                html: `
                    <div class="context-bubble context-bubble-stack" id="context-bubble-stack-${idx}">
                        <div class="context-bubble-header" onclick="event.stopPropagation();">
                            <div class="context-bubble-title">
                                <span>▶ 🗜️ ${window.i18n.t('chat_context_collapsed')} (${tokenEstimate} tokens) · ${window.i18n.t('chat_context_superseded')}</span>
                            </div>
                        </div>
                        <div class="context-bubble-body open">
                            <div class="context-bubble-text">${window.escapeHtml(entry.context)}</div>
                        </div>
                    </div>
                `
            });
        });

        // Current context (latest, editable)
        if (this.compressedContext !== null && this.compressedContext !== undefined) {
            const tokenEstimate = Math.ceil(this.compressedContext.length / 3.6);
            const bubbleOpen = this.contextBubbleOpen || this.editingContext;
            const anchorId = this.bubbleAfterMsgId || this.lastCompressedMessageId;
            bubbles.push({
                after_id: anchorId,
                isCurrent: true,
                html: `
                    <div class="context-bubble" id="context-bubble">
                        <div class="context-bubble-header" onclick="event.stopPropagation(); window.ChatView.contextBubbleOpen = !window.ChatView.contextBubbleOpen; window.ChatView.renderHistory();">
                            <div class="context-bubble-title">
                                <span>${bubbleOpen ? '▼' : '▶'} 🗜️ ${window.i18n.t('chat_context_collapsed')} (${tokenEstimate} tokens)</span>
                            </div>
                            <div class="context-bubble-actions">
                                ${!this.confirmDeleteContext ? `
                                    <button class="context-action-btn" onclick="event.stopPropagation(); window.ChatView.editingContext = true; window.ChatView.renderHistory();" title="${window.i18n.t('chat_context_btn_edit')}">✏️</button>
                                    <button class="context-action-btn danger" onclick="event.stopPropagation(); window.ChatView.confirmDeleteContext = true; window.ChatView.renderHistory();" title="${window.i18n.t('chat_context_btn_delete')}">🗑️</button>
                                    <button class="context-action-btn" onclick="event.stopPropagation(); window.ChatView.showRegenerateModal()" title="${window.i18n.t('chat_context_btn_regenerate')}">🔄</button>
                                ` : `
                                    <span class="context-delete-confirm">${window.i18n.t('chat_context_delete_confirm')}</span>
                                    <button class="context-action-btn danger" onclick="event.stopPropagation(); window.ChatView.deleteCompressedContext()">${window.i18n.t('btn_confirm')}</button>
                                    <button class="context-action-btn" onclick="event.stopPropagation(); window.ChatView.confirmDeleteContext = false; window.ChatView.renderHistory();">${window.i18n.t('btn_cancel')}</button>
                                `}
                            </div>
                        </div>
                        <div class="context-bubble-body ${bubbleOpen ? 'open' : ''}">
                            ${this.editingContext ? `
                                <textarea id="editContextTextarea" class="edit-textarea" style="min-height:80px;">${window.escapeHtml(this.compressedContext)}</textarea>
                                <div style="display:flex; gap:6px; justify-content:flex-end; margin-top:8px;">
                                    <button class="btn btn-primary btn-sm" onclick="window.ChatView.saveContextEdit()" style="font-size:12px; padding:2px 8px;">✓</button>
                                    <button class="btn btn-secondary btn-sm" onclick="window.ChatView.editingContext = false; window.ChatView.renderHistory();" style="font-size:12px; padding:2px 8px;">✕</button>
                                </div>
                            ` : `
                                <div class="context-bubble-text">${window.escapeHtml(this.compressedContext)}</div>
                            `}
                        </div>
                    </div>
                `
            });
        }

        // Compute insertion index for each bubble
        let insertions = {};  // index -> [html strings]
        bubbles.forEach(bubble => {
            let insertIdx = -1;
            if (bubble.after_id) {
                for (let i = 0; i < this.messages.length; i++) {
                    if (this.messages[i].id === bubble.after_id) {
                        insertIdx = i + 1;
                        break;
                    }
                }
            }
            if (insertIdx < 0) {
                for (let i = this.messages.length - 1; i >= 0; i--) {
                    if (this.messages[i].role === 'user') {
                        insertIdx = i + 1;
                        break;
                    }
                }
            }
            if (insertIdx < 0) insertIdx = 0;
            if (!insertions[insertIdx]) insertions[insertIdx] = [];
            insertions[insertIdx].push(bubble.html);
        });

        // Render conversation timeline with bubbles interleaved at correct positions
        html = '';
        for (let i = 0; i < this.messages.length; i++) {
            // Insert any bubbles that belong before this message
            if (insertions[i]) {
                html += insertions[i].join('');
            }
            const msg = this.messages[i];
            const isUser = msg.role === 'user';
            const formattedTime = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString(window.i18n.lang || 'fr', { hour: '2-digit', minute: '2-digit' }) : '';
            const isLastMsg = i === this.messages.length - 1;

            // Extract tool badges for assistant messages
            let toolsBadges = '';
            if (!isUser && msg.content) {
                const match = msg.content.match(/<!--\s*TOOLS_USED:\s*([^>]+?)\s*-->/);
                if (match && match[1]) {
                    const tools = match[1].split(',').map(t => t.trim()).filter(Boolean);
                    toolsBadges = tools.map(t => {
                        const emoji = this._toolEmojiMap?.[t] || (window.ChatView?._toolEmojiMap?.[t]) || '⚙️';
                        const key = `tool_${t}`;
                        const translated = window.i18n ? window.i18n.t(key) : null;
                        const label = (translated && translated !== key) ? translated : this._formatToolFallback(t);
                        const descKey = `tool_${t}_desc`;
                        const translatedDesc = window.i18n ? window.i18n.t(descKey) : null;
                        const tooltipDesc = (translatedDesc && translatedDesc !== descKey) ? translatedDesc : label;
                        return `<span class="tool-badge" title="${window.escapeHtml(tooltipDesc)}">${emoji} ${label}</span>`;
                    }).join(' ');
                }
            }

            let variantsHtml = '';
            if (!isUser && msg.variants && msg.variants.length > 1) {
                const activeIdx = msg.active_variant_index || 0;
                const currentVar = msg.variants[activeIdx] || msg.variants[0];
                const isAuto = currentVar && currentVar.origin === 'auto_correction';
                const hasOptimizedVersion = msg.variants.some(v => v.origin === 'auto_correction');

                let calloutHtml = '';
                if (isAuto) {
                    const critiqueText = currentVar.critique || (window.i18n ? window.i18n.t('chat_variant_auto_critique_default') : 'Version enrichie et complétée avec toutes les actions préconisées.');
                    calloutHtml = `
                        <div class="chat-variant-callout-banner">
                            <span class="callout-icon">✨</span>
                            <span class="callout-text"><strong>${window.i18n ? window.i18n.t('chat_variant_badge_optimized') || 'Version optimisée' : 'Version optimisée'} :</strong> ${window.escapeHtml(critiqueText)}</span>
                        </div>
                    `;
                } else if (hasOptimizedVersion && activeIdx === 0) {
                    const optIdx = msg.variants.findIndex(v => v.origin === 'auto_correction');
                    calloutHtml = `
                        <div class="chat-variant-callout-banner callout-info">
                            <span class="callout-icon">💡</span>
                            <span class="callout-text">${window.i18n ? window.i18n.t('chat_variant_notice_initial') || 'Vous consultez la réponse initiale. Une version optimisée est disponible.' : 'Vous consultez la réponse initiale. Une version optimisée est disponible.'}</span>
                            <button class="btn btn-primary" onclick="window.ChatView.switchMessageVariant(${msg.id}, ${optIdx})" style="padding: 3px 10px; font-size: 11px; margin-left: 6px;">${window.i18n && window.i18n.tp ? window.i18n.tp('chat_variant_btn_switch_v2', { num: optIdx + 1 }) : `Passer à v${optIdx + 1} ✨`}</button>
                        </div>
                    `;
                }

                variantsHtml = `
                    <div class="chat-variant-bar-sticky">
                        <div class="chat-variant-bar-left">
                            <span class="chat-variant-bar-title">${window.i18n ? window.i18n.t('chat_variant_bar_title') || 'Versions' : 'Versions'}</span>
                            <div class="chat-variant-tabs" role="tablist">
                                ${msg.variants.map((v, vIdx) => {
                                    const isActive = vIdx === activeIdx;
                                    const isVarAuto = v.origin === 'auto_correction';
                                    const badgeText = isVarAuto 
                                        ? (window.i18n ? window.i18n.t('chat_variant_badge_optimized') || 'Optimisée' : 'Optimisée')
                                        : (window.i18n ? window.i18n.t('chat_variant_badge_initial') || 'Initiale' : 'Initiale');
                                    const vLabel = `v${vIdx + 1} · ${badgeText}`;
                                    const defaultTooltip = isVarAuto 
                                        ? (window.i18n ? window.i18n.t('chat_variant_tab_tooltip_optimized') || 'Version optimisée' : 'Version optimisée')
                                        : (window.i18n ? window.i18n.t('chat_variant_tab_tooltip_initial') || 'Réponse originale' : 'Réponse originale');
                                    const tabTooltip = v.summary || defaultTooltip;
                                    return `
                                        <button class="chat-variant-tab ${isActive ? 'active' : ''}" 
                                                onclick="window.ChatView.switchMessageVariant(${msg.id}, ${vIdx})" 
                                                title="${window.escapeHtml(tabTooltip)}" 
                                                type="button" 
                                                role="tab" 
                                                aria-selected="${isActive}">
                                            <span>${vLabel}</span>
                                            ${isVarAuto ? `<span class="variant-sparkle">✨</span>` : ''}
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                        <div class="chat-variant-bar-right">
                            ${currentVar && currentVar.summary ? `<span class="chat-variant-active-summary" title="${window.escapeHtml(currentVar.summary)}">${window.escapeHtml(currentVar.summary)}</span>` : ''}
                            <button class="chat-variant-delete-btn" 
                                    onclick="window.ChatView.deleteMessageVariant(${msg.id}, ${activeIdx})" 
                                    title="${window.i18n ? window.i18n.t('chat_variant_delete_tooltip') : 'Supprimer cette version'}"
                                    type="button">
                                ✕
                            </button>
                        </div>
                    </div>
                    ${calloutHtml}
                `;
            }

            html += `
                <div class="chat-message-row ${msg.role}" id="msg-row-${msg.id || i}">
                    <div class="chat-message-meta" style="display:flex; justify-content:space-between; width:100%; align-items:center; gap:10px;">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                            <span>${isUser ? window.i18n.t('chat_label_you') : 'Ollama OmniBank'}</span>
                            ${toolsBadges ? `<span style="margin-left: 4px; display:inline-flex; gap:4px; flex-wrap:wrap;">${toolsBadges}</span>` : ''}
                        </div>
                        <span style="font-size:9px; opacity:0.7;">${formattedTime}</span>
                    </div>
                    <div class="chat-bubble ${isUser ? 'user' : 'ai'}${msg._pending ? ' pending' : ''}" id="msg-${i}">
                        ${!isUser ? variantsHtml : ''}
                        ${msg._pending ? `<div style="display:flex; align-items:center; gap:6px;"><span style="flex:1; opacity:0.5;">${window.escapeHtml(msg.content)}</span><span class="pending-badge" data-i18n="chat_message_pending">${window.i18n.t('chat_message_pending')}</span></div>` : ''}
                        ${!msg._pending && this.editingMsgId === msg.id ? `
                            <div class="chat-bubble-edit-container">
                                <textarea id="editMsgTextarea-${msg.id}" class="edit-textarea">${window.escapeHtml(msg.content)}</textarea>
                                <div style="display:flex; gap:6px; justify-content:flex-end;">
                                    <button class="btn btn-primary btn-sm" onclick="window.ChatView.saveEditedMessage(${msg.id})" style="font-size:12px; padding:2px 8px;">✓</button>
                                    <button class="btn btn-secondary btn-sm" onclick="window.ChatView.editingMsgId = null; window.ChatView.renderHistory();" style="font-size:12px; padding:2px 8px;">✕</button>
                                </div>
                            </div>
                        ` : (!msg._pending ? this.formatMessageContent(msg) : '')}
                    </div>
                    
                    <!-- Inline actions (hidden for pending messages) -->
                    <div class="chat-message-actions${this.confirmDeleteMsgId === msg.id ? ' confirm-active' : ''}" ${msg._pending ? 'style="display:none;"' : ''}>
                        ${this.confirmDeleteMsgId === msg.id ? `
                            <span class="chat-delete-confirm-text">${window.i18n.t('chat_delete_msg_confirm')}</span>
                            <button class="chat-message-action-btn chat-delete-confirm-btn" onclick="window.ChatView.executeDeleteMessage(${msg.id})">${window.i18n.t('btn_confirm')}</button>
                            <button class="chat-message-action-btn" onclick="window.ChatView.cancelDeleteMessage()">${window.i18n.t('btn_cancel')}</button>
                        ` : `
                            ${isUser ? `
                                <button class="chat-message-action-btn" onclick="window.ChatView.startEditMessage(${msg.id})" title="${window.i18n.t('chat_edit_msg')}">✏️</button>
                            ` : ''}
                            ${(!isUser && isLastMsg) ? `
                                <button class="chat-message-action-btn" onclick="window.ChatView.regenerateAiResponse()" title="${window.i18n.t('chat_regenerate')}">🔄</button>
                            ` : ''}
                            <button class="chat-message-action-btn" onclick="window.ChatView.deleteMessage(${msg.id})" title="${window.i18n.t('chat_delete_msg')}">🗑️</button>
                        `}
                    </div>
                </div>
            `;
        }

        // Insert any bubbles that belong after the last message
        if (insertions[this.messages.length]) {
            html += insertions[this.messages.length].join('');
        }

        if (!this.messages.length && !html.trim()) {
            html = this._renderStarterQuestions();
        }

        // Snapshot scroll position before re-rendering
        const savedScrollTop = container.scrollTop;
        const wasAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight <= 80;

        this._suppressScrollDetect();
        container.innerHTML = html;
        this._updateCompressionUI();
        this.updateTokenUsageIndicator();
        this.updateAutoScrollUI();
        this.renderMath();
        this.initEntityPopover();

        this._isProgrammaticScroll = true;
        if (isRestore) {
            const savedScroll = window.ProfileSessionStorage ? window.ProfileSessionStorage.getItem(`chatScrollPos_${this.activeSessionId}`) : sessionStorage.getItem(`chatScrollPos_${this.activeSessionId}`);
            if (savedScroll !== null) {
                container.scrollTop = parseInt(savedScroll);
            } else if (this.autoScrollEnabled && !this.userHasScrolledUp) {
                this.scrollToBottom();
            }
        } else {
            // Only auto-scroll if user hasn't manually scrolled up AND auto-scroll is enabled
            if (!this.userHasScrolledUp && this.autoScrollEnabled && (wasAtBottom || this.isStreaming)) {
                this.scrollToBottom();
            } else {
                // Strictly preserve manual scroll position when user scrolled up or auto-scroll is off
                container.scrollTop = savedScrollTop;
            }
        }
        clearTimeout(this._programmaticScrollTimer);
        this._programmaticScrollTimer = setTimeout(() => {
            this._isProgrammaticScroll = false;
        }, 60);

        // Attach scroll & input listeners to save position & detect manual scroll-up instantly
        if (!container.dataset.hasScrollListener) {
            let lastScrollTop = container.scrollTop;

            // 1. Classical scroll listener to save history position & detect scroll direction
            container.addEventListener('scroll', () => {
                if (this.activeSessionId) {
                    if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem(`chatScrollPos_${this.activeSessionId}`, container.scrollTop);
                    else sessionStorage.setItem(`chatScrollPos_${this.activeSessionId}`, container.scrollTop);
                }
                const currentScrollTop = container.scrollTop;
                const delta = currentScrollTop - lastScrollTop;
                const scrollingUp = delta < -0.5;
                const scrollingDown = delta > 0.5;
                lastScrollTop = currentScrollTop;

                // Priorité absolue : si l'utilisateur défile vers le haut (molette, barre de défilement, pavé tactile, clavier)
                if (!this._isProgrammaticScroll && scrollingUp) {
                    this.disengageAutoScroll();
                    return; // Interdit tout réengagement si on monte !
                }

                // Réengagement uniquement si scrolling actif vers le bas, tout au fond (<= 8px) et après cooldown
                if (!this._isProgrammaticScroll && scrollingDown) {
                    const atBottom = container.scrollHeight - currentScrollTop - container.clientHeight <= 8;
                    const cooldownPassed = (Date.now() - (this._lastUserScrollUpTime || 0)) > 400;
                    if (atBottom && this.userHasScrolledUp && cooldownPassed) {
                        this.userHasScrolledUp = false;
                        this.updateAutoScrollUI();
                    }
                }
            });

            // 2. Wheel listener : détection instantanée de l'intention de monter avec priorité absolue
            container.addEventListener('wheel', (e) => {
                if (e.deltaY < 0) {
                    // Mouvement vers le haut (même minime) : débrayage immédiat
                    this.disengageAutoScroll();
                } else if (e.deltaY > 0) {
                    // Mouvement vers le bas : réengagement si tout en bas (<= 8px) et cooldown passé
                    const atBottom = container.scrollHeight - container.scrollTop - container.clientHeight <= 8;
                    const cooldownPassed = (Date.now() - (this._lastUserScrollUpTime || 0)) > 400;
                    if (atBottom && this.userHasScrolledUp && cooldownPassed) {
                        this.userHasScrolledUp = false;
                        this.updateAutoScrollUI();
                    }
                }
            }, { passive: true });

            // 3. Touch move listener (swipe tactile)
            let touchStartY = 0;
            container.addEventListener('touchstart', (e) => {
                if (e.touches.length > 0) {
                    touchStartY = e.touches[0].clientY;
                }
            }, { passive: true });
            container.addEventListener('touchmove', (e) => {
                if (e.touches.length > 0) {
                    const touchY = e.touches[0].clientY;
                    const deltaY = touchY - touchStartY;
                    if (deltaY > 1) { // Swipe vers le bas -> fait défiler le contenu vers le haut (seuil super faible 1px)
                        this.disengageAutoScroll();
                    } else if (deltaY < -1) { // Swipe vers le haut -> fait défiler le contenu vers le bas
                        const atBottom = container.scrollHeight - container.scrollTop - container.clientHeight <= 8;
                        const cooldownPassed = (Date.now() - (this._lastUserScrollUpTime || 0)) > 400;
                        if (atBottom && this.userHasScrolledUp && cooldownPassed) {
                            this.userHasScrolledUp = false;
                            this.updateAutoScrollUI();
                        }
                    }
                }
            }, { passive: true });

            // 4. Clavier (PageUp, ArrowUp, Home)
            container.addEventListener('keydown', (e) => {
                if (e.key === 'PageUp' || e.key === 'Home' || e.key === 'ArrowUp') {
                    this.disengageAutoScroll();
                } else if (e.key === 'PageDown' || e.key === 'End' || e.key === 'ArrowDown') {
                    setTimeout(() => {
                        const atBottom = container.scrollHeight - container.scrollTop - container.clientHeight <= 8;
                        const cooldownPassed = (Date.now() - (this._lastUserScrollUpTime || 0)) > 400;
                        if (atBottom && this.userHasScrolledUp && cooldownPassed) {
                            this.userHasScrolledUp = false;
                            this.updateAutoScrollUI();
                        }
                    }, 50);
                }
            });

            container.dataset.hasScrollListener = "true";
        }
    },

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


