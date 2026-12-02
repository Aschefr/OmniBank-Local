import {renderContainer} from '../containerRoot';
import type {LicenseStatus} from './licenseManager';
import type {OrganizationMember} from './members';
type Translate = (key:string) => string;
const translate:Translate = key => window.i18n.t(key);
const smallButton = {padding:'3px 8px',fontSize:12};
interface MemberProps {
    users:OrganizationMember[]; t:Translate;
    rename(id:number, name:string):void;
    toggle(id:number, active:boolean):void;
}
export function MemberRows({users, t, rename, toggle}:MemberProps) {
    return users.map(user => <div key={user.id} className="org-user-row">
        <span style={{fontSize:18}}>👤</span>
        <span className="org-user-name" id={'orgUserName_'+user.id}>{user.name}</span>
        <span className={'org-user-status '+(user.is_active ? 'active' : 'inactive')}>{t(user.is_active ? 'label_active' : 'label_inactive')}</span>
        <button className="btn btn-secondary" style={smallButton} onClick={() => rename(user.id,user.name)} title="Renommer">✏️</button>
        <button className={'btn '+(user.is_active ? 'btn-danger' : 'btn-primary')} style={smallButton}
            onClick={() => toggle(user.id,!user.is_active)}>{t(user.is_active ? 'btn_deactivate' : 'btn_reactivate')}</button>
    </div>);
}
export function renderMembers(host:HTMLElement, props:Omit<MemberProps,'t'>) {
    renderContainer(host,<MemberRows t={translate} {...props}/>);
}

interface LicenseProps {status:LicenseStatus; activate():void; deactivate():void; t:Translate}
export function LicenseSummary({status,activate,deactivate,t}:LicenseProps) {
    return <>
        {!status.active && status.org_mode_blocked && <p className="license-notice">{t('license_blocked_notice')}</p>}
        <div className="license-status-line">
            <span className={'license-badge '+(status.active ? 'active' : 'inactive')}>{t(status.active ? 'license_active' : 'license_inactive')}</span>
            {status.active && <span className="license-details">{[status.id,status.org,status.email].filter(Boolean).join(' · ')}</span>}
        </div>
        {status.active ? status.kind === 'legacy' && <p className="license-hint">{t('license_legacy_note')}</p>
            : <p className="license-hint">{t('license_off_sale')}</p>}
        <div className="license-actions"><button className={'btn '+(status.active ? 'btn-danger-outline' : 'btn-primary')}
            onClick={status.active ? deactivate : activate}>{t(status.active ? 'license_btn_deactivate' : 'license_btn_enter_key')}</button></div>
    </>;
}
export function renderLicense(host:HTMLElement, props:Omit<LicenseProps,'t'>) {
    renderContainer(host,<LicenseSummary t={translate} {...props}/>);
}

export interface SharedStatus {active:boolean; mode:string; path:string}
interface SharedProps {status:SharedStatus | null; enable():void; custom():void; disable():void; t:Translate}
export function SharedStorage({status,enable,custom,disable,t}:SharedProps) {
    const style = {padding:'6px 14px',fontSize:12};
    return <>
        <div id="sharedModeStatus" style={{marginBottom:12}}>
            {!status ? <span style={{color:'var(--text-muted)',fontSize:12}}>—</span> : status.active ?
                <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
                    <span className="license-badge active">✅ {t('config_shared_mode_active')}</span>
                    <span style={{fontSize:12,color:'var(--text-muted)'}}>{status.mode === 'custom' ? '📁' : '🖥️'} {status.path}</span>
                </div> : <span className="license-badge inactive">📴 {t('config_shared_mode_inactive')}</span>}
        </div>
        <div id="sharedModeActions" style={{display:'flex',gap:10,flexWrap:'wrap'}}>
            {status && (status.active ? <button className="btn btn-danger" style={style} onClick={disable}>{t('config_shared_mode_deactivate')}</button> :
                <><button className="btn btn-primary" style={style} onClick={enable}>🖥️ {t('config_shared_mode_default_btn')}</button>
                    <button className="btn btn-secondary" style={style} onClick={custom}>📁 {t('config_shared_mode_custom')}</button></>)}
        </div>
    </>;
}
export function renderStorage(host:HTMLElement, props:Omit<SharedProps,'t'>) {
    renderContainer(host,<SharedStorage {...props} t={translate}/>);
}
