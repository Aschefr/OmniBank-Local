import {useEffect, useRef, type ComponentProps} from 'react';
import type {ShellActions} from '../layout/shellActions';

// Native change commits a number on Enter or blur, after the value is edited.
function QuickPayNumber({onCommit, ...props}: ComponentProps<'input'> & {onCommit(): void}) {
    const input = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const element = input.current;
        element?.addEventListener('change', onCommit);
        return () => element?.removeEventListener('change', onCommit);
    }, [onCommit]);
    return <input {...props} type="number" ref={input}/>;
}

export function ApplicationChrome({app, server, theme}: Pick<ShellActions, 'app' | 'server' | 'theme'>) {
    return <>
        <div className="app-container" style={{opacity: '0', transition: 'opacity 0.3s ease'}}>
        <header className="app-header">
            <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                <button id="mobileMenuBtn" className="mobile-only-btn" style={{display: 'none', fontSize: '20px', background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer'}}>☰</button>
                <div className="logo" id="headerBrand"></div>
            </div>
            <nav className="main-nav">
                <button data-view="overview" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-gauge" /></svg><span data-i18n="nav_cockpit">Cockpit</span></button>
                <button data-view="dashboard" className="nav-btn active"><svg className="nav-ico" aria-hidden="true"><use href="#ni-notebook" /></svg><span data-i18n="nav_dashboard">Journal</span></button>
                <button data-view="all_operations" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-list-magnifying-glass" /></svg><span data-i18n="nav_history">Historique</span></button>
                <button data-view="analytics" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-chart-pie-slice" /></svg><span data-i18n="nav_analytics">Synthèse</span></button>
                <button data-view="budgets" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-target" /></svg><span data-i18n="nav_budgets">Budgets</span></button>
                <button data-view="simulator" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-sliders-horizontal" /></svg><span data-i18n="nav_simulator">Simulateur</span></button>
                <button data-view="chat" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-chats-circle" /></svg><span data-i18n="nav_chat">Chat IA</span></button>
                <button data-view="recurrences" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-repeat" /></svg><span data-i18n="nav_recurrences">Récurrences</span></button>
                <button data-view="categories" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-tag" /></svg><span data-i18n="nav_categories">Catégories</span></button>
                <button data-view="accounts" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-bank" /></svg><span data-i18n="nav_accounts">Comptes</span></button>
                <button data-view="autopilot" className="nav-btn"><svg className="nav-ico" id="autopilotNavIcon" aria-hidden="true"><use href="#ni-steering-wheel" /></svg><span data-i18n="nav_autopilot">Auto-Pilote</span></button>
                <button data-view="history" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-clock-counter-clockwise" /></svg><span data-i18n="nav_history_actions">Actions</span></button>
                <button data-view="config" className="nav-btn"><svg className="nav-ico" aria-hidden="true"><use href="#ni-gear-six" /></svg><span data-i18n="nav_configuration">Configuration</span></button>
            </nav>
            <div className="header-actions">
                <div id="profileSelector" className="profile-selector" style={{display: 'none'}}>
                    <button id="profileBtn" className="profile-badge" title="Changer de profil">
                        <span id="profileDot" className="profile-dot" style={{backgroundColor: '#6366f1'}}></span>
                        <span id="profileName" className="profile-name">Mon Profil</span>
                        <span className="profile-chevron">▾</span>
                    </button>
                    <div id="profileDropdown" className="profile-dropdown" style={{display: 'none'}}></div>
                </div>
                <div id="userSwitcher" className="user-switcher" style={{display: 'none'}}>
                    <button id="userSwitcherBtn" className="user-switcher-btn">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={{flexShrink: '0'}}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" /></svg>
                        <span id="currentUserLabel" className="user-switcher-name">—</span>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" style={{opacity: '0.5', flexShrink: '0'}}><path d="M7 10l5 5 5-5z" /></svg>
                    </button>
                    <div id="userSwitcherMenu" className="user-switcher-menu" style={{display: 'none'}}></div>
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: '4px', marginRight: '6px'}}>
                    <button id="headerUndoBtn" data-i18n-title="history_undo_toast" title="Annuler" style={{fontSize: '15px', lineHeight: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: '0.4', cursor: 'not-allowed', background: 'none', border: 'none', color: 'var(--text-main)', padding: '6px', borderRadius: '6px', transition: 'opacity 0.2s, background 0.2s'}} disabled>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></svg>
                    </button>
                    <button id="headerRedoBtn" title="Rétablir" style={{fontSize: '15px', lineHeight: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: '0.4', cursor: 'not-allowed', background: 'none', border: 'none', color: 'var(--text-main)', padding: '6px', borderRadius: '6px', transition: 'opacity 0.2s, background 0.2s'}} disabled>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 7v6h-6" /><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" /></svg>
                    </button>
                </div>
                    <div id="notifBackdrop" className="notif-backdrop" style={{display: 'none'}} onClick={() => app.closeNotifMenu()}></div>
                    <div className="notifications-dropdown" style={{position: 'relative', display: 'inline-block'}}>
                        <button id="notifBellBtn" data-i18n-title="notif_title_notifications" title="Notifications" style={{fontSize: '16px', lineHeight: '1', position: 'relative'}}>
                            🔔
                            <span id="notifCountBadge" style={{display: 'none', position: 'absolute', top: '-4px', right: '-4px', background: 'var(--accent)', color: 'white', fontSize: '8.5px', fontWeight: '700', padding: '2px 4.5px', borderRadius: '50%', lineHeight: '1'}}></span>
                        </button>
                        <div id="notifMenu" style={{display: 'none', position: 'absolute', top: '100%', right: '0', marginTop: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', boxShadow: 'var(--shadow-lg)', zIndex: '10000', width: 'min(510px, calc(100vw - 24px))', overflow: 'hidden', fontSize: '13px', color: 'var(--text-main)'}}>
                            <div className="notif-mobile-titlebar">
                                <div className="notif-mobile-title">
                                    <span>🔔</span>
                                    <span data-i18n="notif_title_notifications">Notifications</span>
                                </div>
                                <button type="button" className="notif-mobile-close-btn" aria-label="Fermer" onClick={() => app.closeNotifMenu()}>✕</button>
                            </div>
                            <div className="notif-menu-header">
                                <div className="notif-header-top">
                                    <div className="notif-tabs">
                                        <button id="notifTabActive" className="notif-tab-btn active" onClick={() => app.switchNotifTab('active')}>
                                            📥 <span data-i18n="notif_tab_active">Notifications</span>
                                            <span id="notifActiveUnreadBadge" className="notif-tab-badge" style={{display: 'none'}}>0</span>
                                        </button>
                                        <button id="notifTabArchived" className="notif-tab-btn" onClick={() => app.switchNotifTab('archived')}>
                                            🗄️ <span data-i18n="notif_tab_archived">Archives</span>
                                            <span id="notifArchivedBadge" className="notif-tab-badge" style={{display: 'none'}}>0</span>
                                        </button>
                                    </div>
                                    <div id="notifActiveActions" className="notif-header-actions">
                                        <a id="markAllNotifsReadBtn" href="#" onClick={event => { event.preventDefault(); app.markAllNotifsRead(); }} className="notif-action-btn" title="Tout marquer comme lu">
                                            <span>✓</span> <span data-i18n="notif_btn_mark_all_read">Tout marquer comme lu</span>
                                        </a>
                                        <a id="archiveAllNotifsBtn" href="#" onClick={event => { event.preventDefault(); app.archiveAllNotifs(event.nativeEvent); }} className="notif-action-btn" title="Tout archiver">
                                            <span>📦</span> <span data-i18n="notif_btn_archive_all">Tout archiver</span>
                                        </a>
                                    </div>
                                    <div id="notifArchivedActions" className="notif-header-actions" style={{display: 'none'}}>
                                        <a id="clearArchivesBtn" href="#" onClick={event => { event.preventDefault(); app.clearArchives(event.nativeEvent); }} className="notif-action-btn btn-danger" title="Vider les archives">
                                            <span>🗑️</span> <span data-i18n="notif_btn_clear_archives">Vider les archives</span>
                                        </a>
                                    </div>
                                </div>
                                <div className="notif-toolbar">
                                    <div className="notif-search-box">
                                        <span className="notif-search-icon">🔍</span>
                                        <input type="text" id="notifSearchInput" className="notif-search-input" placeholder="Filtrer les notifications..." data-i18n-placeholder="notif_search_placeholder" onInput={event => app.onNotifSearchInput(event.currentTarget.value)} />
                                    </div>
                                    <button id="notifGroupToggleBtn" className="notif-group-toggle" onClick={() => app.toggleNotifGroupBy()} title="Changer le mode de regroupement">
                                        <span id="notifGroupIcon">📅</span>
                                        <span id="notifGroupLabel" data-i18n="notif_group_date">Période</span>
                                    </button>
                                </div>
                            </div>
                            <div id="notifListContainer" style={{maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column'}}>
                            </div>
                        </div>
                    </div>
                <button id="compactToggle" data-i18n-title="tooltip_compact_mode" title="Affichage compact" style={{fontSize: '15px', lineHeight: '1'}}><svg id="compactIcon" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><rect y="2" width="16" height="2.5" rx="1" /><rect y="7" width="16" height="2.5" rx="1" /><rect y="12" width="16" height="2.5" rx="1" /></svg></button>
                <button id="privacyToggle" data-i18n-title="tooltip_hide_amounts" title="Masquer les montants">👁️</button>
                <div id="themeMenuWrapper">
                    <button id="themeToggle" data-i18n-title="tooltip_theme_manager" title="Changer le thème" onClick={() => theme.toggleMenu()}>🌓</button>
                    <div id="themeMenu"></div>
                </div>
                <div className="lang-dropdown">
                    <button id="langToggleBtn" title="Language / Langue">
                        <span id="currentLangFlag" className="fi fi-fr"></span>
                        <span style={{fontSize: '10px', opacity: '0.7'}}>▼</span>
                    </button>
                    <div id="langMenu"></div>
                </div>
            </div>
        </header>
        <div id="sidebarOverlay" className="sidebar-overlay"></div>
        <div className="app-body">
            <aside className="app-sidebar" id="sidebar">
                <div className="mobile-sidebar-header">
                    <div style={{display: 'flex', alignItems: 'center', gap: '9px'}}>
                        <img src="/static/img/logo.png" alt="OmniBank Logo" className="app-logo-img" style={{width: '24px', height: '24px', borderRadius: '6px'}} />
                        <span style={{fontWeight: '800', fontSize: '14.5px', color: 'var(--text-main)', letterSpacing: '-0.3px'}}>OmniBank</span>
                    </div>
                    <button id="sidebarCloseBtn" className="mobile-sidebar-close" onClick={() => document.getElementById('sidebarOverlay')?.click()} data-i18n-title="mobile_drawer_close" title="Fermer le menu">✕</button>
                </div>
                <nav className="mobile-nav" style={{display: 'none', flexDirection: 'column', gap: '6px', marginBottom: '20px'}}>
                    <div className="sidebar-section-title" data-i18n="mobile_nav_menu">MENU</div>
                    <button data-view="overview" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-gauge" /></svg><span data-i18n="nav_cockpit">Cockpit</span></button>
                    <button data-view="dashboard" className="nav-btn active" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-notebook" /></svg><span data-i18n="nav_dashboard">Journal</span></button>
                    <button data-view="all_operations" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-list-magnifying-glass" /></svg><span data-i18n="nav_history">Historique</span></button>
                    <button data-view="analytics" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-chart-pie-slice" /></svg><span data-i18n="nav_analytics">Synthèse</span></button>
                    <button data-view="budgets" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-target" /></svg><span data-i18n="nav_budgets">Budgets</span></button>
                    <button data-view="simulator" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-sliders-horizontal" /></svg><span data-i18n="nav_simulator">Simulateur</span></button>
                    <button data-view="chat" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-chats-circle" /></svg><span data-i18n="nav_chat">Chat IA</span></button>
                    <button data-view="recurrences" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-repeat" /></svg><span data-i18n="nav_recurrences">Récurrences</span></button>
                    <button data-view="categories" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-tag" /></svg><span data-i18n="nav_categories">Catégories</span></button>
                    <button data-view="accounts" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-bank" /></svg><span data-i18n="nav_accounts">Comptes</span></button>
                    <button data-view="autopilot" className="nav-btn" style={{textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                        <span style={{display: 'flex', alignItems: 'center', gap: '10px'}}><svg className="nav-ico" id="autopilotMobileNavIcon" aria-hidden="true"><use href="#ni-steering-wheel" /></svg><span data-i18n="nav_autopilot">Auto-Pilote</span></span>
                    </button>
                    <button data-view="history" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-clock-counter-clockwise" /></svg><span data-i18n="nav_history_actions">Actions</span></button>
                    <button data-view="config" className="nav-btn" style={{textAlign: 'left'}}><svg className="nav-ico" aria-hidden="true"><use href="#ni-gear-six" /></svg><span data-i18n="nav_configuration">Configuration</span></button>
                    <div className="mobile-quick-actions-grid">
                        <button id="mobileThemeBtn" onClick={() => theme.cycleTheme()} className="btn btn-secondary mobile-quick-btn" title="Changer le thème">🌓 <span data-i18n="mobile_action_theme">Thème</span></button>
                        <button onClick={() => document.getElementById('compactToggle')?.click()} className="btn btn-secondary mobile-quick-btn" title="Affichage compact">📐 <span data-i18n="mobile_action_compact">Compact</span></button>
                        <button onClick={() => document.getElementById('privacyToggle')?.click()} className="btn btn-secondary mobile-quick-btn" title="Masquer les montants">👁️ <span data-i18n="mobile_action_privacy">Masquer</span></button>
                        <button onClick={() => server.openModal()} className="btn btn-secondary mobile-quick-btn" title="Connexion au serveur">📡 <span data-i18n="mobile_action_server">Serveur</span></button>
                    </div>
                    <div style={{borderTop: '1px solid var(--border-color)', margin: '12px 0 4px', paddingTop: '12px'}}>
                        <div className="sidebar-section-title" data-i18n="mobile_select_theme">THÈMES</div>
                        <div id="mobileThemeList" style={{display: 'flex', flexDirection: 'column', gap: '4px'}}></div>
                    </div>
                    <div style={{borderTop: '1px solid var(--border-color)', margin: '12px 0 4px', paddingTop: '12px'}}>
                        <div className="sidebar-section-title" data-i18n="mobile_select_language">LANGUE</div>
                        <div id="mobileLangList" style={{display: 'flex', flexDirection: 'column', gap: '4px'}}></div>
                    </div>
                </nav>
                <div className="sidebar-accounts-card" id="sidebarAccountsCard"></div>
                <div className="sidebar-stats">
                    <div className="stat-box" style={{borderColor: 'rgba(255, 152, 0, 0.3)', backgroundColor: 'rgba(255, 152, 0, 0.05)', cursor: 'pointer'}} id="unreconciledBox" onClick={() => app.showUnreconciledBeforePay()}>
                        <span className="stat-label" style={{color: 'var(--text-main)', fontWeight: '600', fontSize: '11px', marginBottom: '6px', display: 'block', textTransform: 'uppercase'}} data-i18n="stat_unreconciled_before_pay">Dépenses non rapprochées avant paie</span>
                        <span className="stat-value privacy-blur" id="valUnreconciled" style={{color: '#ff9800'}}>0.00 €</span>
                    </div>
                    <div className="stat-box" style={{borderColor: 'rgba(255, 152, 0, 0.3)', backgroundColor: 'rgba(255, 152, 0, 0.05)', cursor: 'pointer', display: 'none'}} id="plannedExpensesBox" onClick={() => app.loadView('all_operations')}>
                        <span className="stat-label" style={{color: 'var(--text-main)', fontWeight: '600', fontSize: '11px', marginBottom: '6px', display: 'block', textTransform: 'uppercase'}} data-i18n="stat_planned_expenses">Dépenses prévues</span>
                        <span className="stat-value privacy-blur" id="valPlannedExpenses" style={{color: '#ff9800'}}>0.00 €</span>
                    </div>
                    <div className="stat-box highlight" id="restToLiveBox">
                        <span className="stat-label" id="restToLiveLabel" data-i18n="stat_rest_to_live">Reste à vivre</span>
                        <span className="stat-value" id="valRestToLive">0.00 €</span>
                        <div className="stat-subtext privacy-blur" id="valRestToLiveSub" style={{display: 'none', fontWeight: '600', fontSize: '11px', marginTop: '4px'}}></div>
                    </div>
                    <div className="stat-box" id="nextPayBox" style={{borderColor: 'rgba(51, 102, 255, 0.4)', backgroundColor: 'rgba(51, 102, 255, 0.1)'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <span className="stat-label" style={{color: 'var(--accent)', fontWeight: '600'}} data-i18n="stat_next_pay_estimated">Prochaine paie (Estimée)</span>
                            <div style={{display: 'flex', gap: '8px'}}>
                                <span style={{cursor: 'pointer', fontSize: '14px'}} onClick={() => app.showPayHistoryModal()} data-i18n-title="tooltip_estimation_details" title="Détails de l'estimation">ℹ️</span>
                                <span style={{cursor: 'pointer', fontSize: '14px'}} onClick={() => app.showPayOverrideModal()} data-i18n-title="tooltip_correct_prediction" title="Corriger la prédiction">✏️</span>
                            </div>
                        </div>
                        <span className="stat-value" id="valNextPayAmount" style={{color: 'var(--text-main)'}}>0.00 €</span>
                        <div className="stat-subtext" id="valNextPayDate" style={{fontWeight: '600', color: 'var(--text-muted)', marginTop: '4px'}}></div>
                    </div>
                    <div className="stat-box warning" id="overdraftBox" style={{display: 'none', position: 'relative'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
                            <div>
                                <span className="stat-label" id="lblOverdraft" data-i18n="stat_overdraft">⚠️ Risque Découvert</span>
                                <span className="stat-value text-red" id="valOverdraft" style={{display: 'block'}}></span>
                                <div className="stat-subtext privacy-blur" id="valOverdraftDate"></div>
                            </div>
                            <span id="btnLocateOverdraft" style={{cursor: 'pointer', fontSize: '16px', padding: '4px'}} data-i18n-title="tooltip_locate_overdraft" title="Voir l'opération dans l'historique">🔍</span>
                        </div>
                        <div id="valOverdraftExplanation" className="privacy-blur" style={{fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px', lineHeight: '1.35', borderTop: '1px dashed rgba(255, 86, 48, 0.3)', paddingTop: '6px'}}>
                        </div>
                    </div>
                    <div id="sidebarBudgetBars"></div>
                </div>
                <div id="quickSettingsBox" style={{marginTop: 'auto', padding: '14px', borderRadius: '8px', backgroundColor: 'var(--bg-body)', border: '1px solid var(--border-color)'}}>
                    <div className="sidebar-section-title" style={{marginBottom: '10px'}} data-i18n="dashboard_quick_settings">JOUR DE PAIE</div>
                    <div id="quickPayContainer" style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                        <div id="quickPayTypeContainer" style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                            <span style={{fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: '500'}} data-i18n="label_pay_type">Paie type :</span>
                            <select id="quickPayType" className="inline-input" style={{padding: '4px 8px', fontSize: '12.5px', borderRadius: '6px'}} onChange={() => app.onQuickPayTypeChange(true)}>
                                <option value="monthly" data-i18n="opt_pay_monthly">Mensuelle</option>
                                <option value="bimonthly" id="quickPayOptBimonthly" hidden data-i18n="opt_pay_bimonthly">Bi-mensuelle</option>
                            </select>
                        </div>
                        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                            <span style={{fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: '500'}} id="lblQuickPayDay1" data-i18n="label_pay_day">Jour :</span>
                            <div style={{display: 'flex', gap: '5px'}}>
                                <QuickPayNumber id="quickPayDay" className="inline-input" style={{width: '52px', padding: '5px 6px', fontSize: '13.5px', textAlign: 'center', fontWeight: 'bold', borderRadius: '6px', border: '1px solid var(--accent)', color: 'var(--accent)'}} min="1" max="31" onCommit={() => app.saveQuickPay()} />
                                <QuickPayNumber id="quickPayDay2" className="inline-input" style={{display: 'none', width: '52px', padding: '5px 6px', fontSize: '13.5px', textAlign: 'center', fontWeight: 'bold', borderRadius: '6px', border: '1px solid var(--accent)', color: 'var(--accent)'}} min="1" max="31" onCommit={() => app.saveQuickPay()} />
                            </div>
                        </div>
                        <div style={{borderTop: '1px dashed var(--border-color)', margin: '4px 0'}}></div>
                        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                            <span style={{fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: '500'}} data-i18n="label_pay_category">Catégorie paie :</span>
                            <select id="quickPayCategory" className="inline-input" style={{padding: '4px 8px', fontSize: '12px', borderRadius: '6px', width: '115px'}} onChange={() => app.saveQuickPay()}>
                                <option value="" data-i18n="opt_any_category">-- Toutes --</option>
                            </select>
                        </div>
                        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                            <span style={{fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: '500'}} data-i18n="label_pay_threshold">Seuil mini (%) :</span>
                            <QuickPayNumber id="quickPayThreshold" className="inline-input" style={{width: '60px', padding: '4px 6px', fontSize: '12.5px', textAlign: 'center', borderRadius: '6px'}} min="0" max="100" placeholder="30" onCommit={() => app.saveQuickPay()} />
                        </div>
                    </div>
                    <p style={{fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px', lineHeight: '1.35'}} data-i18n="dashboard_pay_algo_hint">Sert de base à l'algorithme pour repérer tes salaires dans l'historique.</p>
                </div>
            </aside>
            <main className="app-main" id="mainContent">
            </main>
        </div>
        <nav className="mobile-tabbar" aria-label="Navigation">
            <button type="button" className="nav-btn tabbar-btn" data-view="overview">
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-gauge" /></svg>
                <span data-i18n="nav_cockpit">Cockpit</span>
            </button>
            <button type="button" className="nav-btn tabbar-btn" data-view="dashboard">
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-notebook" /></svg>
                <span data-i18n="nav_dashboard">Journal</span>
            </button>
            <button type="button" className="nav-btn tabbar-btn" data-view="autopilot">
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-steering-wheel" /></svg>
                <span data-i18n="nav_autopilot">Auto-Pilote</span>
            </button>
            <button type="button" className="nav-btn tabbar-btn" data-view="chat">
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-chats-circle" /></svg>
                <span data-i18n="nav_chat">Chat IA</span>
            </button>
            <button type="button" className="tabbar-btn tabbar-more" onClick={() => document.getElementById('mobileMenuBtn')?.click()}>
                <svg className="nav-ico" aria-hidden="true"><use href="#ni-list" /></svg>
                <span data-i18n="nav_more">Plus</span>
            </button>
        </nav>
    </div>
    </>;
}
