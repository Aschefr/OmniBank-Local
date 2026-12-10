import { Fragment } from 'react';

export type Propagation = 'future' | 'single' | 'new-series' | 'cancel';
interface PropagationProps {
    t(key: string): string;
    canStartSeries: boolean;
    choose(choice: Propagation): void;
}

export function PropagationDialog({t, canStartSeries, choose}: PropagationProps) {
    const choices = [
        {value:'future', id:'btnPropagateAll', label:'btn_propagate_all', style:'primary'},
        {value:'single', id:'btnPropagateSingle', label:'btn_propagate_single', style:'secondary'},
        {value:'new-series', id:'btnPropagateNewSeries', label:'btn_propagate_new_series', style:'secondary'},
        {value:'cancel', id:undefined, label:'btn_cancel', style:'danger'},
    ] as const;
    return <div className="modal-overlay" id="propagateConfirmModal" style={{display:'flex', zIndex:10001}}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="propagateTitle" aria-describedby="propagateDescription">
            <h3 id="propagateTitle">{t('modal_edit_recurrence_title')}</h3>
            <p id="propagateDescription" style={{margin:'15px 0'}}>{t('modal_edit_recurrence_desc').split(/<br\s*\/?\s*>/i)
                .map((line, i) => <Fragment key={i}>{i > 0 && <br/>}{line}</Fragment>)}</p>
            <div className="modal-actions" style={{display:'flex', flexDirection:'column', gap:10}}>
                {choices.filter(choice => choice.value !== 'new-series' || canStartSeries).map(choice =>
                    <button type="button" key={choice.value} id={choice.id} className={'btn btn-' + choice.style} style={{width:'100%'}}
                        title={choice.value === 'new-series' ? t('btn_propagate_new_series_hint') : undefined}
                        onClick={() => choose(choice.value)}>{t(choice.label)}</button>)}
            </div>
        </div>
    </div>;
}

export interface SeriesActionsProps {
    reconciled: boolean;
    t(key: string): string;
    edit(): void;
    locate(): void;
    detach(): void;
}

export function SeriesActions({reconciled, t, edit, locate, detach}: SeriesActionsProps) {
    const button = {whiteSpace:'nowrap', fontSize:12, padding:'4px 10px', borderRadius:6, cursor:'pointer', fontWeight:600} as const;
    return <>
        <p style={{fontSize:12, color:'var(--text-muted)', margin:0, lineHeight:1.3, flex:'1 1 220px'}}>{t('hint_recurrence_edit')}</p>
        <button type="button" style={{...button, border:'1px solid var(--primary-color, var(--accent))', background:'var(--primary-color, var(--accent))', color:'white'}} onClick={edit}>{t('btn_edit_recurrence')}</button>
        <button type="button" style={{...button, border:'1px solid var(--accent)', background:'transparent', color:'var(--accent)'}} onClick={locate}>{t('btn_go_recurrences')}</button>
        {reconciled && <button type="button" id="op_rec_detach_btn" style={{...button, border:'1px solid var(--border-color)', background:'transparent', color:'var(--text-muted)'}}
            title={t('form_detach_recurrence_title')} onClick={detach}>{t('form_detach_recurrence_btn')}</button>}
    </>;
}
