import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor,within} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {PendingControls} from './PendingControls';

const items = Array.from({length:16},(_,i)=>({description:'Tram '+i,amount:12.75,type:'expense'}));
export default {
    title:'Banque/Opérations en attente', component:PendingControls,
    args:{confirmed:1,coming:2,fresh:16,confirmedItems:items.slice(0,1),freshItems:items,reviewVisible:true,
        review:fn(),commit:fn(),reconcile:fn(),t:(key:string)=>(fr as Record<string,string>)[key]},
} satisfies Meta<typeof PendingControls>;

export const Banner:StoryObj<typeof PendingControls> = {
    args:{purge:fn()},
    play:async ({args,canvas,userEvent})=>{
        await expect(canvas.getByText(fr.bank_sync_coming_in_banner,{exact:false})).toHaveTextContent('2');
        await expect(canvas.getByText('+ 1 '+fr.overview_more_unreconciled_ops+'...')).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.bank_sync_purge_btn)}));
        await expect(args.purge).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.bank_btn_reconcile_confirmed)}));
        await expect(args.reconcile).toHaveBeenCalledOnce();
    },
};

export const CollapsedReview:StoryObj<typeof PendingControls> = {
    args:{coming:0,disclosure:{collapsed:true,difference:'-0.25 €',toggle:fn()}},
    play:async ({args,canvas,userEvent})=>{
        const toggle=canvas.getByRole('button',{expanded:false});
        await expect(toggle).toHaveTextContent('-0.25 €');
        const review=canvas.getByRole('button',{name:new RegExp(fr.bank_sync_pending_review_btn)});
        await userEvent.click(review);
        await expect(args.review).toHaveBeenCalledWith(review);
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.ghost_commit_all)}));
        await expect(args.commit).toHaveBeenCalledOnce();
        await expect(args.disclosure!.toggle).not.toHaveBeenCalled();
        toggle.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.disclosure!.toggle).toHaveBeenCalledOnce();
    },
};

let finishReview:()=>void;
const pendingReview=fn(()=>new Promise<void>(resolve=>{finishReview=resolve;}));
export const LoadingReview:StoryObj<typeof PendingControls>={
    args:{review:pendingReview},
    play:async({canvas,userEvent})=>{
        const button=canvas.getByRole('button',{name:new RegExp(fr.bank_sync_pending_review_btn)});
        button.focus();await userEvent.keyboard('{Enter}');
        try {
            await expect(button).toBeDisabled();await expect(button).toHaveTextContent(fr.loading);
            await userEvent.keyboard('{Enter}');await expect(pendingReview).toHaveBeenCalledTimes(1);
        } finally {finishReview?.();}
        await waitFor(()=>expect(button).toBeEnabled());
        await expect(button).toHaveTextContent(fr.bank_sync_pending_review_btn);
    },
};

export const InspectBulkDetails:StoryObj<typeof PendingControls>={
    play:async({canvas,userEvent})=>{
        const reconcile=canvas.getByRole('button',{name:new RegExp(fr.bank_btn_reconcile_confirmed)}),commit=canvas.getByRole('button',{name:new RegExp(fr.ghost_commit_all)});
        await userEvent.hover(reconcile);
        await expect(within(canvas.getByRole('tooltip')).getByText('Tram 0')).toBeVisible();
        await userEvent.unhover(reconcile);
        await expect(canvas.queryByRole('tooltip')).toBeNull();
        commit.focus();
        await expect(within(await canvas.findByRole('tooltip')).getByText('Tram 14')).toBeVisible();
        await userEvent.tab();
        await expect(canvas.queryByRole('tooltip')).toBeNull();
    },
};
