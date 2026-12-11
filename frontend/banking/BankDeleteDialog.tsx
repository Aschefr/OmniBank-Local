import {LineIcon} from '../layout/LineIcon';
import {createRef,useImperativeHandle,useState} from 'react';
import {useBankDialogFocus} from './useBankDialogFocus';
import {BankDialogFrame} from './BankDialogFrame';

export const bankConfirmation=createRef<(details:{title:string;message:string}|null)=>void>();

export function BankDeleteDialog({cancel, confirm, t}: {
    cancel():void; confirm():void; t(key:string):string;
}) {
    const [details,setDetails]=useState<{title:string;message:string}|null>(null);
    useImperativeHandle(bankConfirmation,()=>setDetails,[]);
    const closeButton=useBankDialogFocus(cancel,!!details);
    return <>
        <BankDialogFrame id="confirmDeleteModal" level={10200} opacity={0.7} open={!!details} labelledBy="confirmDeleteTitle">
            <div style={{background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', width: '95%', maxWidth: '440px', padding: '24px', textAlign: 'center', boxShadow: '0 25px 50px rgba(0,0,0,0.5)'}}>
            <div style={{fontSize: '40px', marginBottom: '12px'}}><LineIcon name="trash"/></div>
            <h3 id="confirmDeleteTitle" style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '700', color: 'var(--text-main)'}}>
                {details?.title ?? t('bank_sync_delete_title')}
            </h3>
            <p id="confirmDeleteMsg" style={{fontSize: '13px', color: 'var(--text-muted)', lineHeight: '1.4', margin: '0 0 20px 0'}}>
                {details?.message ?? t('bank_sync_delete_msg')}
            </p>
            <div style={{display: 'flex', gap: '10px'}}>
                <button ref={closeButton} className="btn btn-secondary" style={{flex: '1'}} onClick={cancel} data-i18n="bank_sync_btn_cancel">
                    {t('bank_sync_btn_cancel')}
                </button>
                <button className="btn btn-danger" style={{flex: '1', fontWeight: '700', background: 'var(--danger)', color: 'white'}} onClick={confirm} data-i18n="bank_sync_delete_confirm_btn">
                    {t('bank_sync_delete_confirm_btn')}
                </button>
            </div>
        </div>
        </BankDialogFrame>
    </>;
}
