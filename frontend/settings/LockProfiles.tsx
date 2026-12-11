import {IconText} from '../layout/IconText';
import {profileColor} from './profileColor';
import type {Profile} from './profiles';

interface Props {profiles:Profile[]; activeId?:string; activeLabel:string; protectedLabel:string; openLabel:string; select(id:string):void}

export function LockProfiles({profiles,activeId,select,activeLabel,protectedLabel,openLabel}:Props) {
    return <>{profiles.map(profile => {
        const active = profile.id === activeId;
        return <div key={profile.id} className="lock-profile-card" data-profile-id={profile.id}
            role="button" tabIndex={0} onClick={() => select(profile.id)}
            onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); select(profile.id);}
            }}
            style={{display:'flex', alignItems:'center', gap:12, padding:'12px 16px', background:'var(--bg-surface)',
                border:'1px solid '+(active ? 'var(--accent)' : 'var(--border-color)'), borderRadius:8, cursor:'pointer', transition:'all 0.2s'}}>
            <span className="profile-dot" style={{backgroundColor:profileColor(profile.color), width:12, height:12, borderRadius:'50%', flexShrink:0}}/>
            <div style={{fontSize:14,fontWeight:600,color:'var(--text-main)',display:'flex',alignItems:'center'}}>
                {profile.name}{' '}{active && <span style={{fontSize:11,fontWeight:700,background:'rgba(var(--accent-rgb), 0.2)',color:'var(--accent)',padding:'2px 8px',borderRadius:8,marginLeft:6}}>{activeLabel}</span>}
            </div>
            <span style={{marginLeft:'auto',fontSize:profile.has_pin ? 12 : 11,opacity:profile.has_pin ? 0.8 : 0.5}}>
                <IconText text={profile.has_pin ? '🔒 '+protectedLabel : openLabel}/>
            </span>
        </div>;
    })}</>;
}
