import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {AttachmentFolderPrompt, renderAttachmentOption} from './AttachmentFolder';

export default {component:AttachmentFolderPrompt,title:'Import/Dossier des pièces jointes',
    args:{title:'Pièces jointes',message:'Une pièce jointe est attendue.',folderLabel:'Choisir le dossier',
        loadingLabel:'Chargement…',ignoreLabel:'Ignorer',ignore:fn(),upload:fn(async () => {})}} satisfies Meta<typeof AttachmentFolderPrompt>;

export const Choose: StoryObj<typeof AttachmentFolderPrompt> = {
    play:async ({canvas,userEvent,args}) => {
        const picker = canvas.getByLabelText('Choisir le dossier') as HTMLInputElement;
        await expect(picker.webkitdirectory).toBe(true);
        await userEvent.upload(picker,new File(['demo'],'preuve.txt'));
        await expect(args.upload).toHaveBeenCalledTimes(1);
        await userEvent.click(canvas.getByRole('button',{name:'Ignorer'}));
        await expect(args.ignore).toHaveBeenCalledTimes(1);
    },
};

export const AttachmentChoice: StoryObj<typeof AttachmentFolderPrompt> = {
    render:()=><div id="importAttachmentOption"/>,
    play:async({canvas,userEvent})=>{
        const original=window.i18n;
        window.i18n=Object.assign(Object.create(original ?? null),{t:(key:string)=>key});
        try {
            renderAttachmentOption(true);
            const option=await canvas.findByRole('checkbox',{name:'import_include_attachments'});
            await expect(option).toBeChecked();
            await userEvent.click(option);
            await expect(option).not.toBeChecked();
            renderAttachmentOption(false);
            await waitFor(()=>expect(canvas.queryByRole('checkbox')).toBeNull());
        } finally {
            renderAttachmentOption(false);
            window.i18n=original;
        }
    },
};
