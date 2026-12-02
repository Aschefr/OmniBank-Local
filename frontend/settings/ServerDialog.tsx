import type {ShellActions} from '../layout/shellActions';

export function ServerDialog({server}: Pick<ShellActions, 'server'>) {
    return <>
        <div id="serverConfigModal" className="modal-overlay" style={{display: 'none', position: 'fixed', top: '0', left: '0', width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: '99998', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '18px', width: '440px', maxWidth: '92vw', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)', color: 'var(--text-main)'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'}}>
                <h3 style={{margin: '0', fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)'}}>
                    <span>📡</span> <span>Connexion au Serveur OmniBank</span>
                </h3>
                <button onClick={() => server.closeModal()} style={{background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '18px', cursor: 'pointer'}}>✕</button>
            </div>
            <p style={{fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px 0', lineHeight: '1.5'}}>
                Saisissez l'adresse de votre instance OmniBank auto-hébergée (Docker, PC local ou VPN Tailscale).
            </p>
            <div style={{marginBottom: '14px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}}>Adresse du serveur (IP ou Domaine)</label>
                <input type="text" id="serverHostInput" placeholder="ex: 192.168.1.50 ou omnibank.home" style={{width: '100%', fontSize: '14px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
            </div>
            <div style={{marginBottom: '16px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}}>Port HTTP (défaut : 8434)</label>
                <input type="number" id="serverPortInput" placeholder="8434" defaultValue="8434" style={{width: '100%', fontSize: '14px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)'}} />
            </div>
            <div id="serverConfigStatus" style={{display: 'none', fontSize: '13px', padding: '10px 12px', borderRadius: '8px', marginBottom: '16px'}}></div>
            <div id="discoveredServersContainer" style={{marginBottom: '16px', display: 'none'}}>
                <label style={{display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px'}}>Serveurs détectés sur le réseau Wi-Fi</label>
                <div id="discoveredServersList" style={{display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '140px', overflowY: 'auto'}}></div>
            </div>
            <div style={{display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px'}}>
                <button className="btn btn-secondary" style={{fontSize: '12px', padding: '8px 12px'}} onClick={() => server.discoverServers()}>🔍 Auto-détection Wi-Fi</button>
                <div style={{display: 'flex', gap: '8px', marginLeft: 'auto'}}>
                    <button className="btn btn-secondary" style={{fontSize: '13px'}} onClick={() => server.testConnection()}>Tester</button>
                    <button className="btn btn-primary" style={{fontSize: '13px'}} onClick={() => server.saveConnection()}>Enregistrer</button>
                </div>
            </div>
            <div style={{marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-color)'}}>
                <button className="btn btn-secondary" style={{width: '100%', fontSize: '12.5px', padding: '9px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', borderStyle: 'dashed'}} onClick={() => server.enableDemoMode()}>✨ Explorer le Mode Démo (Sans serveur)</button>
                <button className="btn btn-secondary" style={{width: '100%', marginTop: '8px', fontSize: '12px', padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)'}} onClick={() => server.resetLocalAppData()}>🗑️ Oublier ce serveur / Effacer les données locales</button>
            </div>
            <div style={{display: 'none'}}><div style={{display: 'none'}}>
                </div>
            </div>
        </div>
    </div>
    </>;
}
