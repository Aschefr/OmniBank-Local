import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import type {BankActions} from './BankDialogFrame';
import {ConnectionDialogs} from './ConnectionDialogs';
import {BankProgressDialogs} from './BankProgressDialogs';
import {StatementReviewDialog} from './StatementReviewDialog';
import {BankSecurityDialogs} from './BankSecurityDialogs';
import {AdjustmentDialogs} from './AdjustmentDialogs';
import {BankDeleteDialog} from './BankDeleteDialog';

export function ensureBankModals(bank:BankActions, aiEnabled:boolean) {
    if (document.getElementById('bankSyncGlobalModalsContainer')) return;
    const container = document.createElement('div');
    container.id = 'bankSyncGlobalModalsContainer';
    document.body.appendChild(container);
    const props = {bank, aiEnabled};
    flushSync(() => containerRoot(container).render(<>
        <ConnectionDialogs {...props}/>
        <BankProgressDialogs {...props}/>
        <StatementReviewDialog {...props}/>
        <BankSecurityDialogs {...props}/>
        <AdjustmentDialogs {...props}/>
        <BankDeleteDialog cancel={() => bank._cancelConfirm()} confirm={() => bank._submitConfirm()} t={key => window.i18n.t(key)}/>
        <div id="bankSyncToastContainer" style={{position: 'fixed', bottom: '24px', right: '24px', zIndex: '9999', display: 'flex', flexDirection: 'column', gap: '10px', pointerEvents: 'none'}}></div>
    </>));
}
