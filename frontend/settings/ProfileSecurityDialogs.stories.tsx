import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor,within} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {ProfileEditor} from './EditProfileDialog';
import {ProfileSecurityDialogs} from './ProfileSecurityDialogs';
import {profileSecurity} from './profileSecurity';
import {ProfileCards} from './ProfileCards';

const t = (key:string) => (en as Record<string,string>)[key] ?? key;
const profile = {id:'family',name:'Family',currency:'EUR',date_format:'DD/MM/YYYY',pay_cycle_day:27,color:'#6366f1',icon:'🏠',has_pin:true,has_recovery_code:true};
const settings = {
    submitSavePin:fn(async () => {}), submitRemovePin:fn(async () => {}), submitDeleteProfile:fn(async () => {}),
    closeMasterProfileModal:fn(),submitMasterProfileModal:fn(async () => {}),downloadCurrentProfileBackup:fn(async () => {}),
    _showManagePinModal:(id:string,hasPin:boolean) => profileSecurity.show({kind:'pin',id,hasPin}),
};
function ProfileTools() {
    return <><ProfileCards profiles={[profile]} activeId={profile.id} translate={t} switchProfile={fn()} edit={fn()} recover={fn()}
        managePin={p => settings._showManagePinModal(p.id,!!p.has_pin)} remove={p => profileSecurity.show({kind:'delete',id:p.id,name:p.name!})}/>
        <ProfileSecurityDialogs t={t} settings={settings}/></>;
}
export default {component:ProfileTools,title:'Configuration/Administration du profil',beforeEach() {
    const original=window.i18n;window.i18n={...original,t} as typeof original;
    return () => {profileSecurity.show(null);window.i18n=original;};
}} satisfies Meta<typeof ProfileTools>;
export const SaveAndRemovePin:StoryObj<typeof ProfileTools> = {
    play:async ({canvas,userEvent}) => {
        const manage=canvas.getByRole('button',{name:en.profiles_btn_pin});
        await userEvent.click(manage);
        const dialog=within(await canvas.findByRole('dialog'));
        const current=dialog.getByLabelText(en.profiles_pin_current),next=dialog.getByLabelText(en.profiles_pin_new);
        await expect(current).toHaveFocus();
        await userEvent.click(dialog.getByRole('button',{name:en.btn_save}));
        await expect(dialog.getByRole('alert')).toHaveTextContent(en.profiles_pin_current_needed);
        await userEvent.type(current,'1234');
        await userEvent.type(next,'5678{Enter}');
        await expect(settings.submitSavePin).toHaveBeenCalledWith('family','1234','5678');
        await waitFor(() => expect(manage).toHaveFocus());
        await userEvent.click(manage);
        const reopened=within(await canvas.findByRole('dialog'));
        await userEvent.type(reopened.getByLabelText(en.profiles_pin_current),'5678');
        await userEvent.click(reopened.getByRole('button',{name:en.profiles_pin_remove}));
        await expect(settings.submitRemovePin).toHaveBeenCalledWith('family','5678');
        await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
    },
};
export const ConfirmOrCancelDeletion:StoryObj<typeof ProfileTools> = {
    play:async ({canvas,userEvent}) => {
        const remove=canvas.getByTitle(en.profiles_delete);
        await userEvent.click(remove);
        const dialog=within(await canvas.findByRole('dialog'));
        await expect(dialog.getByRole('button',{name:en.btn_cancel})).toHaveFocus();
        await expect(dialog.getByText(/Permanently delete the profile/)).toHaveTextContent('Family');
        await userEvent.keyboard('{Escape}');
        await expect(settings.submitDeleteProfile).not.toHaveBeenCalled();
        await userEvent.click(remove);
        await userEvent.click(within(await canvas.findByRole('dialog')).getByRole('button',{name:en.btn_delete}));
        await expect(settings.submitDeleteProfile).toHaveBeenCalledWith('family');
    },
};
export const EditExistingProfile:StoryObj<typeof ProfileTools> = {
    render:() => <ProfileEditor settings={settings} profile={profile}/>,
    play:async ({canvas,userEvent}) => {
        const name=canvas.getByLabelText(en.profiles_name_label);
        await expect(name).toHaveFocus();
        await userEvent.clear(name);await userEvent.type(name,'Association');
        await userEvent.selectOptions(canvas.getByLabelText(en.profiles_currency_label),'CHF');
        await userEvent.selectOptions(canvas.getByLabelText(en.profiles_date_format_label),'YYYY-MM-DD');
        const day=canvas.getByLabelText(en.profiles_pay_cycle_day_label);
        await userEvent.clear(day);await userEvent.type(day,'16');
        await userEvent.click(canvas.getByRole('button',{name:'🏢'}));
        await userEvent.click(canvas.getByRole('button',{name:'#10b981'}));
        await userEvent.click(canvas.getByRole('button',{name:en.btn_confirm}));
        await expect(settings.submitMasterProfileModal).toHaveBeenCalledWith('family',{
            name:'Association',currency:'CHF',date_format:'YYYY-MM-DD',pay_cycle_day:16,icon:'🏢',color:'#10b981',
        });
    },
};
