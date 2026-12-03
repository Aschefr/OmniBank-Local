import {chatActivity} from './activity';
import {reportDraft, submitChatDraft} from './reportDraft';
import {streamLines} from './stream';
import {submitChatAction} from './actionControls';
import {closestTransaction} from './actionPreviews';
import {chatScroll,installAutoScrollPreference,canResumeScroll} from './scrollState';
import {ReplyVersions} from './ChatTimeline';
import {extractActions} from './messageContent';
import {chatEntities} from './entities';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, spyOn, waitFor } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { ChatScreen, type ChatActions } from './ChatScreen';

const actions: ChatActions = {
    addFactManual: fn(), askDefaultQuestion: fn(), changeSessionRole: fn(),
    createNewSession: fn(), regenerateActiveSessionTitle: fn(), sendMessage: fn(),
    startRenameActiveSession: fn(), stopGeneration: fn(), toggleAutoScroll: fn(),
    toggleInfoPanel: fn(), toggleMemoryModal: fn(), selectSession: fn(),
    startRenameSession: fn(), saveSessionRename: fn(), cancelRenameSession: fn(),
    regenerateSessionTitle: fn(), deleteSession: fn(), confirmDeleteSession: fn(),
    cancelDeleteSession: fn(), startDeleteGroup: fn(), confirmDeleteGroup: fn(), cancelDeleteGroup: fn(),
};
const sidebar = {
    groups: [{ key: 'today', title: fr.chat_section_today, items: [{ id: 1, title: 'Budget familial', role: 'advisor' }] }],
    activeSessionId: 1, deletingSessionId: null, deletingGroupKey: null, renamingSessionId: null,
};
export default { title: 'Écrans/Assistant', component: ChatScreen,
    args: { actions, sidebar, t: key => (fr as Record<string, string>)[key] ?? key } } satisfies Meta<typeof ChatScreen>;
type Story = StoryObj<typeof ChatScreen>;

export const Composer: Story = {
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.selectOptions(canvas.getByRole('combobox'), 'alerts');
        await expect(args.actions.changeSessionRole).toHaveBeenCalledWith('alerts');
        const input = canvas.getByPlaceholderText(fr.chat_ph_message);
        await userEvent.type(input, 'Budget{Shift>}{Enter}{/Shift}mensuel');
        await expect(input).toHaveValue('Budget\nmensuel');
        await expect(args.actions.sendMessage).not.toHaveBeenCalled();
        await userEvent.keyboard('{Enter}');
        const send = canvas.getByRole('button', { name: fr.chat_btn_send });
        await userEvent.click(send);
        await expect(args.actions.sendMessage).toHaveBeenCalledTimes(2);
    },
};
export const RenameSession: Story = {
    args: { sidebar: { ...sidebar, renamingSessionId: 1 } },
    play: async ({ canvas, userEvent, args }) => {
        const input = canvas.getByDisplayValue('Budget familial');
        await expect(input).toHaveFocus();
        await userEvent.keyboard('Épargne{Enter}');
        await expect(input).toHaveValue('Épargne');
        await expect(args.actions.saveSessionRename).toHaveBeenCalledWith(1);
        await userEvent.keyboard('{Escape}');
        await expect(args.actions.cancelRenameSession).toHaveBeenCalledOnce();
    },
};

export const ConfirmGroupDeletion: Story = {
    args: { sidebar: { ...sidebar, deletingGroupKey: 'today' } },
    play: async ({canvas, userEvent, args}) => {
        const confirm = canvas.getByTitle(fr.chat_confirm_delete);
        await userEvent.click(confirm);
        await expect(args.actions.confirmDeleteGroup).toHaveBeenCalledWith('today');
    },
};

export const HistoricalBadges: StoryObj = {
    render: () => {
        const view = {...chatEntities,_entityCache:{accounts:[], categories:[], budgets:[], recurrences:[], transactions:[]}};
        const html = view.enrichWithEntityBadges('<p>Voyage et Voyage annuel</p><code>Voyage</code>',
            {'budget:Voyage':{id:1},'budget:Voyage annuel':{id:2}});
        return <div dangerouslySetInnerHTML={{__html:html}}/>;
    },
    play: async ({canvas}) => {
        await expect(canvas.getAllByRole('button')).toHaveLength(2);
        await expect(canvas.getByRole('button',{name:/Voyage annuel/})).toHaveAttribute('data-entity-id','2');
    },
};

