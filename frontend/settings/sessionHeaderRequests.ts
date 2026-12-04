import type {ComponentProps} from 'react';
import type {ProfileSelector} from './ProfileSelector';
import type {OrganizationSwitcher} from './OrganizationUsers';

interface Selection {users:{name:string}[];resolve(name:string):void}
interface Snapshot {
    profile:ComponentProps<typeof ProfileSelector>|null;user:ComponentProps<typeof OrganizationSwitcher>|null;
    picker:Selection|null;pinFor:string|null;switching:boolean;
}
let current:Snapshot={profile:null,user:null,picker:null,pinFor:null,switching:false};
const listeners=new Set<()=>void>();
function publish(value:Partial<Snapshot>) {current={...current,...value};listeners.forEach(listener=>listener());}
export const sessionHeader={
    snapshot:()=>current,subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
    update:publish,
    choose(users:Selection['users']) {
        return new Promise<string>(resolve=>publish({picker:{users,resolve:name=>{publish({picker:null});resolve(name);}}}));
    },
};
