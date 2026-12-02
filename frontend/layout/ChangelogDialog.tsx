import type {ShellActions} from '../layout/shellActions';

export function ChangelogDialog({app}: Pick<ShellActions, 'app'>) {
    return <>
        <div id="changelogModal" className="modal-overlay" style={{display: 'none', zIndex: '10002'}}>
        <div className="modal" style={{maxWidth: '600px', maxHeight: '80vh', borderRadius: '16px', boxShadow: '0 25px 60px -12px rgba(0,0,0,0.6)', padding: '0', overflow: 'hidden', display: 'flex', flexDirection: 'column'}}>
            <div style={{padding: '24px 28px 16px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-surface)', flexShrink: '0'}}>
                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                    <div style={{display: 'flex', alignItems: 'center', gap: '12px'}}>
                        <div style={{width: '40px', height: '40px', borderRadius: '12px', background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px'}}>🎉</div>
                        <div>
                            <h3 id="changelogTitle" style={{margin: '0', fontSize: '17px', fontWeight: '700', letterSpacing: '-0.3px'}} data-i18n="changelog_title">Nouveautés</h3>
                            <span id="changelogVersion" style={{fontSize: '12px', color: 'var(--text-muted)'}}></span>
                        </div>
                    </div>
                    <button onClick={() => app.closeChangelog()} style={{background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '20px', cursor: 'pointer', padding: '4px 8px', borderRadius: '8px', transition: 'background 0.2s'}} onMouseOver={event => event.currentTarget.style.background='var(--bg-base)'} onMouseOut={event => event.currentTarget.style.background='none'}>✕</button>
                </div>
            </div>
            <div id="changelogBody" style={{padding: '24px 28px', overflowY: 'auto', flex: '1', fontSize: '14px', lineHeight: '1.7', color: 'var(--text-color)'}}>
                <p style={{color: 'var(--text-muted)'}} data-i18n="changelog_no_notes">Aucune note de version disponible.</p>
            </div>
            <div style={{padding: '14px 28px', borderTop: '1px solid var(--border-color)', background: 'var(--bg-surface)', flexShrink: '0', display: 'flex', justifyContent: 'flex-end'}}>
                <button className="btn btn-primary" onClick={() => app.closeChangelog()} style={{borderRadius: '8px', padding: '8px 24px', fontWeight: '600', fontSize: '13px'}} data-i18n="changelog_close">Fermer</button>
            </div>
        </div>
    </div>
    </>;
}
