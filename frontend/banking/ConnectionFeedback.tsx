import {renderContainer} from '../containerRoot';

export function renderBankChoices(host:HTMLElement,banks:{name:string;description?:string}[],select:(name:string)=>void) {
    renderContainer(host,banks.length ? banks.map(bank => <div key={bank.name} className="backend-card" role="button" tabIndex={0}
        onClick={() => select(bank.name)} onKeyDown={e => {if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); select(bank.name);}}}
        style={{padding:'10px 12px',background:'var(--bg-card)',border:'1px solid var(--border-color)',borderRadius:10,cursor:'pointer',transition:'all 0.2s ease',display:'flex',alignItems:'center',gap:8}}>
        <span style={{fontSize:16}}>🏦</span><div style={{fontSize:12,fontWeight:600,color:'var(--text-main)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{bank.description || bank.name}</div>
    </div>) : <div style={{gridColumn:'1/-1',textAlign:'center',padding:20,color:'var(--text-muted)'}}>{window.i18n.t('bank_sync_no_banks_found')}</div>);
}
export function renderBankCredentials(bank:{name:string;description?:string},unlocked:boolean,existing:boolean,days:number) {
    const banner = document.getElementById('selectedBankBanner'),host = document.getElementById('masterPwSection');
    if (banner) renderContainer(banner,<>🏦 <strong>{bank.description || bank.name}</strong> ({bank.name})</>);
    if (!host) return;
    const t = (key:string) => window.i18n.t(key);
    renderContainer(host,unlocked ? <>
        <div style={{padding:'12px 14px',background:'rgba(16,185,129,0.08)',border:'1px solid rgba(16,185,129,0.25)',borderRadius:10,display:'flex',alignItems:'center',gap:10}}>
            <span style={{fontSize:22}}>🔓</span><div style={{fontSize:12,color:'var(--text-main)',lineHeight:1.4}}>
                <strong style={{color:'#10b981'}}>{window.i18n.tp('bank_vault_unlocked_status',{days})}</strong><br/>
                <span style={{color:'var(--text-muted)'}}>{t('bank_sync_security_unlocked_desc')}</span></div>
        </div><input type="password" id="connMasterPwInput" style={{display:'none'}}/>
    </> : <><label htmlFor="connMasterPwInput" style={{display:'block',fontSize:13,fontWeight:700,color:'var(--text-main)',marginBottom:4}}>{t('bank_sync_master_pw_title')}</label>
        <p style={{fontSize:12,color:'var(--text-muted)',margin:'0 0 8px 0',lineHeight:1.4}}>{t(existing ? 'bank_sync_enter_master_pw' : 'bank_sync_master_pw_desc')}</p>
        <input key={bank.name} id="connMasterPwInput" type="password" className="input-styled" placeholder={t('bank_sync_master_pw_field')} autoComplete={existing ? 'current-password' : 'new-password'}/></>);
    const input = host.querySelector('input');
    if (input) input.value = '';
}
export function renderMappingLoading(host:HTMLElement) {
    renderContainer(host,<div style={{textAlign:'center',padding:'30px 20px',color:'var(--text-muted)'}}>
        <div style={{fontSize:28,marginBottom:10,animation:'spin-reverse 1.5s linear infinite',display:'inline-block'}}>🔄</div>
        <div id="mappingModalLoadingText" style={{fontSize:13,fontWeight:600,color:'var(--text-main)'}}>{window.i18n.t('bank_mapping_connecting')}</div>
        <div style={{fontSize:12,color:'var(--text-muted)',marginTop:6}}>{window.i18n.t('bank_mapping_retrieving')}</div>
    </div>);
}

interface ErrorProps {message:string;report:string;close():void;retry?():void}
export function renderConnectionError(host:HTMLElement,{message,report,close,retry}:ErrorProps) {
    const t = (key:string) => window.i18n.t(key);
    const secondary = {fontSize:12,padding:retry ? '5px 12px' : '3px 8px',borderRadius:retry ? 6 : 5,display:'inline-flex',alignItems:'center',gap:retry ? 5 : 4};
    const content = <>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:retry ? 10 : 8,marginBottom:retry ? 8 : 6,flexWrap:retry ? 'wrap' : undefined}}>
            <span style={{fontWeight:700,color:'#ef4444'}}>⚠️ {t(retry ? 'bank_sync_cannot_fetch_remote' : 'title_error')}</span>
            <button className="btn btn-secondary" onClick={() => {close(); window.app.navigateToDiagnostics();}}
                style={{...secondary,padding:retry ? '4px 10px' : '2px 8px',color:'var(--text-main)',border:'1px solid var(--border-color)',background:'var(--bg-surface)',cursor:'pointer'}}>⚙️ {t('bank_sync_btn_config_diag')}</button>
        </div>
        <div style={{color:'var(--text-main)',fontSize:12.5,lineHeight:1.4,marginBottom:retry ? 14 : 8}}>{message}</div>
        <div style={{display:'flex',gap:retry ? 8 : 6,flexWrap:'wrap',alignItems:'center',paddingTop:retry ? 10 : 6,borderTop:'1px dashed rgba(239,68,68,0.2)'}}>
            {retry && <button className="btn btn-primary" style={{fontSize:12,padding:'5px 12px',borderRadius:6,fontWeight:600}} onClick={retry}>🔄 {t('bank_sync_btn_retry')}</button>}
            <button className="btn btn-secondary" style={secondary} title={t('bank_sync_btn_copy_report')} onClick={() => window.ErrorReporter?.copyReportToClipboard(report+' - '+message)}>📋 {t('bank_sync_btn_copy_report')}</button>
            <button className="btn btn-secondary" style={secondary} title={t('bank_sync_btn_github_issue')} onClick={() => window.ErrorReporter?.openGitHubIssue(report)}>🐙 {t('bank_sync_btn_github_issue')}</button>
        </div>
    </>;
    renderContainer(host,retry ? <div style={{padding:'16px 18px',background:'rgba(239,68,68,0.08)',border:'1px solid rgba(239,68,68,0.25)',borderRadius:12,fontSize:13,margin:'10px 0'}}>{content}</div> : content);
}
