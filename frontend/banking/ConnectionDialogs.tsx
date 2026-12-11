import {LineIcon} from '../layout/LineIcon';
import {AddConnectionHost} from './AddConnectionDialog';
import {createRef,useEffect,useImperativeHandle,useRef,useState,type ReactNode} from 'react';
import {AccountMappingRows,type MappingRows,type DraftMapping} from './AccountMappingRows';
import {ConnectionError,MappingLoading,type ErrorProps} from './ConnectionFeedback';
import {useBankDialogFocus} from './useBankDialogFocus';

type MappingContent={kind:'loading';message?:string}|{kind:'error';error:ErrorProps}|{kind:'rows';rows:MappingRows;key:number};
export const mappingDialog=createRef<{loading(message?:string):void;error(value:ErrorProps):void;rows(value:MappingRows):void;close():void}>();
function MappingHost({bank}:{bank:BankDialogProps['bank']}) {
    const [content,setContent]=useState<MappingContent|null>(null),generation=useRef(0);
    const t=(key:string)=>window.i18n.t(key);
    useImperativeHandle(mappingDialog,()=>({loading:message=>setContent({kind:'loading',message}),error:error=>setContent({kind:'error',error}),
        rows:rows=>setContent({kind:'rows',rows,key:++generation.current}),close:()=>setContent(null)}),[]);
    useEffect(()=>()=>{bank.closeMappingModal();},[bank]);
    if(!content)return null;
    return <BankMappingDialog open t={t} close={()=>bank.closeMappingModal()} ready={content.kind==='rows'}
        refresh={()=>{if(bank.activeConnId!=null)void bank.openMappingModal(bank.activeConnId,true);}}>
        {content.kind==='loading'?<MappingLoading message={content.message}/>:content.kind==='error'?<ConnectionError {...content.error} t={t}/>:
            <AccountMappingRows key={content.key} {...content.rows} save={(values:DraftMapping)=>bank.saveMapping(values)}/>}
    </BankMappingDialog>;
}
import {BankDialogFrame, type BankDialogProps} from './BankDialogFrame';

export function ConnectionDialogs({bank}: BankDialogProps) {
    return <>
        <AddConnectionHost />
        <MappingHost bank={bank}/>
    </>;
}

export function BankMappingDialog({open, save, ready=true, refresh, close, t, children}: {
    open?: boolean;
    save?(): void;ready?:boolean;
    refresh(): void;
    close(): void;
    t(key: string): string;
    children?: ReactNode;
}) {
    const closeButton=useBankDialogFocus(close);
    return <BankDialogFrame id="mappingModal" level={10000} opacity={0.65} open={open} labelledBy="mappingModalTitle">
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', width: '95%', maxWidth: '700px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 40px rgba(0,0,0,0.4)', overflow: 'hidden'}}>
            <div className="modal-header">
                <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                    <div className="modal-header-icon-badge"><LineIcon name="link"/></div>
                    <div className="modal-header-info">
                        <h3 id="mappingModalTitle" className="modal-header-title" data-i18n="bank_sync_mapping_title">{t('bank_sync_mapping_title')}</h3>
                    </div>
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={refresh} style={{fontSize: '12px', padding: '4px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px'}} title={t('bank_sync_refresh_mapping_tooltip')}>
                        <span><LineIcon name="arrows-clockwise"/></span> <span data-i18n="bank_sync_refresh_btn">{t('bank_sync_refresh_btn')}</span>
                    </button>
                    <button type="button" ref={closeButton} className="modal-close-btn" onClick={close} aria-label={t('btn_close')} title={t('btn_close')}>✕</button>
                </div>
            </div>
            <div style={{padding: '20px 24px', overflowY: 'auto', flex: '1'}}>
                <p style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0'}} data-i18n="bank_sync_mapping_desc">
                    {t('bank_sync_mapping_desc')}
                </p>
                <div id="mappingRowsContainer" style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>{children}</div>
            </div>
            <div className="modal-footer-pinned">
                <button type="button" className="btn btn-secondary" onClick={close} data-i18n="bank_sync_cancel">
                    {t('bank_sync_cancel')}
                </button>
                <button type={save?'button':'submit'} form={save?undefined:'bankMappingDraft'} disabled={!ready} className="btn btn-primary" onClick={save} data-i18n="bank_sync_save_mapping_btn">
                    {t('bank_sync_save_mapping_btn')}
                </button>
            </div>
        </div>
        </BankDialogFrame>;
}
