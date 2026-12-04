import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import en from '../../static/i18n/en.json';
import fr from '../../static/i18n/fr.json';
import {AiPromptEditor} from './AiPromptEditor';
import {aiPromptSettings, type PromptPreview} from './aiPromptSettings';

const preview = {prompt_tokens:80, tools_tokens:20, num_ctx:1024, layers:[{id:'guide',tokens:40,text:'Guide layer'}]};
const service = {
    ...aiPromptSettings,
    defaults:fn(async (lang: string) => ({personality:'Default adviser',guide:lang === 'fr' ? 'Guide initial' : 'Default guide'})),
    save:fn(async () => ({})),
    preview:fn(async () => preview),
};

export default {
    title:'Configuration/Consignes IA', component:AiPromptEditor,
    args:{config:{}, lang:'fr', t:key => (fr as Record<string,string>)[key] ?? key, onSaved:fn(), notify:fn(), service},
} satisfies Meta<typeof AiPromptEditor>;
type Story = StoryObj<typeof AiPromptEditor>;

export const EditAndRestorePersonality: Story = {
    play:async ({args,canvas,userEvent}) => {
        const input = canvas.getByLabelText(fr.config_ai_personality_label);
        await waitFor(() => expect(input).toHaveValue('Default adviser'));
        await userEvent.clear(input);
        await userEvent.type(input,'Répondre en français');
        await userEvent.click(canvas.getAllByRole('button',{name:fr.config_ai_personality_save})[0]);
        await expect(args.service?.save).toHaveBeenCalledWith('personality','fr','Répondre en français');
        await expect(args.onSaved).toHaveBeenCalledWith('ai_chat_personality','Répondre en français');
        await userEvent.click(canvas.getAllByRole('button',{name:fr.config_ai_personality_restore})[0]);
        await expect(args.service?.save).toHaveBeenCalledWith('personality','fr','');
        await expect(input).toHaveValue('Default adviser');
    },
};

export const EditAndRestoreEnglishGuide: Story = {
    args:{lang:'en',t:key => (en as Record<string,string>)[key] ?? key,
        config:{ai_app_guide_en:'Stored English guide',ai_app_guide_fr:'Guide français'}},
    play:async ({args,canvas,userEvent}) => {
        const summary = canvas.getByText(en.config_ai_guide_label,{selector:'summary'});
        await userEvent.click(summary);
        await expect(summary.closest('details')).toHaveAttribute('open');
        const input = canvas.getByLabelText(en.config_ai_guide_label);
        await expect(input).toHaveValue('Stored English guide');
        await userEvent.clear(input);
        await userEvent.type(input,'Read the cockpit');
        await userEvent.click(canvas.getAllByRole('button',{name:en.config_ai_personality_save})[1]);
        await expect(args.onSaved).toHaveBeenCalledWith('ai_app_guide_en','Read the cockpit');
        await userEvent.click(canvas.getAllByRole('button',{name:en.config_ai_personality_restore})[1]);
        await expect(args.onSaved).toHaveBeenCalledWith('ai_app_guide_en','');
        await expect(input).toHaveValue('Default guide');
        await expect(args.config.ai_app_guide_fr).toBe('Guide français');
    },
};

export const RolePreview: Story = {
    play:async ({canvas,args,userEvent}) => {
        const select = canvas.getByRole('combobox',{name:fr.config_ai_preview_role});
        let resolve!: (value: PromptPreview) => void;
        const request = service.preview.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        const button = canvas.getByRole('button',{name:fr.config_ai_preview_btn});
        await userEvent.click(button);
        await expect(button).toBeDisabled();
        await userEvent.selectOptions(select,'auditor');
        await expect(button).toBeEnabled();
        resolve({...preview,prompt_tokens:9000});
        await userEvent.click(button);
        await waitFor(() => expect(canvas.getByText(/100.*1024/)).toBeVisible());
        await expect(request).toHaveBeenCalledWith('auditor', args.lang);
        await expect(canvas.queryByText(/9000/)).toBeNull();
        await userEvent.click(canvas.getByText(/40 tokens/));
        await expect(canvas.getByText('Guide layer')).toBeVisible();
    },
};
