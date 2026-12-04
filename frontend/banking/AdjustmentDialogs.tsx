import type {BankDialogProps} from './BankDialogFrame';
import {BalanceAdjustmentDialog} from './BalanceAdjustmentDialog';
import {GhostLinkDialog} from './GhostLinkDialog';

export function AdjustmentDialogs({bank}:BankDialogProps) {
    return <>
        <BalanceAdjustmentDialog save={values => bank.saveBalanceAdjustment(values)}/>
        <GhostLinkDialog bank={bank}/>
    </>;
}
