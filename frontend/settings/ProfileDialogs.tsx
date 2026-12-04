import {EditProfileDialog} from './EditProfileDialog';
import type {ShellActions} from '../layout/shellActions';
import {ProfileSecurityDialogs} from './ProfileSecurityDialogs';
import {CreateProfileDialog} from './CreateProfileDialog';

export function ProfileDialogs({app, settings}: Pick<ShellActions, 'app' | 'settings'>) {
    return <>
        <CreateProfileDialog />
        <div id="profilePinModal" className="modal-overlay" style={{display: 'none', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: '10000', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '16px', width: '340px', padding: '24px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.3)', textAlign: 'center', color: 'var(--text-main)'}}>
            <div style={{fontSize: '32px', marginBottom: '12px'}}>🔒</div>
            <h3 id="profilePinModalTitle" style={{margin: '0 0 8px 0', fontSize: '18px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="profiles_pin_enter">Entrez le code PIN</h3>
            <p id="profilePinModalSub" style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0'}}>Veuillez déverrouiller ce profil.</p>
            <input type="password" id="profilePinInput" maxLength={10} placeholder="••••" style={{width: '100%', fontSize: '24px', letterSpacing: '8px', textAlign: 'center', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', marginBottom: '12px'}} onKeyDown={event => { if (event.key === 'Enter') app.submitProfilePin(); }} />
            <div id="profilePinError" style={{display: 'none', color: '#ef4444', fontSize: '12px', marginBottom: '12px'}} data-i18n="profiles_pin_wrong">Code PIN incorrect</div>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
                <button className="btn btn-secondary" style={{flex: '1'}} onClick={() => app.closeProfilePinModal()} data-i18n="btn_cancel">Annuler</button>
                <button className="btn btn-primary" style={{flex: '1'}} onClick={() => app.submitProfilePin()} data-i18n="btn_confirm">Valider</button>
            </div>
        </div>
    </div>
    <EditProfileDialog settings={settings}/>
    <ProfileSecurityDialogs settings={settings} t={key => window.i18n.t(key)}/>
    </>;
}
