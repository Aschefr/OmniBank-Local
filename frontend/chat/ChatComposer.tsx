import {useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore} from 'react';
import type {ChatActions} from './ChatScreen';
import {reportDraft, submitDraftEvent} from './reportDraft';
import {chatScroll} from './scrollState';

export function ChatComposer({actions, sessionId, t}:{actions:ChatActions; sessionId?:number|null; t(key:string):string}) {
    const [draft,setDraft] = useState('');
    const input = useRef<HTMLTextAreaElement>(null);
    const focusReport = useRef(false);
    const focusTimer = useRef<number>(undefined);
    const pending = useSyncExternalStore(reportDraft.subscribe,reportDraft.snapshot);
    useLayoutEffect(() => {
        if (!pending || pending.sessionId !== sessionId) return;
        focusReport.current = true;
        setDraft(pending.question);
        reportDraft.publish(null);
    }, [pending,sessionId]);
    useLayoutEffect(() => {
        const field = input.current;
        if (!focusReport.current || !field || pending) return;
        focusReport.current = false;
        field.setSelectionRange(field.value.length,field.value.length);
        field.focus();
    }, [draft,pending]);
    useEffect(() => () => clearTimeout(focusTimer.current),[]);
    function scrollAfterFocus() {
        clearTimeout(focusTimer.current);
        focusTimer.current = window.setTimeout(() => {
            const messages = document.getElementById('chatMessages');
            if (!messages || chatScroll.snapshot() !== 'active') return;
            messages.scrollTop = messages.scrollHeight;
            input.current?.scrollIntoView({block:'end',behavior:'smooth'});
        },300);
    }
    function submit(text = draft) {
        actions.sendMessage(text,() => setDraft(''));
    }
    const requested = useEffectEvent((event:Event) => submit((event as CustomEvent<string|null>).detail ?? draft));
    useEffect(() => {
        document.addEventListener(submitDraftEvent,requested);
        return () => document.removeEventListener(submitDraftEvent,requested);
    },[]);
    return (
        <div style={{ display: 'flex', gap: '10px' }}>
            <textarea ref={input} value={draft} onChange={e => setDraft(e.currentTarget.value)} onFocus={scrollAfterFocus} id="chatInput" className="inline-input" data-i18n-placeholder="chat_ph_message" placeholder={t('chat_ph_message')}
                style={{ flex: '1', resize: 'none', border: '1px solid var(--border-color)', padding: '12px', borderRadius: '8px', minHeight: '44px', maxHeight: '120px' }}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}></textarea>

            <div id="pendingMessageContainer" style={{ flex: '1', display: 'none', flexDirection: 'row', alignItems: 'center', border: '1px solid var(--border-color)', padding: '12px', borderRadius: '8px', minHeight: '44px', background: 'var(--bg-surface)', gap: '8px' }}>
                <span id="pendingMessageText" style={{ flex: '1', fontSize: '14px', color: 'var(--text-secondary)', opacity: '0.7', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}></span>
                <span style={{ fontSize: '10px', color: '#f59e0b', fontWeight: '600', whiteSpace: 'nowrap' }} data-i18n="chat_message_pending">{t('chat_message_pending')}</span>
            </div>

            <button className="btn btn-primary" id="chatSendBtn" onClick={e => e.currentTarget.classList.contains('btn-stop') ? actions.stopGeneration() : submit()} style={{ padding: '0 20px' }} data-i18n="chat_btn_send">
                {t('chat_btn_send')}
            </button>
        </div>
    );
}
