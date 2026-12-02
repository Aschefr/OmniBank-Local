import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {FormattedReply,type ReplyActions} from './FormattedReply';

const actions:ReplyActions={
    prepareReply:()=>({html:'<p>Transport</p>',cards:[{action:{id:42,updates:{amount:12.75}},id:'act_msg_903_0',applied:false,
        description:'Modifier #42',label:'Vérifier',bank:false,showDiff:true}],prompts:[{label:'Voir le budget',prompt:'Budget <A>'}]}),
    openActionModal:fn(),sendQuickSuggestion:fn(),recoverActionsForMessage:fn(async()=>{}),
    actionDifferences:async()=>[{label:'Montant',before:'9.50 €',after:'12.75 €'}],
};
export default {title:'Assistant/Réponse et actions',component:FormattedReply,args:{msg:{id:903,role:'assistant',content:''},actions,t:key=>key}} satisfies Meta<typeof FormattedReply>;
export const ReviewAndFollowUp:StoryObj<typeof FormattedReply>={
    play:async({canvas,userEvent})=>{
        await expect(await canvas.findByText('9.50 €')).toBeVisible();
        await expect(canvas.getByText('12.75 €')).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:'Vérifier'}));
        await expect(actions.openActionModal).toHaveBeenCalledWith('act_msg_903_0');
        await userEvent.click(canvas.getByRole('button',{name:/Voir le budget/}));
        await expect(actions.sendQuickSuggestion).toHaveBeenCalledOnce();
        await expect(actions.sendQuickSuggestion).toHaveBeenCalledWith('Budget <A>');
    },
};
export const RecoverAction:StoryObj<typeof FormattedReply>={
    args:{actions:{...actions,prepareReply:()=>({html:'<p>Action préparée</p>',recover:903,prompts:[],cards:[]})}},
    play:async({canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:/chat_btn_recover_action/}));
        await expect(actions.recoverActionsForMessage).toHaveBeenCalledWith(903);
    },
};
export const BankSyncRetry:StoryObj<typeof FormattedReply>={
    args:{actions:{...actions,
        prepareReply:()=>({html:'',prompts:[],cards:[{action:{action:'trigger_bank_sync'},id:'bank',applied:false,
            description:'Relevé bancaire',label:'Synchroniser',bank:true,showDiff:false}]}),
        openActionModal:fn(),
    }},
    play:async({canvas,userEvent,args})=>{
        const request = args.actions.openActionModal as ReturnType<typeof fn<ReplyActions['openActionModal']>>;
        request.mockImplementationOnce(async (_id, change) => {change?.('retry');});
        let finish = () => {};
        request.mockImplementationOnce(async (_id, change) => {
            change?.('syncing');
            await new Promise<void>(resolve => {finish=resolve;});
            change?.('started');
        });
        await userEvent.click(canvas.getByRole('button',{name:/Synchroniser/}));
        await userEvent.click(await canvas.findByRole('button',{name:/chat_btn_sync_retry/}));
        await expect(canvas.getByRole('button',{name:/chat_sync_in_progress/})).toBeDisabled();
        finish();
        await expect(await canvas.findByRole('button',{name:/chat_sync_success_btn/})).toBeDisabled();
        await expect(request).toHaveBeenCalledTimes(2);
    },
};
