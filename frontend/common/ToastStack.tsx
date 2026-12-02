import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {addToast, removeToast, subscribeToasts, toastSnapshot, type ToastNotice} from './toastState';

const palette = {
    success: ['rgba(16,185,129,0.15)', '#10b981', '✅'],
    error: ['rgba(255,86,48,0.15)', '#ff5630', '❌'],
    info: ['rgba(99,102,241,0.15)', '#6366f1', 'ℹ️'],
};

export function ToastItem({notice, bottom, remove}: {notice: ToastNotice & {id: number}; bottom: number; remove(id: number): void}) {
    const {type, message, action, report, undo, duration} = notice;
    const [bg, color, icon] = palette[type === 'success' || type === 'error' ? type : 'info'];
    const [visible, setVisible] = useState(false);
    const [closing, setClosing] = useState(false);
    const [pending, setPending] = useState(false);
    const actionUsed = useRef(false);

    useEffect(() => {
        const frame = requestAnimationFrame(() => setVisible(true));
        const timer = setTimeout(() => setClosing(true), duration);
        return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
    }, [duration]);
    useEffect(() => {
        if (!closing) return;
        const timer = setTimeout(() => remove(notice.id), 350);
        return () => clearTimeout(timer);
    }, [closing, notice.id, remove]);

    async function activate() {
        if (closing || actionUsed.current) return;
        actionUsed.current = true;
        if (undo) {
            setPending(true);
            try {
                if (await undo.apply()) setClosing(true);
            } finally {
                actionUsed.current = false;
                setPending(false);
            }
        } else {
            setClosing(true);
            action?.callback();
        }
    }

    return <div className="app-toast" role="status" onClick={() => setClosing(true)}
        style={{bottom, zIndex:undo ? 10010 : 30000, gap:undo ? 15 : 10, justifyContent:undo ? 'space-between' : undefined,
            cursor:undo ? undefined : 'pointer', background:bg, border:'1px solid '+color, color,
            transform:visible && !closing ? 'translateX(0)' : 'translateX(120%)'}}>
        <span><span style={{fontSize:16}}>{icon}</span> {message}</span>
        {(undo || action) && <button type="button" className={undo ? 'toast-undo' : 'toast-action'} disabled={pending}
            onClick={event => { event.stopPropagation(); void activate(); }}>{pending ? '...' : undo?.label || action?.text || '↩️ Annuler'}</button>}
        {report && <button type="button" className="toast-report" title={report.title}
            onClick={event => { event.stopPropagation(); report.copy(); }}>{report.label}</button>}
    </div>;
}

function ToastStack() {
    const notices = useSyncExternalStore(subscribeToasts, toastSnapshot);
    return notices.map((notice, i) => <ToastItem key={notice.id} notice={notice}
        bottom={20 + 65 * (notices.length - 1 - i)} remove={removeToast} />);
}

let host: HTMLElement | undefined;
export function presentToast(notice: ToastNotice) {
    if (!host?.isConnected) {
        host = document.body.appendChild(document.createElement('div'));
        createRoot(host).render(<ToastStack />);
    }
    addToast(notice);
}
