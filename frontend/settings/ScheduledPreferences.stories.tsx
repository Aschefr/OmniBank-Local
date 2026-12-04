import {useState, type ComponentProps} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import en from '../../static/i18n/en.json';
import {ScheduledPreferences} from './ScheduledPreferences';
import {settingDefaults} from './settingsState';

function InteractiveSchedule(args: ComponentProps<typeof ScheduledPreferences>) {
    const [values,setValues] = useState(args.values);
    const [complete,setComplete] = useState<(() => void) | null>(null);
    return <>
        <ScheduledPreferences {...args} values={values} save={async (key,value) => {
            await args.save(key, value);
            setValues(previous => ({...previous,[key]:value}));
        }} run={async () => {
            await args.run();
            await new Promise<void>(resolve => setComplete(() => resolve));
            setComplete(null);
        }} />
        {complete && <button onClick={complete}>Finish request</button>}
    </>;
}

export default {
    title: 'Configuration/Planification', component: InteractiveSchedule,
    args: {
        kind:'backup', ready:true, values:settingDefaults,
        t:key => (fr as Record<string,string>)[key] ?? key,
        run:fn(async () => {}), save:fn(async () => {}),
    },
} satisfies Meta<typeof InteractiveSchedule>;
type Story = StoryObj<typeof InteractiveSchedule>;

export const BackupSchedule: Story = {
    play: async ({canvas,userEvent,args}) => {
        const enable = canvas.getByRole('checkbox',{name:fr.config_auto_backup_enable});
        const frequency = canvas.getByLabelText(fr.config_auto_backup_frequency);
        const retention = canvas.getByLabelText(fr.config_auto_backup_max_count);
        await expect(enable).toBeChecked();
        await userEvent.selectOptions(frequency, 'weekly');
        await userEvent.selectOptions(retention, '20');
        await expect(args.save).toHaveBeenCalledWith('auto_backup_frequency','weekly');
        await expect(args.save).toHaveBeenCalledWith('auto_backup_max_count','20');
        enable.focus();
        await userEvent.keyboard(' ');
        await expect(frequency).not.toBeVisible();
        await expect(args.save).toHaveBeenCalledWith('auto_backup_enabled','false');
        await userEvent.click(enable);
        await expect(retention).toHaveValue('20');
        const run = canvas.getByRole('button',{name:fr.config_auto_backup_trigger});
        await userEvent.click(run);
        await expect(run).toBeDisabled();
        await expect(run).toHaveTextContent(fr.config_auto_backup_triggered);
        await userEvent.click(canvas.getByRole('button',{name:'Finish request'}));
        await waitFor(() => expect(run).toBeEnabled());
        await expect(args.run).toHaveBeenCalledOnce();
    },
};

export const ReportSchedule: Story = {
    args:{kind:'report', t:key => (en as Record<string,string>)[key] ?? key},
    play: async ({canvas,userEvent,args}) => {
        const enable = canvas.getByRole('checkbox',{name:en.settings_ai_reports_enable});
        const frequency = canvas.getByLabelText(en.settings_ai_reports_freq);
        await expect(frequency).not.toBeVisible();
        await userEvent.click(enable);
        await expect(args.save).toHaveBeenCalledWith('ai_reports_enabled','true');
        await userEvent.selectOptions(frequency,'monthly');
        await expect(args.save).toHaveBeenCalledWith('ai_reports_frequency','monthly');
        await expect(frequency).toHaveValue('monthly');
        const run = canvas.getByRole('button',{name:en.settings_ai_btn_generate_report});
        run.focus();
        await userEvent.keyboard('{Enter}');
        await expect(run).toBeDisabled();
        await expect(run).toHaveTextContent(en.settings_ai_report_generating);
        await userEvent.click(canvas.getByRole('button',{name:'Finish request'}));
        await waitFor(() => expect(run).toBeEnabled());
        await expect(args.run).toHaveBeenCalledOnce();
    },
};
