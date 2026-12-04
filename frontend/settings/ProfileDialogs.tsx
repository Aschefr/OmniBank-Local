import {SessionSwitchDialogs} from './SessionHeader';
import {EditProfileDialog} from './EditProfileDialog';
import type {ShellActions} from '../layout/shellActions';
import {ProfileSecurityDialogs} from './ProfileSecurityDialogs';
import {CreateProfileDialog} from './CreateProfileDialog';

export function ProfileDialogs({app, settings}: Pick<ShellActions, 'app' | 'settings'>) {
    return <>
        <CreateProfileDialog />
        <SessionSwitchDialogs activate={(id,pin)=>app.switchProfile(id,pin)}/>
    <EditProfileDialog settings={settings}/>
    <ProfileSecurityDialogs settings={settings} t={key => window.i18n.t(key)}/>
    </>;
}
