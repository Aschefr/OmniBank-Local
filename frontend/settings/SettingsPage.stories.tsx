import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,fireEvent,waitFor,within} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {SettingsPage} from './SettingsPage';
import type {SettingsProps} from './SettingsControls';
import {settingsController} from './controller';
import {aiSettings} from './aiSettings';
import {profileSettings} from './profiles';
import {backupDownloads} from './backupDownloads';
import {backupRestore} from './backupRestore';
import {maintenanceActions} from './maintenanceActions';
import {licenseSettings} from './licenseSettings';
import {organisationSettings} from './organisation';
import {exchangeRates} from './exchangeRates';
import {settingsState,type SettingValues} from './settingsState';

const t=(key:string) => (fr as Record<string,string>)[key] ?? key;
const save=fn(async (data:Partial<SettingValues>) => {settingsState.update(data);});
const actions={...aiSettings,...profileSettings,...backupDownloads,...backupRestore,...maintenanceActions,...licenseSettings,...organisationSettings,...exchangeRates,...settingsController,
    updateSettings:save, testModels:fn(async () => settingsState.connection('ok',[{name:'Local',size:1024**3},{name:'On-device',size:2*1024**3}])),
    downloadBackup:fn(async () => {}),downloadAllProfilesBackup:fn(async () => {}),
    clearDB:fn(async () => {}),exportCSV:fn(async () => {}),openDataCleanupModal:fn(async () => {}),
};
const wizard=fn(),server=fn();
function Settings() {
    const [active,setActive]=useState<SettingsProps['active']>('ai');
    return <SettingsPage props={{active,select:setActive,search:settingsState.search,t,themes:[],currentTheme:'',applyTheme:fn()}}
        actions={actions} openServer={server} openWizard={wizard} saveLockTimeout={fn()}/>;
}
export default {title:'Configuration/Actions des réglages',component:Settings,beforeEach() {
    const previous={API:window.API,i18n:window.i18n,showToast:window.showToast,DOMPurify:window.DOMPurify,app:window.app};
    Object.assign(window,{API:{get:async () => ({default:'Local',guide:'Guide'})},i18n:{t,lang:'fr'},showToast:fn(),DOMPurify:{sanitize:() => ''},app:{profiles:[],config:{}}});
    settingsState.load({enable_ai:'false',home_point_ai:'false',ollama_think:'false'});
    return () => {Object.assign(window,previous);};
}} satisfies Meta<typeof Settings>;
export const AssistantPreferences:StoryObj<typeof Settings> = {
    play:async ({canvas,canvasElement,userEvent}) => {
        const ai=canvas.getByLabelText(fr.config_ai_enable);
        await userEvent.click(ai.closest('label')!);
        await expect(save).toHaveBeenCalledWith({enable_ai:'true'});
        const url=canvasElement.querySelector<HTMLInputElement>('#conf_ollama_url')!;
        await userEvent.type(url,'http://localhost:11434');
        await userEvent.tab();
        await expect(save).toHaveBeenCalledWith({ollama_url:'http://localhost:11434'});
        await userEvent.click(canvas.getByRole('button',{name:fr.config_ai_test_btn}));
        await expect(canvas.getByRole('status')).toHaveTextContent('2');
        await userEvent.selectOptions(canvasElement.querySelector('#conf_ollama_model')!,'On-device');
        await expect(save).toHaveBeenCalledWith({ollama_model:'On-device'});
        await userEvent.click(canvas.getByText(fr.config_ai_advanced));
        const slider=canvas.getByRole('slider'), temp=canvasElement.querySelector<HTMLInputElement>('#conf_ollama_temp')!;
        await userEvent.clear(temp);await userEvent.type(temp,'0.7');await userEvent.tab();
        await expect(save).toHaveBeenCalledWith({ollama_temperature:'0.7'});
        await fireEvent.input(slider,{target:{value:'0.4'}});
        await fireEvent.change(slider,{target:{value:'0.4'}});
        await expect(save).toHaveBeenCalledWith({ollama_temperature:'0.4'});
        const context=canvasElement.querySelector<HTMLInputElement>('#conf_ollama_ctx')!;
        await userEvent.clear(context);await userEvent.type(context,'24576');await userEvent.tab();
        await expect(save).toHaveBeenCalledWith({ollama_context:'24576'});
        await userEvent.click(canvas.getByRole('button',{name:'64K'}));
        await expect(context).toHaveValue(65536);
        await userEvent.click(canvas.getByText(fr.config_ai_think));
        await expect(save).toHaveBeenCalledWith({ollama_think:'true'});
        await userEvent.click(canvas.getByText(fr.settings_point_ai));
        await expect(save).toHaveBeenCalledWith({home_point_ai:'true'});
    },
};
export const SettingsEntryPoints:StoryObj<typeof Settings> = {
    play:async ({canvas,canvasElement,userEvent}) => {
        const tab=async (key:string) => userEvent.click(canvas.getByRole('tab',{name:t('config_tab_'+key)}));
        await tab('general');
        const months=canvas.getByLabelText(fr.config_recurrence_months);
        await userEvent.clear(months);await userEvent.type(months,'18');await userEvent.tab();
        await expect(save).toHaveBeenCalledWith({recurrence_generation_months:'18'});
        await tab('profiles'); await userEvent.click(canvas.getByText(fr.config_server_btn));
        await expect(server).toHaveBeenCalledOnce();
        await tab('advanced');await userEvent.click(canvas.getByText(fr.btn_relaunch_wizard));
        await expect(wizard).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByText(fr.maintenance_cleanup_modal_btn));
        await expect(actions.openDataCleanupModal).toHaveBeenCalledOnce();
        await tab('data');
        const profileBackup=canvas.getByRole('button',{name:fr.btn_download_backup});
        profileBackup.focus();await userEvent.keyboard('{Enter}');
        await expect(actions.downloadBackup).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:fr.profiles_backup_all}));
        await expect(actions.downloadAllProfilesBackup).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_export_csv}));
        await expect(actions.exportCSV).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByText(fr.config_danger_title));
        const danger=within(canvasElement.querySelector<HTMLElement>('#configDangerCard')!);
        await userEvent.click(danger.getByRole('button',{name:fr.btn_clear_db}));
        await waitFor(() => expect(actions.clearDB).toHaveBeenCalledOnce());
    },
};
