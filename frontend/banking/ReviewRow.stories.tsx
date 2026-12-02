import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,fireEvent} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ReviewRow} from './ReviewRow';

const t=(key:string)=>(fr as Record<string,string>)[key] || key;
const actions={
    updateTxDate:fn(),onSyncDescInput:fn(),updateTxAmount:fn(),updateTxCat:fn(),toggleTxCheck:fn(),unlinkReviewRow:fn(),openLinkFromReview:fn(),
    restoreReviewRow:fn(),removeTxRow:fn(),viewTransactionInApp:fn(),classifyRowWithAI:fn(),onSmartBadgeClick:fn(),
};
const tx={csv_id:"tram'1",description:'Tram <A>',raw_description:'CB TRAM',date_operation:'2026-11-01',amount:12.75,raw_amount:-12.75};
export default {
    title:'Banque/Lignes de rapprochement',component:ReviewRow,
    decorators:[Story=><table><tbody><Story/></tbody></table>],
    args:{index:2,statement:false,aiEnabled:false,scores:true,tx,actions,labels:{t,tp:t},money:value=>value.toFixed(2)+' €'},
} satisfies Meta<typeof ReviewRow>;
export const Editable:StoryObj<typeof ReviewRow>={
    play:async({canvas,canvasElement,userEvent,args})=>{
        const description=canvas.getByLabelText(fr.col_description);
        await userEvent.type(description,' B');
        await expect(args.actions.onSyncDescInput).toHaveBeenLastCalledWith(2,tx.csv_id,description);
        const amount=canvas.getByRole('spinbutton');
        await fireEvent.change(amount,{target:{value:'0.01'}});
        await expect(args.actions.updateTxAmount).toHaveBeenCalledWith(2,tx.csv_id,'0.01');
        const date=canvasElement.querySelector<HTMLInputElement>('.sync-date')!;
        await fireEvent.change(date,{target:{value:'2026-12-01'}});
        await expect(args.actions.updateTxDate).toHaveBeenCalledWith(2,tx.csv_id,'2026-12-01');
        await userEvent.click(canvas.getByRole('checkbox'));
        await expect(args.actions.toggleTxCheck).toHaveBeenCalledWith(2,tx.csv_id,false);
        await userEvent.click(canvas.getByTitle(fr.bank_sync_relink_tooltip));
        await expect(args.actions.openLinkFromReview).toHaveBeenCalledWith(tx.csv_id);
        await expect(canvasElement.querySelector('.category-picker-trigger')).toHaveAttribute('data-direction','debit');
    },
};
export const Statement:StoryObj<typeof ReviewRow>={
    args:{statement:true,tx:{...tx,is_reconciled:true,match_score:64,audit_matched_id:41,audit_status:'auto_reconciled'}},
    play:async({canvas,userEvent,args})=>{
        await expect(canvas.getByText('- 12.75 €')).toBeVisible();
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(canvas.getByText('64')).toBeVisible();
        await userEvent.click(canvas.getByTitle(fr.bank_sync_view_tx_tooltip));
        await expect(args.actions.viewTransactionInApp).toHaveBeenCalledWith(41);
    },
};
