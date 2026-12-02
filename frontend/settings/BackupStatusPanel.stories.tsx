import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {BackupStatusPanel} from './BackupStatusPanel';

export default {
    title:'Réglages/Sauvegardes automatiques',component:BackupStatusPanel,
    args:{data:{status:{success:true,last_date:'2026-01-01',last_size_bytes:1048576},backups_dir:'/local/backup',
        files:[{filename:"archive '2026'.zip",created:'2026-01-01',size_bytes:1048576}]},
        t:key => (fr as Record<string,string>)[key] ?? key,copy:fn(),download:fn()},
} satisfies Meta<typeof BackupStatusPanel>;

export const CopyAndDownload:StoryObj<typeof BackupStatusPanel> = {
    play:async ({args,canvas,userEvent}) => {
        await userEvent.click(canvas.getByTitle(fr.config_auto_backup_copy_path));
        await expect(args.copy).toHaveBeenCalledWith('/local/backup');
        await userEvent.click(canvas.getByRole('button',{name:/archive '2026'.zip/}));
        await expect(args.download).toHaveBeenCalledWith("archive '2026'.zip");
    },
};
