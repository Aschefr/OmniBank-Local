import { useEffect, useState } from 'react';

interface Profile { id:string; name:string; icon?:string }
interface Account { id:number; name:string; type:string }
export interface TransferDestinationProps {
    profiles:Profile[];
    t(key:string):string;
    accounts(profile:string):Promise<Account[]>;
    changed(profileName:string):void;
}

export function TransferDestination({profiles, t, accounts, changed}: TransferDestinationProps) {
    const [profileId, setProfileId] = useState(profiles[0]?.id ?? '');
    const [result, setResult] = useState<{ profile:string; rows:Account[]; failed:boolean }>();
    const current = result?.profile === profileId ? result : undefined;
    const profileName = profiles.find(profile => profile.id === profileId)?.name ?? '';
    useEffect(() => {
        let active = true;
        if (profileId) accounts(profileId).then(rows => {
            if (active) setResult({profile:profileId, rows:rows ?? [], failed:false});
        }, () => {
            if (active) setResult({profile:profileId, rows:[], failed:true});
        });
        return () => { active = false; };
    }, [profileId, accounts]);
    useEffect(() => {
        // Le formulaire lit la sélection native et peut effectuer un rendu synchrone.
        let active = true;
        queueMicrotask(() => { if (active) changed(profileName); });
        return () => { active = false; };
    }, [current, profileName, changed]);

    const label = { fontSize:12, fontWeight:600, color:'var(--text-muted)', textTransform:'uppercase' } as const;
    const select = { width:'100%', borderRadius:6, padding:4, fontSize:12, border:'1px solid var(--border-color)', backgroundColor:'var(--bg-input)' };
    return <>
        <div><label htmlFor="op_target_profile" className="input-label" style={label}>{t('cross_profile_target')}</label>
            <select id="op_target_profile" className="inline-input" style={select} value={profileId} onChange={e => {
                if (e.target.value !== profileId) {
                    setResult(undefined);
                    setProfileId(e.target.value);
                }
            }}>
                {profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.icon || '👤'} {profile.name}</option>)}
            </select>
        </div>
        <div><label htmlFor="op_target_account" className="input-label" style={label}>{t('cross_profile_account')}</label>
            <select id="op_target_account" className="inline-input" style={select} disabled={!current || current.failed} onChange={() => changed(profileName)}>
                {current?.failed && <option value="">{t('error_loading')}</option>}
                {current?.rows.map(account => <option key={account.id} value={account.id}>{account.name} ({account.type})</option>)}
            </select>
        </div>
    </>;
}