export const TransactionCorrection: StoryObj = {
    render: () => {
        const reply = 'Correction proposée. {"id":42,"updates":{"amount":12.75,"description":"Billet {aller}"}}';
        const {actions, content} = extractActions(reply);
        const params = actions[0]?.params;
        return <article><p>{content}</p><output>{String(params?.description)} · {String(params?.amount)} €</output></article>;
    },
    play: async ({canvas}) => {
        await expect(canvas.getByText('Correction proposée.')).toBeVisible();
        await expect(canvas.getByText('Billet {aller} · 12.75 €')).toBeVisible();
    },
};

const switchVersion=fn<(index:number) => Promise<void>>(),removeVersion=fn<(index:number) => Promise<void>>();
export const OptimizedReply: StoryObj = {
    render: () => <ReplyVersions msg={{
        id:42, role:'assistant', content:'', active_variant_index:1,
        variants:[{origin:'initial'}, {origin:'auto_correction', summary:'Correction', critique:'Montant vérifié'}],
    }} t={key=>(fr as Record<string,string>)[key] || key} switchLabel={n=>'v'+n} select={switchVersion} remove={removeVersion}/>,
    play: async ({canvas,userEvent}) => {
        let finish!:()=>void;
        switchVersion.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
        const first=canvas.getAllByRole('tab')[0];
        first.focus();
        await userEvent.keyboard('{Enter}');
        await expect(switchVersion).toHaveBeenCalledWith(0);
        const remove=canvas.getByRole('button',{name:'✕'});
        await expect(remove).toBeDisabled();
        finish();
        await waitFor(()=>expect(remove).toBeEnabled());
        const confirm=spyOn(window,'confirm');
        try {
            confirm.mockReturnValueOnce(false).mockReturnValueOnce(true);
            await userEvent.click(remove);
            await expect(removeVersion).not.toHaveBeenCalled();
            await userEvent.click(remove);
            await expect(confirm).toHaveBeenCalledWith(fr.chat_variant_delete_confirm);
            await expect(removeVersion).toHaveBeenCalledWith(1);
        } finally {confirm.mockRestore();}
        await expect(canvas.getAllByRole('tab')).toHaveLength(2);
        await expect(canvas.getByRole('tab', {selected:true})).toHaveAttribute('title','Correction');
        await expect(canvas.getByText(/Montant vérifié/)).toBeVisible();
        await expect(canResumeScroll(8,401)).toBe(true);
        await expect(canResumeScroll(9,401)).toBe(false);
        await expect(canResumeScroll(8,400)).toBe(false);
    },
};

export const SwitchToCorrection:StoryObj = {
    render:()=><ReplyVersions msg={{id:42,role:'assistant',content:'12,75 €',active_variant_index:0,
        variants:[{origin:'initial'},{origin:'auto_correction',summary:'19,55 €'}]}}
        t={key=>(fr as Record<string,string>)[key] || key} switchLabel={n=>'v'+n} select={switchVersion} remove={removeVersion}/>,
    play:async({canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('tab',{selected:true}));
        await expect(switchVersion).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button',{name:'v2'}));
        await expect(switchVersion).toHaveBeenCalledWith(1);
    },
};
export const AutoScrollPreference: Story = {
    play: async ({canvasElement}) => {
        const previous = localStorage.getItem('chat_autoscroll_enabled');
        try {
            const first = {autoScrollEnabled:true};
            installAutoScrollPreference(first);
            first.autoScrollEnabled = false;
            const reopened = {autoScrollEnabled:true};
            installAutoScrollPreference(reopened);
            await expect(reopened.autoScrollEnabled).toBe(false);
            reopened.autoScrollEnabled = true;
            await expect(localStorage.getItem('chat_autoscroll_enabled')).toBe('true');
            await expect(canvasElement.querySelector('#chatAutoScrollToggle')).toBeInTheDocument();
        } finally {
            if (previous === null) localStorage.removeItem('chat_autoscroll_enabled');
            else localStorage.setItem('chat_autoscroll_enabled', previous);
        }
    },
};

