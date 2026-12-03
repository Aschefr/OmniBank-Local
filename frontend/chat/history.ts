import type {ReplyActions} from './FormattedReply';
import {renderTimeline} from './ChatTimeline';
import type { Message } from './messageContent';

interface Variant { content?:string; timestamp?:string; origin?: string; summary?: string; critique?: string }
export interface HistoryMessage extends Message {
    timestamp?: string;
    variants?: Variant[];
    active_variant_index?: number;
    _pending?: boolean;
    _isError?: boolean;
}
export interface HistoryHost extends ReplyActions {
    messages: HistoryMessage[];
    compressionStack?: string;
    compressedContext?: string;
    contextBubbleOpen?: boolean;
    editingContext?: boolean;
    confirmDeleteContext?: boolean;
    editingMsgId?: number|null;
    confirmDeleteMsgId?: number;
    bubbleAfterMsgId?: number;
    lastCompressedMessageId?: number;
    activeSessionId?: number;
    isStreaming?: boolean;
    autoScrollEnabled: boolean;
    userHasScrolledUp: boolean;
    _isProgrammaticScroll: boolean;
    _programmaticScrollTimer?: number;
    _toolEmojiMap?: Record<string,string>;
    _formatToolFallback(tool: string): string;
    starterQuestions(): string[];
    sendQuickSuggestion(prompt:string):void;
    renderHistory():void; saveContextEdit():void; deleteCompressedContext():void; showRegenerateModal():void;
    switchMessageVariant(id:number,index:number):void; deleteMessageVariant(id:number,index:number):void;
    startEditMessage(id:number):void; saveEditedMessage(id:number):void; deleteMessage(id:number):void;
    regenerateAiResponse():void; executeDeleteMessage(id:number):void; cancelDeleteMessage():void;
    _suppressScrollDetect(): void;
    _updateCompressionUI(): void;
    updateTokenUsageIndicator(): void;
    renderMath(): void;
    initEntityPopover(): void;
    scrollToBottom(): void;
}


export function renderHistory(this: HistoryHost, isRestore = false) {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    // Snapshot scroll position before re-rendering
    const savedScrollTop = container.scrollTop;
    const wasAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight <= 80;

    this._suppressScrollDetect();
    renderTimeline(container,this);
    this._updateCompressionUI();
    this.updateTokenUsageIndicator();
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

}
