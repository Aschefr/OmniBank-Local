import {LineIcon} from './layout/LineIcon';
import {useEffect, type ReactNode} from 'react';
type Translate = (key:string)=>string;

export function DrivenBadge({ t, size=10 }: { t: Translate; size?:number }) {
    return <span className="badge" title={t('autopilot_badge_driven_hint')} style={{ fontSize:size, fontWeight:700, padding:'2px 7px',
        borderRadius:4, background:'color-mix(in srgb, var(--success) 15%, transparent)', color:'var(--success)', border:'1px solid color-mix(in srgb, var(--success) 30%, transparent)',
        display:'inline-flex', alignItems:'center', gap:4 }}><LineIcon name="robot"/> {t('autopilot_badge_driven')}</span>;
}

interface Props {
    id:string; panelClass:string; headerClass?:string; titleId:string; title:string; description:string;
    active:boolean; badgeSize?:number; close():void; t:Translate; children:ReactNode;
}

export function AutomationDialog({id,panelClass,headerClass,titleId,title,description,active,badgeSize,close,t,children}:Props) {
    useEffect(() => {
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
        document.addEventListener('keydown', escape);
        return () => document.removeEventListener('keydown', escape);
    }, [close]);

    return <div id={id} className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) close(); }}
        style={{ position:'fixed', inset:0, zIndex:10000, background:'rgba(15,23,42,.85)', backdropFilter:'blur(6px)', display:'flex',
            alignItems:'center', justifyContent:'center', overflowY:'auto', padding:'clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px)', boxSizing:'border-box' }}>
        <div className={"modal "+panelClass} role="dialog" aria-labelledby={titleId} style={{ width:'96%', maxWidth:640, minWidth:0, maxHeight:'min(90vh, 90dvh)',
            display:'flex', flexDirection:'column', background:'var(--bg-surface)', color:'var(--text-main)', border:'1px solid var(--border-color)', borderRadius:9,
            boxShadow:'var(--shadow-md)', padding:0, overflow:'hidden', animation:'modalFadeIn 0.3s ease' }}>
            <div className={['automations-modal-header',headerClass].filter(Boolean).join(' ')}>
                <div style={{ display:'flex', alignItems:'center', gap:12, flex:1, minWidth:0 }}>
                    <div className="modal-header-icon-badge"><LineIcon name="gear-six"/></div>
                    <div className="modal-header-info">
                        <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}><h3 id={titleId} className="modal-header-title">{title}</h3>{active && <DrivenBadge t={t} size={badgeSize}/>}</div>
                        <div className="modal-header-desc">{description}</div>
                    </div>
                </div>
                <button type="button" className="modal-close-btn" onClick={close} title={t('btn_close')} aria-label={t('btn_close')}>✕</button>
            </div>
            {children}
        </div>
    </div>;
}
