import {statementReviewState} from '../banking/statementReviewState';
import {useLayoutEffect, useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor, within} from 'storybook/test';
import {StatementReviewDialog} from '../banking/StatementReviewDialog';
import {bankReview} from '../banking/review';
import {ReviewRow} from '../banking/ReviewRow';
import {categoryPicker} from '../categories/categoryPicker';

const actions = {
    onCsvAccountChanged:fn(), switchReviewMode:fn(), toggleCheckAll:fn(), setReviewFilter:fn(),
    toggleReviewScores:fn(), retryAccountSync:fn(), dismissSuspiciousAlert:fn(), categorizeAllNewAI:fn(),
    closeReviewModal:fn(), commitSync:fn(), purgePendingAndClose:fn(),
};

function ReviewFixture() {
    const [ready,setReady]=useState(false);
    useLayoutEffect(()=>{
        const original=window.i18n;
        window.i18n=Object.assign(Object.create(original ?? null),{t:(key:string)=>key});
        statementReviewState.update({open:true,csv:true,accounts:[{id:17,name:'Imported account'}],suspicious:'Fixture warning',filterCounts:{coming:2}});
        setReady(true);
        return ()=>{window.i18n=original;statementReviewState.reset();};
    },[]);
    const bank=actions as unknown as Parameters<typeof StatementReviewDialog>[0]['bank'];
    return ready && <StatementReviewDialog bank={bank} aiEnabled={true}/>;
}

const meta={component:ReviewFixture,title:'Import/Statement review'} satisfies Meta<typeof ReviewFixture>;
export default meta;

export const ReviewControls:StoryObj<typeof meta>={
    play:async({canvasElement,userEvent})=>{
        const modal=await waitFor(()=>{
            const element=canvasElement.querySelector<HTMLElement>('#bankSyncReviewModal');
            if (!element) throw new Error('Review fixture did not mount');
            return element;
        });
        async function activate(selector:string) {
            const button=modal.querySelector<HTMLButtonElement>(selector)!;
            button.focus();
            await userEvent.keyboard('{Enter}');
        }
        await activate('#btnReviewModeStatement');
        await expect(actions.switchReviewMode).toHaveBeenCalledWith('statement');
        await activate('#btnReviewModePending');
        await expect(actions.switchReviewMode).toHaveBeenCalledWith('pending');
        const account=modal.querySelector<HTMLSelectElement>('#reviewCsvAccountSelect')!;
        await userEvent.selectOptions(account,'17');
        await expect(actions.onCsvAccountChanged).toHaveBeenCalledWith('17');
        await userEvent.click(modal.querySelector<HTMLInputElement>('#syncCheckAll')!);
        await expect(actions.toggleCheckAll).toHaveBeenCalledWith(false);
        for (const [suffix,value] of [['Pending','pending'],['All','all'],['AutoReconciled','auto_reconciled'],['AutoCommitted','auto_committed'],
            ['Add','add'],['Reconcile','reconcile'],['Coming','coming'],['AlreadyInDb','already_in_db'],['Ignored','ignored']]) {
            const filter=modal.querySelector<HTMLButtonElement>('#btnSyncFilter'+suffix)!;
            statementReviewState.update({statement:['AutoReconciled','AutoCommitted','AlreadyInDb'].includes(suffix),csv:false});
            await waitFor(()=>expect(filter).toBeVisible());
            await activate('#'+filter.id);
            await expect(actions.setReviewFilter).toHaveBeenLastCalledWith(value);
        }
        await activate('#btnSyncToggleScores');
        await expect(actions.toggleReviewScores).toHaveBeenCalledOnce();
        await activate('#btnSyncCategorizeAllAI');
        await expect(actions.categorizeAllNewAI).toHaveBeenCalledOnce();
        const banner=modal.querySelector<HTMLElement>('#reviewSuspiciousBanner')!;
        await userEvent.click(banner.querySelectorAll('button')[0]);
        await expect(actions.retryAccountSync).toHaveBeenCalledOnce();
        await userEvent.click(banner.querySelectorAll('button')[1]);
        await expect(actions.dismissSuspiciousAlert).toHaveBeenCalledOnce();
        await activate('.review-btn-purge');
        await expect(actions.purgePendingAndClose).toHaveBeenCalledOnce();
        await expect(actions.commitSync).not.toHaveBeenCalled();
        await activate('.review-btn-cancel');
        await expect(actions.closeReviewModal).toHaveBeenCalledOnce();
        await activate('#btnCommitSync');
        await expect(actions.commitSync).toHaveBeenCalledOnce();
    },
};

