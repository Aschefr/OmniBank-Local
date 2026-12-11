import {LineIcon} from '../layout/LineIcon';
import {useId, useRef, useState} from 'react';
import {copyReportText} from '../diagnostics/copyReportText';
import {mountDialog} from '../mountDialog';

interface Props {
    code: string;
    t(key: string, fallback: string): string;
    copy(code: string, host?: HTMLElement): Promise<void> | void;
    confirm(): void;
}

export function RecoveryCodeDialog({code, t, copy, confirm}: Props) {
    const title = useId();
    const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
    const box = useRef<HTMLDivElement>(null);
    const codeBox = useRef<HTMLDivElement>(null);
    const copyCode = async () => {
        try {
            await copy(code, box.current ?? undefined);
            setCopied('done');
        } catch {
            // Copie refusée : le code est sélectionné pour une copie à la main
            setCopied('failed');
            if (codeBox.current) window.getSelection()?.selectAllChildren(codeBox.current);
        }
    };
    return <div style={{position:'fixed', inset:0, zIndex:100000, background:'rgba(0,0,0,0.6)', display:'flex',
        alignItems:'center', justifyContent:'center', padding:20}}>
        <div ref={box} role="dialog" aria-modal="true" aria-labelledby={title} style={{maxWidth:440, width:'100%',
            background:'var(--bg-surface)', border:'1px solid var(--border-color)', borderRadius:10, padding:24,
            color:'var(--text-main)', textAlign:'center'}}>
            <div aria-hidden="true" style={{fontSize:36, marginBottom:8}}><LineIcon name="key"/></div>
            <h3 id={title} style={{margin:'0 0 8px'}}>{t('profiles_recovery_title', 'Code de récupération')}</h3>
            <p style={{fontSize:13, color:'var(--text-muted)', margin:'0 0 16px'}}>
                {t('profiles_recovery_hint', "Notez ce code et gardez-le en lieu sûr. Il permet de réinitialiser le PIN si vous l'oubliez. Il ne sera plus affiché.")}
            </p>
            <div ref={codeBox} data-recovery-code="" style={{fontFamily:'monospace', fontSize:22, fontWeight:700, letterSpacing:2,
                padding:12, borderRadius:10, background:'var(--bg-base)', border:'1px dashed var(--border-color)',
                userSelect:'all', marginBottom:copied === 'failed' ? 8 : 16}}>{code}</div>
            {copied === 'failed' && <p role="alert" style={{fontSize:12.5, color:'var(--warning)', margin:'0 0 12px'}}>
                {t('profiles_recovery_copy_failed', 'Copie automatique impossible : le code est sélectionné, copiez-le à la main.')}</p>}
            <div style={{display:'flex', gap:10}}>
                <button type="button" className="btn btn-secondary" style={{flex:1}} data-copy="" onClick={() => void copyCode()}>
                    {copied === 'done' ? <><LineIcon name="check"/> {t('profiles_recovery_copied', 'Copié')}</> : t('diag_btn_copy', 'Copier')}
                </button>
                <button type="button" className="btn btn-primary" style={{flex:1}} data-confirm="" onClick={confirm}>
                    {t('profiles_recovery_confirm', "J'ai noté ce code")}
                </button>
            </div>
        </div>
    </div>;
}

export function showRecoveryCodeDialog(code: string, t: Props['t']) {
    return new Promise<void>(resolve => {
        mountDialog(close => <RecoveryCodeDialog code={code} t={t}
            copy={(value, host) => copyReportText(value, host)}
            confirm={() => { close(); resolve(); }}/>);
    });
}
