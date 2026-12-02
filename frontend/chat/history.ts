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
    _lastUserScrollUpTime?: number;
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
    updateAutoScrollUI(): void;
    renderMath(): void;
    initEntityPopover(): void;
    scrollToBottom(): void;
    disengageAutoScroll(): void;
}


export function canResumeScroll(distanceFromBottom: number, elapsedSinceScrollUp: number) {
    return distanceFromBottom <= 8 && elapsedSinceScrollUp > 400;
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
