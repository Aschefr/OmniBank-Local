import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ContextBubble} from './ChatTimeline';

const chat = {
    saveContextEdit:fn<(value:string)=>Promise<boolean>>(),
    deleteCompressedContext:fn<()=>Promise<boolean>>(),
    regenerateContext:fn<(instruction:string)=>Promise<boolean>>(),
};
export default {
    title:'Assistant/Résumé du contexte',component:ContextBubble,
    args:{chat,context:'Transport 12,75 €',t:key=>(fr as Record<string,string>)[key] ?? key},
    decorators:[Story=><div className="chat-wrapper"><Story/></div>],
} satisfies Meta<typeof ContextBubble>;

export const ExpandAndEdit:StoryObj<typeof ContextBubble> = {
    play:async ({canvas,userEvent}) => {
        const toggle = canvas.getByRole('button',{expanded:false});
        toggle.focus();
        await userEvent.keyboard('{Enter}');
        await expect(toggle).toHaveAttribute('aria-expanded','true');
        await userEvent.keyboard(' ');
        await expect(toggle).toHaveAttribute('aria-expanded','false');
        const edit = canvas.getByTitle(fr.chat_context_btn_edit);
        await userEvent.click(edit);
        await userEvent.clear(canvas.getByRole('textbox'));
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_cancel}));
        await userEvent.click(edit);
        const field = canvas.getByRole('textbox');
        await expect(field).toHaveValue('Transport 12,75 €');
        await userEvent.clear(field);
        await userEvent.type(field,'  Transport 19,55 €  ');
        const submit = canvas.getByRole('button',{name:fr.btn_confirm});
        chat.saveContextEdit.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        await userEvent.click(submit);
        await expect(field).toHaveValue('  Transport 19,55 €  ');
        await userEvent.click(submit);
        await expect(chat.saveContextEdit).toHaveBeenCalledWith('Transport 19,55 €');
        await waitFor(()=>expect(canvas.queryByRole('textbox')).toBeNull());
    },
};

export const ConfirmDeletion:StoryObj<typeof ContextBubble> = {
    play:async ({canvas,userEvent}) => {
        const remove = ()=>canvas.getByTitle(fr.chat_context_btn_delete);
        await userEvent.click(remove());
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_cancel}));
        await expect(chat.deleteCompressedContext).not.toHaveBeenCalled();
        await userEvent.click(remove());
        let complete!:(result:boolean)=>void;
        chat.deleteCompressedContext.mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;})).mockResolvedValueOnce(true);
        const submit = canvas.getByRole('button',{name:fr.btn_confirm});
        await userEvent.click(submit);
        await expect(submit).toBeDisabled();
        complete(false);
        await waitFor(()=>expect(submit).toBeEnabled());
        await userEvent.click(submit);
        await waitFor(()=>expect(remove()).toBeVisible());
        await expect(chat.deleteCompressedContext).toHaveBeenCalledTimes(2);
    },
};
