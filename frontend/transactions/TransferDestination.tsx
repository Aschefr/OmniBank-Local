import { useEffect, useState } from 'react';

interface Profile { id:string; name:string; icon?:string }
interface Account { id:number; name:string; type:string }
export interface TransferDestinationProps {
    profiles:Profile[];
    t(key:string):string;
    accounts(profile:string):Promise<Account[]>;
    changed(profileName:string, profileId:string, accountId:string):void;
}

export function TransferDestination({profiles, t, accounts, changed}: TransferDestinationProps) {
    const [profileId, setProfileId] = useState(profiles[0]?.id ?? '');
    const [accountId, setAccountId] = useState('');
    const [result, setResult] = useState<{ profile:string; rows:Account[]; failed:boolean }>();
    const current = result?.profile === profileId ? result : undefined;
    const profileName = profiles.find(profile => profile.id === profileId)?.name ?? '';
    useEffect(() => {
        let active = true;
        if (profileId) accounts(profileId).then(rows => {
            if (active) {
                setAccountId(rows?.[0] ? String(rows[0].id) : '');
                setResult({profile:profileId, rows:rows ?? [], failed:false});
            }
        }, () => {
            if (active) setResult({profile:profileId, rows:[], failed:true});
        });
        return () => { active = false; };
    }, [profileId, accounts]);
    useEffect(() => {
        // Le contrôleur historique peut effectuer un rendu synchrone des catégories.
        let active = true;
        queueMicrotask(() => { if (active) changed(profileName, profileId, current ? accountId : ''); });
        return () => { active = false; };
    }, [current, profileName, profileId, accountId, changed]);

    const label = { fontSize:12, fontWeight:600, color:'var(--text-muted)', textTransform:'uppercase' } as const;
    const select = { width:'100%', borderRadius:6, padding:4, fontSize:12, border:'1px solid var(--border-color)', backgroundColor:'var(--bg-input)' };
    return <>
        <div><label htmlFor="op_target_profile" className="input-label" style={label}>{t('cross_profile_target')}</label>
            <select id="op_target_profile" className="inline-input" style={select} value={profileId} onChange={e => {
                const nextProfile = e.target.value;
                if (nextProfile !== profileId) {
                    setResult(undefined);
                    setAccountId('');
                    setProfileId(nextProfile);
                    changed(profiles.find(profile => profile.id === nextProfile)?.name ?? '', nextProfile, '');
                }
            }}>
                {profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.icon || '👤'} {profile.name}</option>)}
            </select>
        </div>
        <div><label htmlFor="op_target_account" className="input-label" style={label}>{t('cross_profile_account')}</label>
            <select key={profileId} id="op_target_account" className="inline-input" style={select} disabled={!current?.rows.length} value={current ? accountId : ''} onChange={event => { setAccountId(event.target.value); changed(profileName, profileId, event.target.value); }}>
                {current?.failed && <option value="">{t('error_loading')}</option>}
                {current?.rows.map(account => <option key={account.id} value={account.id}>{account.name} ({account.type})</option>)}
            </select>
        </div>
    </>;
}
