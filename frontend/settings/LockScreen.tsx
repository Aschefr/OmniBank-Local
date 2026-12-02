import type {ShellActions} from '../layout/shellActions';

export function LockScreen({app}: Pick<ShellActions, 'app'>) {
    return <>
        <div id="appLockScreen" style={{display: 'none', position: 'fixed', top: '0', left: '0', width: '100vw', height: '100vh', background: 'var(--bg-base)', zIndex: '99999', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(10px)'}}>
        <div style={{textAlign: 'center', maxWidth: '440px', width: '100%', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '20px', padding: '32px 24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', color: 'var(--text-main)'}}>
            <div id="lockScreenIcon" style={{fontSize: '42px', marginBottom: '12px'}}>🔒</div>
            <h2 style={{fontSize: '24px', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 6px 0'}}>OmniBank</h2>
            <p id="lockScreenHint" style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 24px 0'}}>Choisissez un profil maître et déverrouillez l'application</p>
            <div id="lockScreenProfilesList" style={{display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', maxHeight: '300px', overflowY: 'auto', textAlign: 'left'}}>
            </div>
            <div id="lockScreenPinForm" style={{display: 'none', marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '16px'}}>
                <p id="lockScreenSelectedProfileName" style={{fontWeight: '700', fontSize: '14px', marginBottom: '10px', color: 'var(--text-main)'}}>Profil</p>
                <input type="password" id="lockScreenPinInput" maxLength={10} placeholder="Entrez le code PIN" style={{width: '100%', fontSize: '20px', letterSpacing: '6px', textAlign: 'center', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', marginBottom: '12px'}} onKeyDown={event => { if (event.key === 'Enter') app.submitLockPin(); }} />
                <div style={{display: 'flex', gap: '10px'}}>
                    <button className="btn btn-secondary" style={{flex: '1'}} onClick={() => app.cancelLockPinInput()}>Retour</button>
                    <button className="btn btn-primary" style={{flex: '1'}} onClick={() => app.submitLockPin()}>Déverrouiller</button>
                </div>
                <button type="button" style={{marginTop: '12px', background: 'none', border: 'none', color: 'var(--accent)', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline'}} onClick={() => app.showLockRecoverForm()}>Code PIN oublié ?</button>
            </div>
            <div id="lockScreenRecoverForm" style={{display: 'none', marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '16px', textAlign: 'left'}}>
                <p style={{fontWeight: '700', fontSize: '14px', margin: '0 0 6px 0', color: 'var(--text-main)'}}>Réinitialiser le code PIN</p>
                <p style={{fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 12px 0'}}>Saisissez le code de récupération affiché lors de la création du PIN.</p>
                <input type="text" id="lockScreenRecoveryCode" autoComplete="off" spellCheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" style={{width: '100%', fontFamily: 'monospace', fontSize: '16px', letterSpacing: '2px', textAlign: 'center', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', marginBottom: '10px', textTransform: 'uppercase'}} />
                <input type="password" id="lockScreenRecoverNewPin" maxLength={10} placeholder="Nouveau PIN (vide = supprimer le PIN)" style={{width: '100%', fontSize: '14px', textAlign: 'center', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', marginBottom: '12px'}} onKeyDown={event => { if (event.key === 'Enter') app.submitLockRecover(); }} />
                <div style={{display: 'flex', gap: '10px'}}>
                    <button className="btn btn-secondary" style={{flex: '1'}} onClick={() => app.cancelLockRecover()}>Retour</button>
                    <button className="btn btn-primary" style={{flex: '1'}} onClick={() => app.submitLockRecover()}>Réinitialiser</button>
                </div>
                <p style={{fontSize: '11px', color: 'var(--text-muted)', margin: '12px 0 0 0'}}>Code de récupération perdu ? Sur la machine qui héberge OmniBank, lancez <code>python -m app.reset_pin</code> (Docker : <code>docker exec -it &lt;conteneur&gt; python -m app.reset_pin</code>).</p>
            </div>
            <div id="lockScreenError" style={{display: 'none', color: '#ef4444', fontSize: '12px', background: 'rgba(239,68,68,0.1)', padding: '8px 12px', borderRadius: '6px', marginTop: '12px'}}></div>
        </div>
    </div>
    </>;
}
