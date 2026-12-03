interface ReportDraft {sessionId:number; question:string}
let pending:ReportDraft | null = null;
const listeners = new Set<() => void>();
export const reportDraft = {
    snapshot:() => pending,
    subscribe(listener:() => void) {
        listeners.add(listener);
        return () => {listeners.delete(listener);};
    },
    publish(value:ReportDraft | null) {
        pending = value;
        for (const listener of listeners) listener();
    },
};

export const submitDraftEvent = 'omnibank:chat-submit-draft';
export function submitChatDraft(question?:string) {
    document.dispatchEvent(new CustomEvent(submitDraftEvent,{detail:question}));
}

export async function startReportChat(title:string, content:string, question:string, navigate:() => void) {
    const session = await API.post<{id:number}>('/api/chat/sessions',{title,role:'advisor'});
    await API.post(`/api/chat/sessions/${session.id}/system-message`,{content,role:'assistant'});
    (window.ProfileSessionStorage ?? sessionStorage).setItem('chatActiveSessionId',String(session.id));
    if (window.ChatView) window.ChatView.activeSessionId = session.id;
    reportDraft.publish({sessionId:session.id,question});
    navigate();
}
