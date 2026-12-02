import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';

type Feedback = {state:'uploading'} | {state:'loading'; mode:'direct' | 'ai'} |
    {state:'error'; mode:'direct' | 'ai'; detail?:string; retry?:()=>void};

export function ImportFeedback({feedback, translate:t}: {feedback:Feedback; translate:(key:string)=>string}) {
    if (feedback.state === 'uploading') return <>{t('msg_uploading_attachments')}</>;
    const ai = feedback.mode === 'ai';
    if (feedback.state === 'loading') return <div className="import-loading-box" role="status">
        <div className="import-spinner"/>
        <div className="import-loading-text">{t(ai ? 'msg_ai_analyzing' : 'msg_analyzing')}</div>
        <div className="import-loading-hint">{t(ai ? 'msg_ai_analyzing_hint' : 'msg_analyzing_hint')}</div>
    </div>;
    return <div className="import-error-box" role="alert">
        <div className="import-error-title">⚠️ {t(ai ? 'msg_ai_error_title' : 'msg_heuristic_error_title')}</div>
        <div className="import-error-detail">{feedback.detail || t('msg_unknown_error')}</div>
        <div className="import-error-tip">💡 {t(ai ? 'msg_ai_error_tip' : 'msg_heuristic_error_tip')}</div>
        {feedback.retry && <div style={{marginTop:12}}>
            <button className="btn btn-primary" onClick={feedback.retry} style={{fontSize:13,display:'inline-flex',alignItems:'center',gap:6}}>
                <span>🧠</span> <span>{t('btn_analyze_ai')}</span>
            </button>
        </div>}
    </div>;
}

export function renderImportFeedback(feedback: Feedback) {
    const host = document.getElementById('importDataDesc');
    if (!host) return;
    host.style.display = 'block';
    host.style.color = '';
    flushSync(() => containerRoot(host).render(<ImportFeedback feedback={feedback} translate={key => window.i18n.t(key)}/>));
}
