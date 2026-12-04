import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {SettingsFilePicker} from './SettingsFilePicker';

export default {
    title:'Configuration/Sélection de fichier', component:SettingsFilePicker,
    args:{id:'csv-picker',accept:'.csv',label:'Importer',className:'btn',onFile:fn(async () => {})},
} satisfies Meta<typeof SettingsFilePicker>;

export const RepeatedFileSelection: StoryObj<typeof SettingsFilePicker> = {
    play:async ({args,canvas,userEvent}) => {
        const button = canvas.getByRole('button',{name:'Importer'});
        const input = canvas.getByLabelText('Importer') as HTMLInputElement;
        const file = new File(['first,second'],'ledger.csv',{type:'text/csv'});
        const opened = fn((event: Event) => event.preventDefault());
        input.addEventListener('click', opened);
        try {
            button.focus();
            await userEvent.keyboard('{Enter}');
            await expect(opened).toHaveBeenCalledOnce();
            await expect(args.onFile).not.toHaveBeenCalled();
        } finally {
            input.removeEventListener('click', opened);
        }
        await userEvent.upload(input, file);
        await waitFor(() => expect(button).toBeEnabled());
        await expect(args.onFile).toHaveBeenCalledWith(file);
        await expect(input).toHaveValue('');
        await userEvent.upload(input, file);
        await expect(args.onFile).toHaveBeenCalledTimes(2);
    },
};

export const RestoreArchive: StoryObj<typeof SettingsFilePicker> = {
    args:{id:'global-backup-picker',accept:'.zip',label:'Restore all profiles'},
    play:async ({args,canvas,userEvent}) => {
        const input = canvas.getByLabelText(args.label) as HTMLInputElement;
        await userEvent.upload(input,new File(['ignored'],'ledger.csv',{type:'text/csv'}));
        await expect(args.onFile).not.toHaveBeenCalled();
        const archive = new File(['archive'],'profiles.zip',{type:'application/zip'});
        await userEvent.upload(input,archive);
        await expect(args.onFile).toHaveBeenCalledWith(archive);
        await expect(input).toHaveValue('');
    },
};
