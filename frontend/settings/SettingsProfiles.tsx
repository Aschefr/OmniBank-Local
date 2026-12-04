import {useSyncExternalStore} from 'react';
import {profileWorkspace} from './profileWorkspace';
import {ProfileCards} from './ProfileCards';
import type {profileSettings} from './profiles';

export function SettingsProfiles({actions}:{actions:typeof profileSettings}) {
    const data = useSyncExternalStore(profileWorkspace.subscribe,profileWorkspace.get);
    return data && <ProfileCards profiles={data.profiles || []} activeId={data.active_profile_id} translate={key => window.i18n.t(key)}
        switchProfile={id => window.app.switchProfile(id)}
        edit={profile => actions._showEditProfileModal(profile.id,profile.name,profile.color,profile.icon,profile.currency,profile.pay_cycle_day,profile.date_format)}
        managePin={profile => actions._showManagePinModal(profile.id,!!profile.has_pin)}
        recover={id => actions._regenerateRecoveryCode(id)} remove={profile => actions._deleteProfilePrompt(profile.id,profile.name || '')}/>;
}
