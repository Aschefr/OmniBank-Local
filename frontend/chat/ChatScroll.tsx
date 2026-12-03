import {disposeDetachedTimeline} from './ChatTimeline';
import {useEffect,useRef,useSyncExternalStore} from 'react';
import {canResumeScroll,chatScroll} from './scrollState';

export function ChatMessages({session,programmatic}:{session():number|null|undefined;programmatic():boolean}) {
    const container = useRef<HTMLDivElement>(null);
    const lastTop = useRef(0);
    const lastUp = useRef(0);
    const touchY = useRef(0);
    const keyboardTimer = useRef<number>(undefined);
    useEffect(() => {
        const host = container.current!;
        return () => {
            clearTimeout(keyboardTimer.current);
            disposeDetachedTimeline(host);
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
            const id = session();
            if (id) (window.ProfileSessionStorage ?? sessionStorage).setItem('chatScrollPos_'+id,String(top));
            const delta = top-lastTop.current;
            lastTop.current = top;
            if (programmatic()) return;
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
        }}/>;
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
