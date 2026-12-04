import type {Fact} from './MemoryFacts';

export const memoryUpdatedEvent = 'omnibank:chat-memory-updated';

export function currentMemoryUser() {
    return (window.ProfileSessionStorage ?? sessionStorage).getItem('omni_current_user') || '';
}

export function loadFacts(user: string) {
    return API.get<Fact[]>('/api/chat/facts' + (user ? '?user_name=' + encodeURIComponent(user) : ''));
}

export function saveFact(user: string, key: string, value: string, sessionId: number | null) {
    return API.post('/api/chat/facts', {
        fact_key: key, fact_value: value, session_id: sessionId,
        private_to_session: sessionId !== null, user_name: user,
    });
}

export function forgetFact(id: number) {
    return API.del(`/api/chat/facts/${id}`);
}
