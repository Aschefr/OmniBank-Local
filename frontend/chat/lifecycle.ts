import {controllerMethods} from '../controllerMethods';
interface ChatHost {
    isStreaming?: boolean; autoScrollEnabled?: boolean; userHasScrolledUp?: boolean;
    _activeAbortController: AbortController | null; _streamReader: ReadableStreamDefaultReader | null;
    _stopRequested: boolean; _streamDetached: boolean; _generationPollTimer?: number | null;
    _onVisualViewportChange?: (() => void) | null; _onChatVisibilityChange?: (() => void) | null;
    _onChatPageHide?: (() => void) | null; _onChatBeforeUnload?: (() => void) | null; _checkViewport?: () => void;
    openActionModal(id: number | string): void; sendMessage(): void;
    loadEntityCache?(): void; loadSessions(): Promise<void>; populateInfoToolsList(): void;
}
export const chatLifecycle = controllerMethods<ChatHost>()({
    sessions: [],
    activeSessionId: null as number | null,
    deletingSessionId: null,
    messages: [],
    compressedContext: null,
    lastCompressedMessageId: null,
    bubbleAfterMsgId: null,
    compressionStack: null,
    isCompressing: false,
    editingContext: false,
    editingMsgId: null,
    confirmDeleteMsgId: null,
    confirmDeleteContext: false,
    pendingActions: {},
    tokenUsage: { used: 0, limit: 32768 },
    contextBubbleOpen: false,
    pendingMessage: null,
    _messageReleased: false,
    _aiMsgIndex: null,
    _creatingSession: false,
    _compressionPollTimer: null,

    destroy() {
        // If there's an active stream, user is leaving during generation
        // DON'T abort — let the backend finish generating and save to DB
        if (this._activeAbortController) {
            const sessionId = this.activeSessionId;
            // Mark stream as detached — handleStreamingResponse will skip DOM updates
            this._streamDetached = true;
            // Register for notification when generation completes
            if (sessionId) {
                fetch(`/api/chat/sessions/${sessionId}/notify-on-complete`, { method: 'POST', keepalive: true }).catch(() => {});
            }
            // Don't abort — the fetch will continue in background and finish naturally
            // The AbortController reference stays so the stream can complete
            this._activeAbortController = null;
        }
        // Clear generation polling timer
        if (this._generationPollTimer) {
            clearInterval(this._generationPollTimer);
            this._generationPollTimer = null;
        }
        if (this._onVisualViewportChange && window.visualViewport) {
            window.visualViewport.removeEventListener('resize', this._onVisualViewportChange);
            window.visualViewport.removeEventListener('scroll', this._onVisualViewportChange);
            this._onVisualViewportChange = null;
        }
        if (this._onChatVisibilityChange) {
            document.removeEventListener('visibilitychange', this._onChatVisibilityChange);
            this._onChatVisibilityChange = null;
        }
        if (this._onChatPageHide) {
            window.removeEventListener('pagehide', this._onChatPageHide);
            this._onChatPageHide = null;
        }
        if (this._onChatBeforeUnload) {
            window.removeEventListener('beforeunload', this._onChatBeforeUnload);
            this._onChatBeforeUnload = null;
        }
        if (this._checkViewport) window.removeEventListener('resize', this._checkViewport);
        document.body.classList.remove('in-chat-view');
    },

    async init() {
        document.body.classList.add('in-chat-view');
        this.sessions = [];
        const savedSessionId = window.ProfileSessionStorage ? window.ProfileSessionStorage.getItem('chatActiveSessionId') : sessionStorage.getItem('chatActiveSessionId');
        this.activeSessionId = savedSessionId ? parseInt(savedSessionId) : null;
        this.messages = [];
        this.compressedContext = null;
        this.lastCompressedMessageId = null;
        this.isCompressing = false;
        this.editingContext = false;
        this.editingMsgId = null;
        this.confirmDeleteMsgId = null;
        this.confirmDeleteContext = false;
        this.pendingActions = {};
        this.pendingMessage = null;
        this._messageReleased = false;
        this._aiMsgIndex = null;
        this.tokenUsage = { used: 0, limit: 24576 };
        this._creatingSession = false;
        this._activeAbortController = null; // Track if a stream is active
        this._streamReader = null; // Reference to active SSE reader for cancellation
        this._stopRequested = false;
        this._streamDetached = false; // True when user left view during generation
        this._compressionPollTimer = null;

        // Register notify-on-complete if user hides tab or unloads during generation
        this._onChatVisibilityChange = () => {
            if (document.hidden && this.isStreaming && this.activeSessionId) {
                fetch(`/api/chat/sessions/${this.activeSessionId}/notify-on-complete`, { method: 'POST', keepalive: true }).catch(() => {});
            } else if (!document.hidden && this.activeSessionId) {
                fetch(`/api/chat/sessions/${this.activeSessionId}/cancel-notify-on-complete`, { method: 'POST' }).catch(() => {});
            }
        };
        document.addEventListener('visibilitychange', this._onChatVisibilityChange);

        this._onChatBeforeUnload = () => {
            window._isPageUnloading = true;
            this._streamDetached = true;
            if (this.isStreaming && this.activeSessionId) {
                fetch(`/api/chat/sessions/${this.activeSessionId}/notify-on-complete`, { method: 'POST', keepalive: true }).catch(() => {});
            }
        };
        window.addEventListener('beforeunload', this._onChatBeforeUnload);

        this._onChatPageHide = this._onChatBeforeUnload;
        window.addEventListener('pagehide', this._onChatPageHide);

        // Fetch actual Ollama config limit
        try {
            const cfgResp = await fetch('/api/config/');
            if (cfgResp.ok) {
                const cfg = await cfgResp.json();
                if (cfg.ollama_num_ctx) {
                    this.tokenUsage.limit = cfg.ollama_num_ctx;
                }
            }
        } catch(e) { /* config fetch failed, keep default */ }

        // Handle responsive header menu button display
        const checkViewport = () => {
            const menuBtn = document.getElementById('chatMenuBtn');
            if (menuBtn) {
                menuBtn.style.display = window.innerWidth <= 1024 ? 'inline-block' : 'none';
            }
        };
        setTimeout(checkViewport, 100);
        this._checkViewport = checkViewport;
        window.addEventListener('resize', checkViewport);

        // Mobile Virtual Keyboard Handling (VisualViewport API)
        if (window.visualViewport) {
            const onVisualViewportChange = () => {
                const chatWrapper = document.querySelector<HTMLElement>('.chat-wrapper');
                if (chatWrapper) {
                    if (window.innerWidth <= 768) {
                        const vpHeight = window.visualViewport!.height;
                        chatWrapper.style.height = `${Math.max(200, vpHeight - 65)}px`;
                        const messagesEl = document.getElementById('chatMessages');
                        if (messagesEl && !this.userHasScrolledUp && this.autoScrollEnabled !== false) {
                            messagesEl.scrollTop = messagesEl.scrollHeight;
                        }
                    } else if (chatWrapper.style.height) {
                        chatWrapper.style.height = '';
                    }
                }
            };
            window.visualViewport.addEventListener('resize', onVisualViewportChange);
            window.visualViewport.addEventListener('scroll', onVisualViewportChange);
            this._onVisualViewportChange = onVisualViewportChange;
        }

        const chatInput = document.querySelector<HTMLTextAreaElement>('#chatInput');
        if (chatInput) {
            chatInput.addEventListener('focus', () => {
                setTimeout(() => {
                    const messagesEl = document.getElementById('chatMessages');
                    if (messagesEl && !this.userHasScrolledUp && this.autoScrollEnabled !== false) {
                        messagesEl.scrollTop = messagesEl.scrollHeight;
                        chatInput.scrollIntoView({ block: 'end', behavior: 'smooth' });
                    }
                }, 300);
            });
        }

        // Event delegation for AI action boxes & suggestion chips
        document.getElementById('chatMessages')?.addEventListener('click', (e) => {
            if (!(e.target instanceof Element)) return;
            const btn = e.target.closest<HTMLElement>('[data-action-id]');
            if (btn?.dataset.actionId) {
                const actId = btn.dataset.actionId;
                this.openActionModal(actId.startsWith('act_') ? actId : parseInt(actId));
                return;
            }
            const chip = e.target.closest('.chat-suggestion-chip');
            if (chip) {
                const prompt = chip.getAttribute('data-prompt');
                if (prompt) this.sendQuickSuggestion(prompt);
                return;
            }
        });

        this.loadEntityCache?.();
        await this.loadSessions();
        this.populateInfoToolsList();
    },

    sendQuickSuggestion(promptText: string) {
        if (!promptText) return;
        if (this.isStreaming || this._streamReader) return;
        const input = document.querySelector<HTMLTextAreaElement>('#chatInput');
        if (!input) return;
        input.value = promptText;
        if (typeof this.sendMessage === 'function') {
            this.sendMessage();

        } else {
            const sendBtn = document.getElementById('chatSendBtn');
            if (sendBtn) sendBtn.click();
        }
    }
});
