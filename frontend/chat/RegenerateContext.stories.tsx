import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {RegenerateContext} from './RegenerateContext';

const request = fn<(instruction:string)=>Promise<boolean>>();

export default {
    title:'Assistant/Régénération du contexte',component:RegenerateContext,
    args:{t:key=>(fr as Record<string,string>)[key] ?? key,regenerate:request},
    decorators:[Story=><div className="chat-wrapper"><Story/></div>],
} satisfies Meta<typeof RegenerateContext>;

export const RetryAndSubmit:StoryObj<typeof RegenerateContext> = {
    play:async ({canvas,userEvent}) => {
        let complete!:(ok:boolean)=>void;

        // The promise stays pending until the story has checked duplicate submission protection.
        request.mockImplementationOnce(()=>new Promise<boolean>(resolve=>{complete=resolve;}));
        request.mockResolvedValueOnce(true);
        const trigger = canvas.getByTitle(fr.chat_context_btn_regenerate);
        await userEvent.click(trigger);
        const field = canvas.getByRole('textbox');
        await expect(field).toHaveFocus();
        await userEvent.tab({shift:true});
        await expect(document.activeElement).toHaveAccessibleName(fr.chat_context_regenerate_btn);
        await expect(document.activeElement).not.toBe(trigger);
        await userEvent.tab();
        await expect(field).toHaveFocus();
        await userEvent.type(field,'  Transport 12,75 €  ');
        const submit = canvas.getAllByRole('button',{name:fr.chat_context_regenerate_btn}).find(button => button !== trigger)!;
        await userEvent.click(submit);
        await expect(submit).toBeDisabled();
        await expect(request).toHaveBeenCalledWith('Transport 12,75 €');
        complete(false);
        await waitFor(()=>expect(submit).toBeEnabled());
        await expect(field).toHaveValue('  Transport 12,75 €  ');
        await userEvent.click(submit);
        await waitFor(()=>expect(canvas.queryByRole('dialog')).toBeNull());
        await expect(trigger).toHaveFocus();
    },
};

export const Dismiss:StoryObj<typeof RegenerateContext> = {
    play:async ({canvas,userEvent,args}) => {
        const trigger = canvas.getByTitle(fr.chat_context_btn_regenerate);
        await userEvent.click(trigger);
        await userEvent.type(canvas.getByRole('textbox'),'Ancienne instruction{Escape}');
        await expect(trigger).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByRole('textbox')).toHaveValue('');
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_cancel}));
        await userEvent.click(trigger);
        await userEvent.click(canvas.getByRole('dialog').parentElement!);
        await expect(canvas.queryByRole('dialog')).toBeNull();
        await expect(args.regenerate).not.toHaveBeenCalled();
    },
};
