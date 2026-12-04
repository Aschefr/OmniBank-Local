import {ChatTimeline} from './ChatTimeline';
import {bindHistoryView} from './history';
import {flushSync} from 'react-dom';
import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore, type ReactNode} from 'react';
import {canResumeScroll,chatScroll} from './scrollState';

export function ChatMessages({owner, t}:{owner:{activeSessionId?:number|null}; t(key:string):string}) {
    const [timeline, setTimeline] = useState<ReactNode>(null);
    const programmatic = useRef(false);
    const releaseScroll = useRef<number>(undefined);
    const container = useRef<HTMLDivElement>(null);
    const lastTop = useRef(0);
    const lastUp = useRef(0);
    const touchY = useRef(0);
    const keyboardTimer = useRef<number>(undefined);
    useLayoutEffect(() => {
        const host = container.current!;
        function setScroll(top: number) {
            clearTimeout(releaseScroll.current);
            programmatic.current = true;
            host.scrollTop = top;
            releaseScroll.current = window.setTimeout(() => { programmatic.current = false; }, 60);
        }
        function renderMath() {
            window.renderMathInElement?.(host, {delimiters: [
                {left: '$$', right: '$$', display: true},
                {left: '\\[', right: '\\]', display: true},
                {left: '$', right: '$', display: false},
                {left: '\\(', right: '\\)', display: false},
            ]});
        }
        const unbind = bindHistoryView(owner, {
            show(chat, restore) {
                const top = host.scrollTop;
                const atBottom = host.scrollHeight - host.clientHeight - top <= 80;
                flushSync(() => setTimeline(<ChatTimeline key={chat.activeSessionId} chat={chat} t={t}/>));
                renderMath();
                const saved = restore ? (window.ProfileSessionStorage ?? sessionStorage).getItem('chatScrollPos_' + chat.activeSessionId) : null;
                const follow = chat.autoScrollEnabled && !chat.userHasScrolledUp && (restore || atBottom || chat.isStreaming);
                setScroll(saved !== null ? Number.parseInt(saved, 10) : follow ? host.scrollHeight : top);
            },
            renderMath,
            scrollToBottom: () => setScroll(host.scrollHeight),
        });
        return () => { unbind(); clearTimeout(releaseScroll.current); };
    }, [owner, t]);
    useEffect(() => {
        const host = container.current!;
        const viewport = window.visualViewport;
        function viewportChanged() {
            if (window.innerWidth <= 768 && chatScroll.snapshot() === 'active') {
                host.scrollTop = host.scrollHeight;
            }
        }
        viewport?.addEventListener('resize', viewportChanged);
        viewport?.addEventListener('scroll', viewportChanged);
        return () => {
            viewport?.removeEventListener('resize', viewportChanged);
            viewport?.removeEventListener('scroll', viewportChanged);
            clearTimeout(keyboardTimer.current);
        };
    },[]);
    function pause() {
        lastUp.current = Date.now();
        chatScroll.paused = true;
    }
    function resumeAtBottom() {
        const box = container.current;
        if (box && canResumeScroll(box.scrollHeight-box.clientHeight-box.scrollTop,Date.now()-lastUp.current)) {
            chatScroll.paused = false;
        }
    }
    return <div id="chatMessages" className="chat-messages" ref={container} tabIndex={0}
        onScroll={event => {
            const top = event.currentTarget.scrollTop;
            const id = owner.activeSessionId;
            if (id) (window.ProfileSessionStorage ?? sessionStorage).setItem('chatScrollPos_'+id,String(top));
            const delta = top-lastTop.current;
            lastTop.current = top;
            if (programmatic.current) return;
            if (delta < -.5) pause();
            else if (delta > .5) resumeAtBottom();
        }}
        onWheel={event => {
            if (event.deltaY < 0) pause();
            else if (event.deltaY > 0) resumeAtBottom();
        }}
        onTouchStart={event => {if (event.touches.length) touchY.current = event.touches[0].clientY;}}
        onTouchMove={event => {
            if (!event.touches.length) return;
            const delta = event.touches[0].clientY-touchY.current;
            if (delta > 1) pause();
            else if (delta < -1) resumeAtBottom();
        }}
        onKeyDown={event => {
            if (['PageUp','ArrowUp','Home'].includes(event.key)) pause();
            else if (['PageDown','ArrowDown','End'].includes(event.key)) {
                clearTimeout(keyboardTimer.current);
                keyboardTimer.current = window.setTimeout(resumeAtBottom,50);
            }
        }}>{timeline}</div>;
}

export function AutoScrollControl({toggle,t}:{toggle(enabled:boolean):void;t(key:string):string}) {
    const status = useSyncExternalStore(chatScroll.subscribe,chatScroll.snapshot);
    const key = status === 'paused' ? 'debraye' : status;
    return <div id="chatAutoScrollContainer" className={'chat-autoscroll-container'+(status === 'active' ? '' : ' '+key)}
        title={t('chat_autoscroll_tooltip_'+key)}>
        <label className="chat-autoscroll-label" htmlFor="chatAutoScrollToggle">
            <span className="chat-autoscroll-switch">
                <input type="checkbox" id="chatAutoScrollToggle" checked={status !== 'disabled'}
                    onChange={event => toggle(event.currentTarget.checked)}/>
                <span className="chat-autoscroll-slider"/>
            </span>
            <span id="chatAutoScrollText" className="chat-autoscroll-text" onClick={event => {
                if (status !== 'paused') return;
                event.preventDefault();
                event.stopPropagation();
                toggle(true);
            }}>{t('chat_autoscroll_'+key)}</span>
        </label>
    </div>;
}
