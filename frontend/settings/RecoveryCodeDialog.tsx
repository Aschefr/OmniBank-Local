import {useId} from 'react';
import {mountDialog} from '../mountDialog';

interface Props {
    code: string;
    t(key: string, fallback: string): string;
    copy(code: string): void;
    confirm(): void;
}

export function RecoveryCodeDialog({code, t, copy, confirm}: Props) {
    const title = useId();
    return <div style={{position:'fixed', inset:0, zIndex:100000, background:'rgba(0,0,0,0.6)', display:'flex',
        alignItems:'center', justifyContent:'center', padding:20}}>
        <div role="dialog" aria-modal="true" aria-labelledby={title} style={{maxWidth:440, width:'100%',
            background:'var(--bg-surface)', border:'1px solid var(--border-color)', borderRadius:10, padding:24,
            color:'var(--text-main)', textAlign:'center'}}>
            <div aria-hidden="true" style={{fontSize:36, marginBottom:8}}>🗝️</div>
            <h3 id={title} style={{margin:'0 0 8px'}}>{t('profiles_recovery_title', 'Code de récupération')}</h3>
            <p style={{fontSize:13, color:'var(--text-muted)', margin:'0 0 16px'}}>
                {t('profiles_recovery_hint', "Notez ce code et gardez-le en lieu sûr. Il permet de réinitialiser le PIN si vous l'oubliez. Il ne sera plus affiché.")}
            </p>
            <div data-recovery-code="" style={{fontFamily:'monospace', fontSize:22, fontWeight:700, letterSpacing:2,
                padding:12, borderRadius:10, background:'var(--bg-base)', border:'1px dashed var(--border-color)',
                userSelect:'all', marginBottom:16}}>{code}</div>
            <div style={{display:'flex', gap:10}}>
                <button type="button" className="btn btn-secondary" style={{flex:1}} data-copy="" onClick={() => copy(code)}>
                    {t('diag_btn_copy', 'Copier')}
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
            copy={value => { navigator.clipboard?.writeText(value).catch(() => {}); }}
            confirm={() => { close(); resolve(); }}/>);
    });
}
