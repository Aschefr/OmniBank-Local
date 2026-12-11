import {LineIcon} from '../layout/LineIcon';
import {useLayoutEffect,useRef,useState,type KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';

export function RegenerateContext({t,regenerate,disabled=false}:{disabled?:boolean; t(key:string):string; regenerate(instruction:string):Promise<boolean>}) {
    const [open,setOpen] = useState(false);
    const [instruction,setInstruction] = useState('');
    const [busy,setBusy] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const field = useRef<HTMLTextAreaElement>(null);
    useLayoutEffect(() => {
        if (!open) return;
        const previous = trigger.current;
        field.current?.focus();
        return () => {if (previous?.isConnected) previous.focus();};
    },[open]);
    function close() {setOpen(false);}
    function handleKey(event:KeyboardEvent<HTMLDivElement>) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            close();
        }
        if (event.key !== 'Tab') return;
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled');
        const last = buttons[buttons.length-1];
        if (event.shiftKey && event.target === field.current) {
            event.preventDefault();
            last?.focus();
        } else if (!event.shiftKey && event.target === last) {
            event.preventDefault();
            field.current?.focus();
        }
    }
    async function submit() {
        if (busy) return;
        setBusy(true);
        try {
            if (await regenerate(instruction.trim())) close();
        } finally {
            setBusy(false);
        }
    }
    return <>
        <button ref={trigger} disabled={disabled} className="context-action-btn" title={t('chat_context_btn_regenerate')}
            onClick={()=>{if (!busy) setInstruction('');setOpen(true);}}><LineIcon name="arrows-clockwise"/></button>
        {open && createPortal(
            <div id="contextRegenerateModal" style={{ display: 'flex', position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.6)', zIndex: '10000', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)', animation: 'fadeIn 0.2s ease' }} onKeyDown={handleKey} onClick={e => { if (e.target === e.currentTarget) close(); }}>
                <div role="dialog" aria-modal="true" aria-labelledby="contextRegenerateTitle" style={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-color)', borderRadius: '8px', width: '95%', maxWidth: '500px', padding: '24px', boxShadow: '0 20px 50px rgba(0,0,0,0.5)', animation: 'scaleIn 0.25s cubic-bezier(0.34,1.56,0.64,1)' }}>
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}><LineIcon name="arrows-clockwise"/> <span id="contextRegenerateTitle">{t('chat_context_regenerate_title')}</span></h3>
                    <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: 'var(--text-muted)' }}>{t('chat_context_regenerate_description')}</p>
                    <textarea ref={field} value={instruction} onChange={e=>setInstruction(e.currentTarget.value)} aria-label={t('chat_context_regenerate_title')} id="contextRegenerateInstruction" className="edit-textarea" style={{ minHeight: '80px' }}></textarea>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                        <button className="btn btn-secondary" onClick={close}><span id="contextRegenerateCancelBtn">{t('btn_cancel')}</span></button>
                        <button className="btn btn-primary" disabled={busy} id="contextRegenerateSubmitBtn" onClick={submit}><span id="contextRegenerateBtnLabel">{t(busy ? 'chat_context_regenerating' : 'chat_context_regenerate_btn')}</span></button>
                    </div>
                </div>
            </div>,
            trigger.current?.closest('.chat-wrapper') ?? document.body)}
    </>;
}
