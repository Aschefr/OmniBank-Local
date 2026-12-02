import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {AttachmentFolderPrompt} from './AttachmentFolder';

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
