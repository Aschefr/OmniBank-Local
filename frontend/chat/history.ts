import type { Message } from './messageContent';

interface Variant { content?:string; timestamp?:string; origin?: string; summary?: string; critique?: string }
export interface HistoryMessage extends Message {
    timestamp?: string;
    variants?: Variant[];
    active_variant_index?: number;
    _pending?: boolean;
    _isError?: boolean;
}
interface Host {
    messages: HistoryMessage[];
    compressionStack?: string;
    compressedContext?: string;
    contextBubbleOpen?: boolean;
    editingContext?: boolean;
    confirmDeleteContext?: boolean;
    editingMsgId?: number;
    confirmDeleteMsgId?: number;
    bubbleAfterMsgId?: number;
    lastCompressedMessageId?: number;
    activeSessionId?: number;
    isStreaming?: boolean;
    autoScrollEnabled: boolean;
    userHasScrolledUp: boolean;
    _isProgrammaticScroll: boolean;
    _lastUserScrollUpTime?: number;
    _programmaticScrollTimer?: number;
    _toolEmojiMap?: Record<string,string>;
    _formatToolFallback(tool: string): string;
    formatMessageContent(msg: Message): string;
    _renderStarterQuestions(): string;
    _suppressScrollDetect(): void;
    _updateCompressionUI(): void;
    updateTokenUsageIndicator(): void;
    updateAutoScrollUI(): void;
    renderMath(): void;
    initEntityPopover(): void;
    scrollToBottom(): void;
    disengageAutoScroll(): void;
}
interface StackEntry { context: string; after_id?: number }

export function canResumeScroll(distanceFromBottom: number, elapsedSinceScrollUp: number) {
    return distanceFromBottom <= 8 && elapsedSinceScrollUp > 400;
}

export function variantControls(msg: HistoryMessage) {
    if (msg.role === 'user' || !msg.variants || msg.variants.length < 2) return '';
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

    return `
        <div class="chat-variant-bar-sticky">
            <div class="chat-variant-bar-left">
                <span class="chat-variant-bar-title">${window.i18n ? window.i18n.t('chat_variant_bar_title') || 'Versions' : 'Versions'}</span>
                <div class="chat-variant-tabs" role="tablist">
                    ${msg.variants.map((v, vIdx) => {
                        const isActive = vIdx === activeIdx;
                        const isVarAuto = v.origin === 'auto_correction';
                        const badgeText = isVarAuto
                            ? (window.i18n?.t('chat_variant_badge_optimized') || 'Optimisée')
                            : (window.i18n?.t('chat_variant_badge_initial') || 'Initiale');
                        const vLabel = `v${vIdx + 1} · ${badgeText}`;
                        const defaultTooltip = isVarAuto
                            ? (window.i18n?.t('chat_variant_tab_tooltip_optimized') || 'Version optimisée')
                            : (window.i18n?.t('chat_variant_tab_tooltip_initial') || 'Réponse originale');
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

export function renderHistory(this: Host, isRestore = false) {
    const container = document.getElementById('chatMessages');
    if (!container) return;

    let html = '';

    // Build context bubble HTML for each historical stack entry + the current context
    // Parse stack entries (prior compressions)
    let stackEntries: StackEntry[] = [];
    if (this.compressionStack) {
        try {
            const saved: unknown = JSON.parse(this.compressionStack);
            if (Array.isArray(saved)) stackEntries = saved.filter((entry): entry is StackEntry =>
                entry && typeof entry.context === 'string');
        } catch {}
    }

    // Collect all bubbles with their anchor position
    const bubbles: {after_id?: number; html: string}[] = [];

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
    const insertions: Record<number,string[]> = {};  // index -> [html strings]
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
                    ${variantControls(msg)}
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
        const savedScroll = (window.ProfileSessionStorage ?? sessionStorage).getItem(`chatScrollPos_${this.activeSessionId}`);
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
    this._programmaticScrollTimer = window.setTimeout(() => {
        this._isProgrammaticScroll = false;
    }, 60);

    // Attach scroll & input listeners to save position & detect manual scroll-up instantly
    if (!container.dataset.hasScrollListener) {
        let lastScrollTop = container.scrollTop;
        const resumeAtBottom = () => {
            const distance = container.scrollHeight - container.scrollTop - container.clientHeight;
            const elapsed = Date.now() - (this._lastUserScrollUpTime || 0);
            if (this.userHasScrolledUp && canResumeScroll(distance, elapsed)) {
                this.userHasScrolledUp = false;
                this.updateAutoScrollUI();
            }
        };

        // 1. Classical scroll listener to save history position & detect scroll direction
        container.addEventListener('scroll', () => {
            if (this.activeSessionId) {
                (window.ProfileSessionStorage ?? sessionStorage).setItem(`chatScrollPos_${this.activeSessionId}`, String(container.scrollTop));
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
                resumeAtBottom();
            }
        });

        // 2. Wheel listener : détection instantanée de l'intention de monter avec priorité absolue
        container.addEventListener('wheel', (e) => {
            if (e.deltaY < 0) {
                // Mouvement vers le haut (même minime) : débrayage immédiat
                this.disengageAutoScroll();
            } else if (e.deltaY > 0) {
                // Mouvement vers le bas : réengagement si tout en bas (<= 8px) et cooldown passé
                resumeAtBottom();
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
                    resumeAtBottom();
                }
            }
        }, { passive: true });

        // 4. Clavier (PageUp, ArrowUp, Home)
        container.addEventListener('keydown', (e) => {
            if (e.key === 'PageUp' || e.key === 'Home' || e.key === 'ArrowUp') {
                this.disengageAutoScroll();
            } else if (e.key === 'PageDown' || e.key === 'End' || e.key === 'ArrowDown') {
                window.setTimeout(resumeAtBottom, 50);
            }
        });

        container.dataset.hasScrollListener = "true";
    }
}