export const PurgeConfirmation:StoryObj<typeof meta>={
    play:async({canvasElement,userEvent})=>{
        const modal=await waitFor(()=>{
            const element=canvasElement.querySelector<HTMLElement>('#bankSyncReviewModal');
            if (!element) throw new Error('Review fixture did not mount');
            return element;
        });
        const confirm=fn(async()=>false);
        const clearAllCaches=fn(async()=>{});
        const closeReviewModal=fn();
        const host={clearAllCaches,closeReviewModal} as unknown as ThisParameterType<typeof bankReview.purgePendingAndClose>;
        const original=window.showInlineConfirm;
        window.showInlineConfirm=confirm;
        try {
            actions.purgePendingAndClose.mockImplementation(()=>bankReview.purgePendingAndClose.call(host));
            const button=modal.querySelector<HTMLButtonElement>('.review-btn-purge')!;
            await userEvent.click(button);
            await expect(confirm).toHaveBeenCalledOnce();
            await expect(clearAllCaches).not.toHaveBeenCalled();
            await expect(closeReviewModal).not.toHaveBeenCalled();
            confirm.mockResolvedValue(true);
            await userEvent.click(button);
            await waitFor(()=>expect(closeReviewModal).toHaveBeenCalledOnce());
            await expect(clearAllCaches).toHaveBeenCalledOnce();
        } finally {
            window.showInlineConfirm=original;
            actions.purgePendingAndClose.mockReset();
        }
    },
};

const rowActions={
    updateTxDate:fn(),onSyncDescInput:fn(),updateTxAmount:fn(),updateTxCat:fn(),toggleTxCheck:fn(),
    unlinkReviewRow:fn(),openLinkFromReview:fn(),restoreReviewRow:fn(),removeTxRow:fn(),
    viewTransactionInApp:fn(),classifyRowWithAI:fn(),onSmartBadgeClick:fn(),
};

export const EditableRowActions:StoryObj<typeof meta>={
    render:()=>{
        const key=(label:string)=>label;
        return <table><tbody>{[
            {csv_id:'linked',is_reconciled:true,description:'Linked'},
            {csv_id:'ignored',is_dismissed:true,description:'Ignored'},
            {csv_id:'draft',description:'Draft',smart_suggested:true,raw_amount:-12.35},
        ].map(tx=><ReviewRow key={tx.csv_id} index={0} statement={false} aiEnabled scores={false} tx={{amount:12.35,date_operation:'2026-03-01',...tx}}
            actions={rowActions} labels={{t:key,tp:key}} money={value=>value.toFixed(2)}/>)}</tbody></table>;
    },
    play:async({canvas,canvasElement,userEvent})=>{
        const rows=canvas.getAllByRole('row');
        const [linked,ignored,draft]=rows.map(row=>within(row));
        await userEvent.click(linked.getByTitle('bank_sync_unlink_tooltip'));
        await expect(rowActions.unlinkReviewRow).toHaveBeenCalledWith('linked');
        await userEvent.click(ignored.getByTitle('bank_sync_btn_restore'));
        await expect(rowActions.restoreReviewRow).toHaveBeenCalledWith('ignored');
        await userEvent.click(draft.getByTitle('smart_label_ai_classify_tooltip'));
        await expect(rowActions.classifyRowWithAI).toHaveBeenCalledWith('draft',expect.any(HTMLButtonElement));
        await userEvent.click(draft.getByTitle('bank_sync_ignore_row_tooltip'));
        await expect(rowActions.removeTxRow).toHaveBeenCalledWith('draft');
        await userEvent.click(draft.getByRole('button',{name:/smart_review_badge/}));
        await expect(rowActions.onSmartBadgeClick).toHaveBeenCalledWith('draft');
        const previous=window.app;
        window.app={...previous,categoriesList:[{id:41,name:'Transit',type:'expense_var',is_closed:false}]};
        try {
            rows[2].querySelector<HTMLElement>('.category-picker-trigger')!.focus();
            await userEvent.keyboard('{Enter}');
            const search=await waitFor(()=>{
                const element=canvasElement.ownerDocument.querySelector<HTMLInputElement>('#categoryPickerPopover .cat-picker-search-input');
                if (!element) throw new Error('Category picker did not open');
                return element;
            });
            await userEvent.type(search,'Transit{ArrowDown}{Enter}');
            await expect(rowActions.updateTxCat).toHaveBeenCalledWith(0,'draft','Transit');
        } finally {
            categoryPicker.close();
            window.app=previous;
        }
    },
};
