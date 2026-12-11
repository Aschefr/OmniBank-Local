import {LineIcon} from '../layout/LineIcon';
import {useEffect, useRef} from 'react';
import {createRoot} from 'react-dom/client';

export interface ProtectedProfile {
    id: string;
    name: string;
    encrypted: boolean;
    needs_new_pin: boolean;
}

export type RestoreSecrets = Record<string, {secret: string; new_pin: string | null}>;

interface Props {
    profiles: ProtectedProfile[];
    errorText?: string;
    close(value: RestoreSecrets | null): void;
}

const inputStyle = {width:'100%', padding:'8px 10px', borderRadius:8, marginTop:6};

export function RestoreSecretsDialog({profiles, errorText = '', close}: Props) {
    const panel = useRef<HTMLDivElement>(null);
    useEffect(() => { panel.current?.querySelector('input')?.focus(); }, []);
    function submit() {
        const entries: RestoreSecrets = {};
        for (const profile of profiles) {
            const id = CSS.escape(profile.id);
            const secret = panel.current?.querySelector<HTMLInputElement>(`[data-secret="${id}"]`)?.value.trim();
            const pin = panel.current?.querySelector<HTMLInputElement>(`[data-new-pin="${id}"]`);
            if (secret) entries[profile.id] = {secret, new_pin: pin?.value.trim() ?? null};
        }
        close(entries);
    }
    return <div style={{position:'fixed', inset:0, zIndex:100000, background:'rgba(0,0,0,0.6)', display:'flex', alignItems:'center', justifyContent:'center', padding:20}}>
        <div role="dialog" aria-modal="true" aria-label="Profils protégés" ref={panel} style={{maxWidth:480, width:'100%', maxHeight:'90vh', overflowY:'auto', background:'var(--bg-surface)', border:'1px solid var(--border-color)', borderRadius:10, padding:24, color:'var(--text-main)'}}>
            <h3 style={{margin:'0 0 8px'}}>Profils protégés</h3>
            <p style={{fontSize:13, color:'var(--text-muted)', margin:'0 0 16px'}}>Ces profils ne sont restaurés qu'avec leur code. Laissez un champ vide pour ignorer le profil : ses données actuelles sur ce serveur seront conservées.</p>
            {profiles.map(profile => <div key={profile.id} style={{textAlign:'left', padding:12, border:'1px solid var(--border-color)', borderRadius:10, marginBottom:10}}>
                <div style={{fontWeight:700}}><LineIcon name="lock-simple"/> {profile.name}</div>
                <input type="password" autoComplete="off" data-secret={profile.id} aria-label={'Code — ' + profile.name} style={inputStyle}
                    placeholder={profile.encrypted ? 'PIN (sur ce serveur) ou code de récupération' : 'Code PIN ou code de récupération'}/>
                {profile.needs_new_pin && <input type="password" autoComplete="off" data-new-pin={profile.id} aria-label={'Nouveau code PIN — ' + profile.name}
                    maxLength={10} style={inputStyle} placeholder="Nouveau code PIN pour ce profil"/>}
            </div>)}
            {errorText && <div role="alert" style={{color:'var(--danger)',fontSize:12,background:'color-mix(in srgb, var(--danger) 10%, transparent)',padding:'8px 12px',borderRadius:6,marginBottom:12}}>{errorText}</div>}
            <div style={{display:'flex',gap:10}}>
                <button className="btn btn-secondary" style={{flex:1}} onClick={() => close(null)}>Annuler</button>
                <button className="btn btn-primary" style={{flex:1}} onClick={submit}>Restaurer</button>
            </div>
        </div>
    </div>;
}

export function askRestoreSecrets(profiles: ProtectedProfile[], errorText = '') {
    return new Promise<RestoreSecrets | null>(resolve => {
        const host = document.body.appendChild(document.createElement('div'));
        const root = createRoot(host);
        root.render(<RestoreSecretsDialog profiles={profiles} errorText={errorText} close={value => {
            root.unmount();
            host.remove();
            resolve(value);
        }}/>);
    });
}
