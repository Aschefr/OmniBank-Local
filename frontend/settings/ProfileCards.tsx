import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import type {Profile} from './profiles';

interface Props {
    profiles: Profile[];
    activeId: string;
    translate(key: string): string;
    switchProfile(id: string): void;
    edit(profile: Profile): void;
    managePin(profile: Profile): void;
    recover(id: string): void;
    remove(profile: Profile): void;
}

export function ProfileCards({profiles, activeId, translate:t, switchProfile, edit, managePin, recover, remove}: Props) {
    if (!profiles.length) return <p style={{color:'var(--text-muted)',fontSize:12}}>Aucun profil trouvé.</p>;
    return <>{profiles.map(profile => {
        const active = profile.id === activeId;
        const color = profile.color || '#6366f1';
        return <div key={profile.id} className="config-profile-card" style={{background:'var(--bg-card, var(--bg-surface))',
            border:active ? '2px solid var(--accent)' : '1px solid var(--border-color)', boxShadow:active ? '0 4px 16px var(--accent-glow)' : undefined,
            borderRadius:12,padding:14,display:'flex',flexDirection:'column',justifyContent:'space-between',position:'relative'}}>
            <div>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
                    <div style={{display:'flex',alignItems:'center',gap:8}}>
                        <span style={{width:12,height:12,borderRadius:'50%',backgroundColor:color,display:'inline-block',boxShadow:'0 0 8px '+color}}/>
                        <span style={{fontSize:16,lineHeight:1}}>{profile.icon || '👤'}</span>
                        <strong style={{fontSize:14,color:'var(--text-main)'}}>{profile.name}</strong>
                    </div>
                    {active && <span data-i18n="profiles_active" style={{fontSize:12,fontWeight:700,background:'var(--accent-subtle)',border:'1px solid var(--accent-border)',color:'var(--accent)',padding:'2px 8px',borderRadius:10}}>{t('profiles_active')}</span>}
                </div>
                <div style={{fontSize:12,color:'var(--text-muted)',marginBottom:12}}>
                    {profile.id === 'default' && <span data-i18n="profiles_default" style={{display:'inline-block',marginRight:6}}>{t('profiles_default')}</span>}{' '}
                    <span>🔒 PIN: {t(profile.has_pin ? 'profiles_pin_enabled' : 'profiles_pin_none')}</span>
                    {active && profile.has_pin && !profile.has_recovery_code && <div style={{marginTop:6,color:'#f59e0b'}}>⚠️ Aucun code de récupération : en cas d'oubli du PIN, seule la commande serveur permettra de le réinitialiser.</div>}
                </div>
            </div>
            <div className="config-profile-actions" style={{display:'flex',gap:6,flexWrap:'wrap',borderTop:'1px solid var(--border-color)',paddingTop:10,marginTop:8}}>
                {!active && <button className="btn btn-secondary config-profile-btn" onClick={() => switchProfile(profile.id)} data-i18n="profiles_btn_switch">{t('profiles_btn_switch')}</button>}
                {active && <>
                    <button className="btn btn-secondary config-profile-btn" onClick={() => edit(profile)} data-i18n="profiles_btn_edit">{t('profiles_btn_edit')}</button>
                    <button className="btn btn-secondary config-profile-btn" onClick={() => managePin(profile)} data-i18n="profiles_btn_pin">{t('profiles_btn_pin')}</button>
                    {profile.has_pin && <button className="btn btn-secondary config-profile-btn" onClick={() => recover(profile.id)}>🗝️ {profile.has_recovery_code ? 'Nouveau code de récupération' : 'Créer un code de récupération'}</button>}
                    {profile.id !== 'default' && <button className="btn btn-danger config-profile-btn" style={{marginLeft:'auto'}} onClick={() => remove(profile)}>🗑️</button>}
                </>}
            </div>
        </div>;
    })}</>;
}

export function mountProfileCards(host: HTMLElement, props: Props) {
    flushSync(() => containerRoot(host).render(<ProfileCards {...props}/>));
}
