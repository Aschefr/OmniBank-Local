import {LineIcon} from '../layout/LineIcon';
type Feedback = {state:'uploading'} | {state:'loading'; mode:'direct' | 'ai'} |
    {state:'error'; mode:'direct' | 'ai'; detail?:string; canRetryWithAI?:boolean};

export function ImportFeedback({feedback, translate:t, onRetryWithAI}: {feedback:Feedback; translate:(key:string)=>string; onRetryWithAI?:()=>void}) {
    if (feedback.state === 'uploading') return <>{t('msg_uploading_attachments')}</>;
    const ai = feedback.mode === 'ai';
    if (feedback.state === 'loading') return <div className="import-loading-box" role="status">
        <div className="import-spinner"/>
        <div className="import-loading-text">{t(ai ? 'msg_ai_analyzing' : 'msg_analyzing')}</div>
        <div className="import-loading-hint">{t(ai ? 'msg_ai_analyzing_hint' : 'msg_analyzing_hint')}</div>
    </div>;
    return <div className="import-error-box" role="alert">
        <div className="import-error-title"><LineIcon name="warning"/> {t(ai ? 'msg_ai_error_title' : 'msg_heuristic_error_title')}</div>
        <div className="import-error-detail">{feedback.detail || t('msg_unknown_error')}</div>
        <div className="import-error-tip"><LineIcon name="lightbulb"/> {t(ai ? 'msg_ai_error_tip' : 'msg_heuristic_error_tip')}</div>
        {feedback.canRetryWithAI && onRetryWithAI && <div style={{marginTop:12}}>
            <button className="btn btn-primary" onClick={onRetryWithAI} style={{fontSize:13,display:'inline-flex',alignItems:'center',gap:6}}>
                <span><LineIcon name="brain"/></span> <span>{t('btn_analyze_ai')}</span>
            </button>
        </div>}
    </div>;
}
