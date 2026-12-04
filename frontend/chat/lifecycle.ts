import {chatActivity} from './activity';
import {controllerMethods} from '../controllerMethods';
interface ChatHost {
    isStreaming?: boolean; autoScrollEnabled?: boolean; userHasScrolledUp?: boolean;
    _activeAbortController: AbortController | null; _streamReader: ReadableStreamDefaultReader | null;
    _stopRequested: boolean; _streamDetached: boolean; _generationPollTimer?: number | null;
    _stopCompressionPolling(): void;
    loadEntityCache?(): void; loadSessions(restore?: boolean): Promise<void>;
}
export const chatLifecycle = controllerMethods<ChatHost>()({
    sessions: [],
    activeSessionId: null as number | null,
    messages: [],
    compressedContext: null,
    lastCompressedMessageId: null,
    bubbleAfterMsgId: null,
    compressionStack: null,
    isCompressing: false,
    pendingActions: {},
    tokenUsage: { used: 0, limit: 32768 },
    _aiMsgIndex: null,
    _creatingSession: false,
    _compressionPollTimer: null,

    _titleRefreshTimer: null as number | null,

    refreshGeneratedTitle(route: number) {
        if (!this._routeMounted || this._routeRevision !== route) return;
        if (this._titleRefreshTimer !== null) window.clearTimeout(this._titleRefreshTimer);
        this._titleRefreshTimer = window.setTimeout(() => {
            this._titleRefreshTimer = null;
            void this.loadSessions(true);
        }, 6000);
    },

    destroy() {
        if (this._titleRefreshTimer !== null) window.clearTimeout(this._titleRefreshTimer);
        this._titleRefreshTimer = null;
        chatActivity.reset();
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
        this._stopCompressionPolling();
        this._routeMounted = false;
        this._routeRevision++;
    },

    pageVisibilityChanged(hidden: boolean) {
        if (!this.activeSessionId) return;
        if (hidden && !this.isStreaming) return;
        const action = hidden ? 'notify-on-complete' : 'cancel-notify-on-complete';
        fetch(`/api/chat/sessions/${this.activeSessionId}/${action}`, {method: 'POST', keepalive: true}).catch(() => {});
    },

    pageLeaving() {
        window._isPageUnloading = true;
        this._streamDetached = true;
        this.pageVisibilityChanged(true);
    },

    _routeRevision: 0,
    _routeMounted: false,

    async init() {
        this._routeMounted = true;
        const revision = ++this._routeRevision;
        this.sessions = [];
        const savedSessionId = window.ProfileSessionStorage ? window.ProfileSessionStorage.getItem('chatActiveSessionId') : sessionStorage.getItem('chatActiveSessionId');
        this.activeSessionId = savedSessionId ? parseInt(savedSessionId) : null;
        this.messages = [];
        this.compressedContext = null;
        this.lastCompressedMessageId = null;
        this.isCompressing = false;
        this.pendingActions = {};
        this._aiMsgIndex = null;
        this.tokenUsage = { used: 0, limit: 24576 };
        this._creatingSession = false;
        this._activeAbortController = null; // Track if a stream is active
        this._streamReader = null; // Reference to active SSE reader for cancellation
        this._stopRequested = false;
        this._streamDetached = false; // True when user left view during generation
        this._compressionPollTimer = null;

        // Fetch actual Ollama config limit
        try {
            const cfgResp = await fetch('/api/config/');
            if (cfgResp.ok) {
                const cfg = await cfgResp.json();
                if (revision === this._routeRevision && cfg.ollama_num_ctx) {
                    this.tokenUsage.limit = cfg.ollama_num_ctx;
                }
            }
        } catch(e) { /* config fetch failed, keep default */ }

        if (revision !== this._routeRevision) return;
        this.loadEntityCache?.();
        await this.loadSessions();
    },
});
