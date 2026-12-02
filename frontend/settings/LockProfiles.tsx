import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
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
                border:'1px solid '+(active ? 'var(--accent)' : 'var(--border-color)'), borderRadius:12, cursor:'pointer', transition:'all 0.2s'}}>
            <span className="profile-dot" style={{backgroundColor:profile.color || '#6366f1', width:12, height:12, borderRadius:'50%', flexShrink:0}}/>
            <div style={{fontSize:14,fontWeight:600,color:'var(--text-main)',display:'flex',alignItems:'center'}}>
                {profile.name}{' '}{active && <span style={{fontSize:11,fontWeight:700,background:'rgba(99,102,241,0.2)',color:'var(--accent)',padding:'2px 8px',borderRadius:12,marginLeft:6}}>{activeLabel}</span>}
            </div>
            <span style={{marginLeft:'auto',fontSize:profile.has_pin ? 12 : 11,opacity:profile.has_pin ? 0.8 : 0.5}}>
                {profile.has_pin ? '🔒 '+protectedLabel : openLabel}
            </span>
        </div>;
    })}</>;
}

export function mountLockProfiles(host:HTMLElement, props:Props) {
    flushSync(() => containerRoot(host).render(<LockProfiles {...props}/>));
}
