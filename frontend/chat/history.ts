import type {Session} from './ChatSidebar';
import type {EntityPopoverActions} from './EntityInteractions';
import type {ReplyActions} from './FormattedReply';
import type { Message } from './messageContent';

interface Variant { content?:string; timestamp?:string; origin?: string; summary?: string; critique?: string }
export interface HistoryMessage extends Message {
    timestamp?: string;
    variants?: Variant[];
    active_variant_index?: number;
    _pending?: boolean;
    _isError?: boolean;
}
export interface HistoryHost extends ReplyActions, EntityPopoverActions {
    messages: HistoryMessage[];
    compressionStack?: string;
    compressedContext?: string;
    bubbleAfterMsgId?: number;
    lastCompressedMessageId?: number;
    activeSessionId?: number;
    isStreaming?: boolean;
    autoScrollEnabled: boolean;
    userHasScrolledUp: boolean;
    _toolEmojiMap?: Record<string,string>;
    _formatToolFallback(tool: string): string;
    sessions?: Session[];
    sendQuickSuggestion(prompt:string):void;
    renderHistory():void; saveContextEdit(value:string):Promise<boolean>; deleteCompressedContext():Promise<boolean>; regenerateContext(instruction:string):Promise<boolean>;
    switchMessageVariant(id:number,index:number):Promise<void>; deleteMessageVariant(id:number,index:number):Promise<void>;
    saveEditedMessage(id:number,value:string):void;
    regenerateAiResponse(messageId:number):Promise<void>; executeDeleteMessage(id:number):Promise<boolean>;
    updateTokenUsageIndicator(): void;
    renderMath(): void;
    scrollToBottom(): void;
}


interface HistoryView {
    show(chat: HistoryHost, restore: boolean): void;
    renderMath(): void;
    scrollToBottom(): void;
}

const mountedViews = new WeakMap<object, HistoryView>();

export function bindHistoryView(owner: object, view: HistoryView) {
    mountedViews.set(owner, view);
    return () => {
        if (mountedViews.get(owner) === view) mountedViews.delete(owner);
    };
}

export function historyViewFor(owner: object) { return mountedViews.get(owner); }

export function renderHistory(this: HistoryHost, isRestore = false) {
    const view = historyViewFor(this);
    if (!view) return;
    view.show(this, isRestore);
    this.updateTokenUsageIndicator();
}
