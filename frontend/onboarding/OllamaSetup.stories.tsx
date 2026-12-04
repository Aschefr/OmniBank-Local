import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {OllamaSetup} from './OllamaSetup';

export default {
    title:'Assistant/Moteur local',component:OllamaSetup,
    args:{initialUrl:'http://localhost:11434',initialEnabled:false,configuredModel:'',
        t:key => (fr as Record<string,string>)[key] ?? key,found:count => String(count),
        load:fn(async () => {throw new Error('Hors ligne');})},
} satisfies Meta<typeof OllamaSetup>;

export const RetryConnection:StoryObj<typeof OllamaSetup> = {
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByLabelText(fr.wizard_ai_enable));
        await expect(await canvas.findByText(fr.wizard_ai_ollama_not_found)).toBeVisible();
        await expect(args.load).toHaveBeenCalledWith('http://localhost:11434');
        await userEvent.clear(canvas.getByLabelText(fr.wizard_ai_url));
        await userEvent.click(canvas.getByRole('button',{name:fr.wizard_ai_test}));
        await expect(await canvas.findByText(fr.wizard_ai_url_empty)).toBeVisible();
        await expect(args.load).toHaveBeenCalledOnce();
    },
};

export const ChooseModel:StoryObj<typeof OllamaSetup> = {
    args:{
        initialEnabled:true,change:fn(),load:fn(async () => [{name:'local-a',size:1024},{name:'local-b',size:2048}]),
        picker:{render:fn(async()=>{}),markCurrent:fn(),bestInstalled:fn(()=>null)},
    },
    play:async ({canvas,args,userEvent}) => {
        const models = await canvas.findByRole('combobox');
        await userEvent.selectOptions(models,'local-b');
        await userEvent.click(canvas.getByRole('checkbox',{name:fr.wizard_ai_reports_enable}));
        await expect(args.change).toHaveBeenLastCalledWith({enabled:true,url:args.initialUrl,model:'local-b',reports:false});
        await expect(args.picker?.markCurrent).toHaveBeenCalledWith('wizAIModelPicker','local-b');
    },
};