export const MatchedTransaction: StoryObj = {
    render: () => {
        const transactions = [
            {id:2, description:'Train', amount:12.50},
            {id:3, description:'Café', amount:12.50},
        ];
        const match = closestTransaction(transactions, {description:'cafe',amount:'12.50'});
        return <p>{match?.description} · {match?.amount?.toFixed(2)} €</p>;
    },
    play: async ({canvas}) => {
        await expect(canvas.getByText('Café · 12.50 €')).toBeVisible();
        await expect(closestTransaction([{id:1,description:''}], {description:'Train'})).toBeUndefined();
    },
};

export const ApplyReviewedCorrection: Story = {
    play: async () => {
        const originalFetch = window.fetch;
        const request = fn(async () => new Response(JSON.stringify({already_applied:true})));
        window.fetch = request;
        try {
            const result = await submitChatAction({action:'apply_transaction_correction',
                params:{transaction_id:42,amount:12.75},_messageId:903},'act_msg_903_0','Marie');
            await expect(request).toHaveBeenCalledWith('/api/chat/apply-action',{
                method:'POST', headers:{'Content-Type':'application/json','X-User-Name':'Marie'},
                body:JSON.stringify({action:'apply_transaction_correction',params:{transaction_id:42,amount:12.75},
                    message_id:903,action_id:'act_msg_903_0',user_name:'Marie'}),
            });
            await expect(result.already_applied).toBe(true);
        } finally {
            window.fetch = originalFetch;
        }
    },
};

export const FragmentedReply: StoryObj = {
    render: () => <output aria-label="Réponse" />,
    play: async ({canvas}) => {
        const wire = new TextEncoder().encode('data: {"content":"Épargne"}\r\ndata: [DONE]');
        const reader = new ReadableStream<Uint8Array>({
            start(controller) {
                for (const byte of wire) controller.enqueue(Uint8Array.of(byte));
                controller.close();
            },
        }).getReader();
        const lines: string[] = [];
        for await (const batch of streamLines(reader)) lines.push(...batch);
        await expect(lines).toEqual(['data: {"content":"Épargne"}\r','data: [DONE]']);
        const output = canvas.getByLabelText('Réponse');
        output.textContent = JSON.parse(lines[0].slice(6)).content;
        await expect(output).toHaveTextContent('Épargne');
    },
};

export const SessionMenu:Story = {
    play:async ({canvas,userEvent,args}) => {
        const more = canvas.getByTitle(fr.chat_session_menu_title);
        await userEvent.click(more);
        await expect(more).toHaveAttribute('aria-expanded','true');
        await userEvent.keyboard('{Escape}');
        await expect(more).toHaveFocus();
        await expect(more).toHaveAttribute('aria-expanded','false');
        await userEvent.click(more);
        await userEvent.click(document.body);
        await expect(more).toHaveAttribute('aria-expanded','false');
        await userEvent.click(more);
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.chat_session_rename)}));
        await expect(args.actions.startRenameSession).toHaveBeenCalledWith(1);
        await expect(more).toHaveAttribute('aria-expanded','false');
    },
};

export const MobileDrawer:Story = {
    play:async ({canvasElement,canvas,userEvent,args}) => {
        const trigger = canvasElement.querySelector<HTMLButtonElement>('#chatMenuBtn')!;
        const backdrop = canvasElement.querySelector<HTMLElement>('#chatSidebarBackdrop')!;
        trigger.click();
        await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded','true'));
        await expect(backdrop).toHaveClass('open');
        backdrop.click();
        await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded','false'));
        trigger.click();
        await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded','true'));
        await userEvent.click(canvas.getByText('Budget familial'));
        await expect(trigger).toHaveAttribute('aria-expanded','false');
        await expect(args.actions.selectSession).toHaveBeenCalledWith(1);
    },
};

