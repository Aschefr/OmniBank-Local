import {SessionHeader} from '../settings/SessionHeader';
import {SetupWizardWorkspace} from '../onboarding/SetupWizardWorkspace';
import {NotificationCenter} from '../notifications/NotificationCenter';
import {DesktopThemeMenu,ThemePicker} from './ThemePicker';
import {DesktopLanguageMenu} from '../locale/DesktopLanguageMenu';
import {LanguagePicker} from '../LanguagePicker';
import {HeaderDisplayControls} from './HeaderDisplayControls';
import {useLayoutEffect, useState, useSyncExternalStore} from 'react';
import {DesktopNavigation, RouteButtons} from './DesktopNavigation';
import {HeaderHistoryControls} from '../history/HeaderHistoryControls';
import {SidebarFinancialSummary} from '../accounts/SidebarFinancialSummary';
import {SidebarOverdraft} from '../accounts/OverdraftAlert';
import {QuickPaySettings} from '../accounts/QuickPaySettings';
import type {ShellActions} from '../layout/shellActions';

export function ApplicationChrome({app, server, theme}: Pick<ShellActions, 'app' | 'server' | 'theme'>) {
    const locale = window.i18n;
    const {languages, selected, flag} = useSyncExternalStore(locale.subscribe, locale.snapshot);
    const selectedTheme = useSyncExternalStore(theme.subscribe,theme.snapshot);
    const themeProps = {themes:theme.THEMES,selected:selectedTheme,t:(key:string) => locale.t(key),choose:(id:string) => theme.applyTheme(id)};
    const picker = {languages, selected, onSelect: (code: string) => app.setLanguage(code)};
    const [sidebarOpen, setSidebarOpen] = useState(false);
    useLayoutEffect(() => {
        if (!sidebarOpen) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, [sidebarOpen]);
    function navigate(view:string) {
        setSidebarOpen(false);
        app.loadView(view);
    }
    return <>
        <div className="app-container" style={{opacity: '0', transition: 'opacity 0.3s ease'}}>
        <header className="app-header">
            <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                <button id="mobileMenuBtn" aria-controls="sidebar" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(!sidebarOpen)} className="mobile-only-btn" style={{display: 'none', fontSize: '20px', background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer'}}>☰</button>
                <div className="logo" id="headerBrand"></div>
            </div>
            <DesktopNavigation navigate={navigate}/>
            <div className="header-actions">
                <SessionHeader/>
                <HeaderHistoryControls state={app.headerHistory} apply={action => app.applyHeaderHistory(action)} />
                <NotificationCenter app={app} locale={locale}/>
                <HeaderDisplayControls preferences={app.displayPreferences}/>
                <DesktopThemeMenu {...themeProps}/>
                <DesktopLanguageMenu {...picker} flag={flag}/>
            </div>
        </header>
        <SetupWizardWorkspace/>
        <div id="sidebarOverlay" className={'sidebar-overlay' + (sidebarOpen ? ' active' : '')} onClick={() => setSidebarOpen(false)}></div>
        <div className="app-body">
            <aside className={'app-sidebar' + (sidebarOpen ? ' mobile-open' : '')} id="sidebar">
                <div className="mobile-sidebar-header">
                    <div style={{display: 'flex', alignItems: 'center', gap: '9px'}}>
                        <img src="/static/img/logo.png" alt="OmniBank Logo" className="app-logo-img" style={{width: '24px', height: '24px', borderRadius: '6px'}} />
                        <span style={{fontWeight: '800', fontSize: '14.5px', color: 'var(--text-main)', letterSpacing: '-0.3px'}}>OmniBank</span>
                    </div>
                    <button id="sidebarCloseBtn" className="mobile-sidebar-close" onClick={() => setSidebarOpen(false)} data-i18n-title="mobile_drawer_close" title="Fermer le menu">✕</button>
                </div>
                <nav className="mobile-nav" style={{display: 'none', flexDirection: 'column', gap: '6px', marginBottom: '20px'}}>
                    <div className="sidebar-section-title" data-i18n="mobile_nav_menu">MENU</div>
                    <RouteButtons mobile navigate={navigate}/>
                    <div className="mobile-quick-actions-grid">
                        <button id="mobileThemeBtn" onClick={() => theme.cycleTheme()} className="btn btn-secondary mobile-quick-btn" title="Changer le thème">🌓 <span data-i18n="mobile_action_theme">Thème</span></button>
                        <HeaderDisplayControls preferences={app.displayPreferences} mobile/>
                        <button onClick={() => server.openModal()} className="btn btn-secondary mobile-quick-btn" title="Connexion au serveur">📡 <span data-i18n="mobile_action_server">Serveur</span></button>
                    </div>
                    <div style={{borderTop: '1px solid var(--border-color)', margin: '12px 0 4px', paddingTop: '12px'}}>
                        <div className="sidebar-section-title" data-i18n="mobile_select_theme">THÈMES</div>
                        <div id="mobileThemeList" style={{display: 'flex', flexDirection: 'column', gap: '4px'}}><ThemePicker {...themeProps} mobile/></div>
                    </div>
                    <div style={{borderTop: '1px solid var(--border-color)', margin: '12px 0 4px', paddingTop: '12px'}}>
                        <div className="sidebar-section-title" data-i18n="mobile_select_language">LANGUE</div>
                        <div id="mobileLangList" style={{display: 'flex', flexDirection: 'column', gap: '4px'}}><LanguagePicker {...picker} variant="mobile"/></div>
                    </div>
                </nav>
                <div className="sidebar-accounts-card" id="sidebarAccountsCard"></div>
                <div className="sidebar-stats">
                    <SidebarFinancialSummary app={app} navigate={navigate} t={key => locale.t(key)}
                        translateIncome={(key,values) => locale.tp(key,values)} money={n => formatCurrency(n)} date={d => formatDate(d)}/>
                    <SidebarOverdraft locate={id => {
                        if (window.AllOperationsView) {
                            window.AllOperationsView._pendingHighlightTxId=id;
                            window.AllOperationsView._pendingHighlightCssClass='overdraft-flash';
                        }
                        app.loadView('all_operations');
                    }}/>
                    <div id="sidebarBudgetBars"></div>
                </div>
                <QuickPaySettings save={values => app.saveQuickPay(values)} t={key => locale.t(key)}/>
            </aside>
            <main className="app-main" id="mainContent">
            </main>
        </div>
        <nav className="mobile-tabbar" aria-label="Navigation">
            <button type="button" className="nav-btn tabbar-btn" data-view="overview" onClick={() => navigate('overview')}>
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-gauge" /></svg>
                <span data-i18n="nav_cockpit">Cockpit</span>
            </button>
            <button type="button" className="nav-btn tabbar-btn" data-view="dashboard" onClick={() => navigate('dashboard')}>
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-notebook" /></svg>
                <span data-i18n="nav_dashboard">Journal</span>
            </button>
            <button type="button" className="nav-btn tabbar-btn" data-view="autopilot" onClick={() => navigate('autopilot')}>
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-steering-wheel" /></svg>
                <span data-i18n="nav_autopilot">Auto-Pilote</span>
            </button>
            <button type="button" className="nav-btn tabbar-btn" data-view="chat" onClick={() => navigate('chat')}>
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-chats-circle" /></svg>
                <span data-i18n="nav_chat">Chat IA</span>
            </button>
            <button type="button" className="tabbar-btn tabbar-more" aria-controls="sidebar" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(!sidebarOpen)}>
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-list" /></svg>
                <span data-i18n="nav_more">Plus</span>
            </button>
        </nav>
    </div>
    </>;
}
