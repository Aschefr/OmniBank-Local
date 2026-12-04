import {useEffect} from 'react';

export interface ChatPageActions {
    activeSessionId?: number | null;
    loadMessages(): Promise<void>;
    pageVisibilityChanged(hidden: boolean): void;
    pageLeaving(): void;
}

export function useChatPageEvents(actions: ChatPageActions) {
    useEffect(() => {
        document.body.classList.add('in-chat-view');
        function variantReady(event: Event) {
            const session = (event as CustomEvent<{session_id: number}>).detail?.session_id;
            if (session != null && session === actions.activeSessionId) void actions.loadMessages();
        }
        const visibilityChanged = () => actions.pageVisibilityChanged(document.hidden);
        const leaving = () => actions.pageLeaving();
        window.addEventListener('chat:variant_ready', variantReady);
        document.addEventListener('visibilitychange', visibilityChanged);
        window.addEventListener('beforeunload', leaving);
        window.addEventListener('pagehide', leaving);
        return () => {
            document.body.classList.remove('in-chat-view');
            window.removeEventListener('chat:variant_ready', variantReady);
            document.removeEventListener('visibilitychange', visibilityChanged);
            window.removeEventListener('beforeunload', leaving);
            window.removeEventListener('pagehide', leaving);
        };
    }, [actions]);
}