export const ScrollGestures:Story = {
    args:{actions:{...actions,toggleAutoScroll:enabled => {
        chatScroll.enabled = enabled;
        if (enabled) chatScroll.paused = false;
    }}},
    play:async ({canvasElement,userEvent}) => {
        const box = canvasElement.querySelector<HTMLDivElement>('#chatMessages')!;
        const label = canvasElement.querySelector<HTMLElement>('#chatAutoScrollText')!;
        const toggle = canvasElement.querySelector<HTMLInputElement>('#chatAutoScrollToggle')!;
        const touch = (clientY:number) => new Touch({target:box,identifier:1,clientY});
        const enabled = chatScroll.enabled;
        const paused = chatScroll.paused;
        try {
            chatScroll.enabled = true;
            chatScroll.paused = false;
            await fireEvent.wheel(box,{deltaY:-1});
            await waitFor(() => expect(label).toHaveTextContent(fr.chat_autoscroll_debraye));
            await userEvent.click(label);
            await expect(label).toHaveTextContent(fr.chat_autoscroll_active);
            await fireEvent.touchStart(box,{touches:[touch(50)]});
            await fireEvent.touchMove(box,{touches:[touch(60)]});
            await waitFor(() => expect(label).toHaveTextContent(fr.chat_autoscroll_debraye));
            await fireEvent.wheel(box,{deltaY:5});
            await expect(label).toHaveTextContent(fr.chat_autoscroll_debraye);
            await waitFor(async () => {
                await fireEvent.touchMove(box,{touches:[touch(40)]});
                await expect(label).toHaveTextContent(fr.chat_autoscroll_active);
            });
            box.focus();
            await userEvent.keyboard('{Home}');
            await expect(label).toHaveTextContent(fr.chat_autoscroll_debraye);
            await waitFor(async () => {
                await userEvent.keyboard('{End}');
                await expect(label).toHaveTextContent(fr.chat_autoscroll_active);
            },{interval:100});
            await userEvent.click(toggle);
            await expect(toggle).not.toBeChecked();
            await expect(label).toHaveTextContent(fr.chat_autoscroll_disabled);
        } finally {
            chatScroll.enabled = enabled;
            chatScroll.paused = paused;
        }
    },
};

export const ReportQuestion:Story = {
    play:async ({canvas,userEvent,args}) => {
        const input = canvas.getByPlaceholderText(fr.chat_ph_message);
        try {
            reportDraft.publish({sessionId:91,question:'Autre conversation'});
            await userEvent.type(input,'Mon brouillon');
            await expect(input).toHaveValue('Mon brouillon');
            reportDraft.publish({sessionId:1,question:'Pourquoi 19,55 € ?'});
            await waitFor(() => expect(input).toHaveFocus());
            await expect(input).toHaveValue('Pourquoi 19,55 € ?');
            await expect((input as HTMLTextAreaElement).selectionStart).toBe('Pourquoi 19,55 € ?'.length);
            await userEvent.type(input,' Et demain ?');
            await userEvent.keyboard('{Enter}');
            await expect(args.actions.sendMessage).toHaveBeenCalledWith('Pourquoi 19,55 € ? Et demain ?',expect.any(Function));
            submitChatDraft();
            await expect(args.actions.sendMessage).toHaveBeenLastCalledWith('Pourquoi 19,55 € ? Et demain ?',expect.any(Function));
            submitChatDraft('Suggestion 12,34 €');
            await expect(args.actions.sendMessage).toHaveBeenCalledWith('Suggestion 12,34 €',expect.any(Function));
        } finally {
            reportDraft.publish(null);
        }
    },
};

export const StreamControls:Story = {
    play:async ({canvas,userEvent,args}) => {
        const input = canvas.getByPlaceholderText(fr.chat_ph_message);
        try {
            const finishPrevious = chatActivity.begin();
            const finish = chatActivity.begin();
            finishPrevious(true);
            await waitFor(() => expect(input).toBeDisabled());
            const stop = await canvas.findByRole('button',{name:fr.chat_btn_stop});
            stop.focus();
            await userEvent.keyboard('{Enter}');
            await expect(args.actions.stopGeneration).toHaveBeenCalledOnce();
            chatActivity.updateUsage(true,{used:75,limit:100,num_ctx:256});
            await waitFor(() => expect(canvas.getAllByText(fr.chat_compressing_in_progress)[0]).toBeVisible());
            chatActivity.updateUsage(false,{used:90,limit:100,num_ctx:256});
            await waitFor(() => expect(canvas.getByText(/90.*100.*90%/)).toHaveStyle({color:'#ef4444'}));
            finish(true);
            await waitFor(() => expect(input).toHaveFocus());
            await expect(input).toBeEnabled();
            await expect(canvas.getByRole('button',{name:fr.chat_btn_send})).toBeEnabled();
        } finally {
            chatActivity.reset();
        }
    },
};
