import {useEffect,useState} from 'react';
import {ChatToolsList} from './ChatToolsList';
import { ChatSidebar, type SidebarState, type SessionActions } from './ChatSidebar';
import chatStyles from './chat.css?inline';

const roles = ['advisor', 'simulator', 'alerts', 'optimizer', 'budget_planner', 'forecaster', 'auditor'];
export interface ChatActions extends SessionActions {
    addFactManual(): void;
    askDefaultQuestion(): void;
    changeSessionRole(value: string): void;
    closeRegenerateModal(): void;
    createNewSession(): void;
    onAutoScrollTextClick(event: React.MouseEvent): void;
    regenerateActiveSessionTitle(): void;
    sendMessage(): void;
    startRenameActiveSession(): void;
    stopGeneration(): void;
    submitRegenerate(): void;
    toggleAutoScroll(checked: boolean): void;
    toggleInfoPanel(): void;
    toggleMemoryModal(): void;
}
export function ChatScreen({ actions, t, sidebar }: { sidebar?: SidebarState; actions: ChatActions; t: (key: string) => string }) {
    const [drawerOpen,setDrawerOpen] = useState(false);
    useEffect(() => {setDrawerOpen(false);},[sidebar?.activeSessionId]);
    function selectSession(id:number) {
        setDrawerOpen(false);
        actions.selectSession(id);
    }
    return <>
        <style>{chatStyles}</style>
        <div className="chat-wrapper">

            <div id="chatSidebarBackdrop" className={'chat-sidebar-backdrop'+(drawerOpen ? ' open' : '')} onClick={() => setDrawerOpen(false)}></div>


            <div id="chatSidebar" className={'chat-sidebar'+(drawerOpen ? ' open' : '')}>
                <div className="chat-sidebar-header">
                    <h4 style={{ margin: '0', fontWeight: '600' }} data-i18n="chat_sessions_title">{t('chat_sessions_title')}</h4>
                    <button className="btn btn-primary btn-sm" onClick={() => actions.createNewSession()} style={{ padding: '4px 8px', fontSize: '12px' }}>
                        ➕
                    </button>
                </div>
                <div id="chatSidebarList" className="chat-sidebar-list">
                    {sidebar ? <ChatSidebar state={sidebar} actions={actions} selectSession={selectSession} t={t} /> : <div className="chat-sidebar-loading">⏳ {t('loading')}</div>}
                </div>
            </div>


            <div className="chat-main">
                <div className="chat-main-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '0', flex: '1' }}>
                        <button id="chatMenuBtn" className="btn btn-secondary btn-sm" aria-expanded={drawerOpen} aria-controls="chatSidebar" onClick={() => setDrawerOpen(open => !open)} style={{ display: 'none', padding: '4px 8px' }}>
                            ☰
                        </button>
                        <h3 id="chatSessionActiveTitle" style={{ margin: '0', fontSize: '16px', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>...</h3>
                        <button id="chatHeaderRegenBtn" className="chat-session-btn" onClick={() => actions.regenerateActiveSessionTitle()} title={t('chat_regenerate_title')} style={{ padding: '3px 6px', fontSize: '13px', lineHeight: '1' }}>🪄</button>
                        <button className="chat-session-btn" onClick={() => actions.startRenameActiveSession()} title={t('chat_edit_msg')} style={{ padding: '3px 6px', fontSize: '13px', lineHeight: '1' }}>✏️</button>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <select id="chatRoleSelect" className="inline-input" onChange={e => actions.changeSessionRole(e.currentTarget.value)} style={{ padding: '6px 12px', borderRadius: '6px', fontWeight: '500' }}>
                            {roles.map(role => <option key={role} value={role}>{t('chat_role_' + role)}</option>)}
                        </select>
                        <button className="btn btn-secondary" onClick={() => actions.askDefaultQuestion()} data-i18n-title="tooltip_auto_report" title={t('tooltip_auto_report')} data-i18n="chat_btn_report" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>{t('chat_btn_report')}</button>
                        <button className="btn btn-secondary btn-sm" id="chatMemoryBtn" onClick={() => actions.toggleMemoryModal()} title={t('chat_btn_memory')} style={{ padding: '6px 10px', fontSize: '14px' }}>🧠</button>
                        <button className="btn btn-secondary btn-sm" onClick={() => actions.toggleInfoPanel()} title={t('chat_info_title')} style={{ padding: '6px 10px', fontSize: '14px' }}>ℹ️</button>
                    </div>
                </div>

                <div id="chatMessages" className="chat-messages">

                </div>

                <div id="chatTimelineIndicator" style={{ display: 'none', alignSelf: 'center', width: '90%', maxWidth: '680px', padding: '8px 16px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '10px', fontSize: '12px', color: '#f59e0b', margin: '0 auto 8px' }}>
                    <span style={{ display: 'inline-block', width: '10px', height: '10px', border: '2px solid #f59e0b', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', verticalAlign: 'middle', marginRight: '8px' }}></span>
                    <span id="chatTimelineIndicatorText"></span>
                </div>

                <div style={{ padding: '12px 15px 10px 15px', borderTop: '1px solid var(--border-color)', background: 'var(--bg-sidebar)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <textarea id="chatInput" className="inline-input" data-i18n-placeholder="chat_ph_message" placeholder={t('chat_ph_message')}
                            style={{ flex: '1', resize: 'none', border: '1px solid var(--border-color)', padding: '12px', borderRadius: '8px', minHeight: '44px', maxHeight: '120px' }}
                            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); actions.sendMessage(); } }}></textarea>

                        <div id="pendingMessageContainer" style={{ flex: '1', display: 'none', flexDirection: 'row', alignItems: 'center', border: '1px solid var(--border-color)', padding: '12px', borderRadius: '8px', minHeight: '44px', background: 'var(--bg-surface)', gap: '8px' }}>
                            <span id="pendingMessageText" style={{ flex: '1', fontSize: '14px', color: 'var(--text-secondary)', opacity: '0.7', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}></span>
                            <span style={{ fontSize: '10px', color: '#f59e0b', fontWeight: '600', whiteSpace: 'nowrap' }} data-i18n="chat_message_pending">{t('chat_message_pending')}</span>
                        </div>

                        <button className="btn btn-primary" id="chatSendBtn" onClick={e => e.currentTarget.classList.contains('btn-stop') ? actions.stopGeneration() : actions.sendMessage()} style={{ padding: '0 20px' }} data-i18n="chat_btn_send">
                            {t('chat_btn_send')}
                        </button>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: '18px', fontSize: '11px' }}>
                        <div id="chatAutoScrollContainer" className="chat-autoscroll-container" title={t('chat_autoscroll_tooltip_active')}>
                            <label className="chat-autoscroll-label" htmlFor="chatAutoScrollToggle">
                                <span className="chat-autoscroll-switch">
                                    <input type="checkbox" id="chatAutoScrollToggle" defaultChecked onChange={e => actions.toggleAutoScroll(e.currentTarget.checked)} />
                                    <span className="chat-autoscroll-slider"></span>
                                </span>
                                <span id="chatAutoScrollText" className="chat-autoscroll-text" onClick={e => actions.onAutoScrollTextClick(e)}>{t('chat_autoscroll_active')}</span>
                            </label>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginLeft: 'auto' }}>

                            <div id="chatCompressionStatus" style={{ display: 'none', fontSize: '11px', textAlign: 'right', fontWeight: '500', color: '#f59e0b' }}>
                                <span style={{ display: 'inline-block', width: '10px', height: '10px', border: '2px solid #f59e0b', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', verticalAlign: 'middle', marginRight: '4px' }}></span>
                                <span id="chatCompressionStatusText"></span>
                            </div>

                            <div id="chatTokenIndicator" style={{ fontSize: '11px', textAlign: 'right', fontWeight: '500', transition: 'color 0.3s ease' }}>

                            </div>
                        </div>
                    </div>
                </div>


                <div id="chatInfoPanel" className="chat-info-panel" onClick={e => { if (e.target === e.currentTarget) actions.toggleInfoPanel(); }}>
                    <div className="chat-info-modal">
                        <div className="chat-info-modal-header">
                            <h3 style={{ margin: '0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span>ℹ️ {t('chat_info_title')}</span>
                            </h3>
                            <button className="chat-session-btn" onClick={() => actions.toggleInfoPanel()} style={{ fontSize: '20px', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>✕</button>
                        </div>

                        <div className="chat-info-modal-body">
                            <div className="chat-info-section">
                                <h4>🤖 {t('chat_info_assistant_title')}</h4>
                                <p>{t('chat_info_assistant_desc')}</p>
                            </div>

                            <div className="chat-info-section">
                                <h4>🔧 {t('chat_info_tools_title')}</h4>
                                <p style={{ marginBottom: '12px' }}>{t('chat_info_tools_intro')}</p>
                                <div id="chatInfoToolsList" style={{ overflowX: 'auto' }}><ChatToolsList t={t}/></div>
                            </div>

                            <div className="chat-info-section" style={{ borderBottom: 'none', marginBottom: '0', paddingBottom: '0' }}>
                                <h4>🛡️ {t('chat_info_validation_title')}</h4>
                                <p>{t('chat_info_validation_desc')}</p>
                            </div>
                        </div>
                    </div>
                </div>


                <div id="chatMemoryPanel" className="chat-info-panel" onClick={e => { if (e.target === e.currentTarget) actions.toggleMemoryModal(); }}>
                    <div className="chat-info-modal" style={{ maxWidth: '800px', width: 'calc(100vw - 24px)' }}>
                        <div className="chat-info-modal-header">
                            <h3 style={{ margin: '0', display: 'flex', alignItems: 'center', gap: '8px' }} data-i18n="config_ai_memory_title">
                                <span>🧠 {t('config_ai_memory_title')}</span>
                            </h3>
                            <button className="chat-session-btn" onClick={() => actions.toggleMemoryModal()} style={{ fontSize: '20px', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>✕</button>
                        </div>

                        <div className="chat-info-modal-body">
                            <p style={{ color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '15px' }} data-i18n="config_ai_memory_desc">
                                {t('config_ai_memory_desc')}
                            </p>

                            <div style={{ overflowX: 'auto', marginBottom: '15px' }}>
                                <table className="table" style={{ width: '100%', borderCollapse: 'collapse', background: 'rgba(255,255,255,0.01)', borderRadius: '8px' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                            <th style={{ textAlign: 'left', padding: '10px', fontSize: '11px', fontWeight: 'bold', color: 'var(--accent)', textTransform: 'uppercase' }} data-i18n="config_ai_memory_col_key">{t('config_ai_memory_col_key')}</th>
                                            <th style={{ textAlign: 'left', padding: '10px', fontSize: '11px', fontWeight: 'bold', color: 'var(--accent)', textTransform: 'uppercase' }} data-i18n="config_ai_memory_col_value">{t('config_ai_memory_col_value')}</th>
                                            <th style={{ textAlign: 'left', padding: '10px', fontSize: '11px', fontWeight: 'bold', color: 'var(--accent)', textTransform: 'uppercase' }} data-i18n="config_ai_memory_col_scope">{t('config_ai_memory_col_scope')}</th>
                                            <th style={{ textAlign: 'right', padding: '10px' }}></th>
                                        </tr>
                                    </thead>
                                    <tbody id="aiMemoryListContainer">

                                    </tbody>
                                </table>
                            </div>

                            <div className="flex-row-mobile-col" style={{ display: 'flex', gap: '10px', alignItems: 'center', background: 'rgba(51, 102, 255, 0.03)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(51, 102, 255, 0.1)', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1', minWidth: '150px' }}>
                                    <input type="text" id="new_fact_key" className="inline-input" placeholder={t('config_ai_memory_ph_key')} style={{ border: '1px solid var(--border-color)', padding: '8px', fontSize: '12px', width: '100%' }} />
                                </div>
                                <div style={{ flex: '2', minWidth: '200px' }}>
                                    <input type="text" id="new_fact_value" className="inline-input" placeholder={t('config_ai_memory_ph_value')} style={{ border: '1px solid var(--border-color)', padding: '8px', fontSize: '12px', width: '100%' }} />
                                </div>
                                <div id="new_fact_private_container" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', whiteSpace: 'nowrap' }}>
                                    <input type="checkbox" id="new_fact_private" style={{ cursor: 'pointer' }} />
                                    <label htmlFor="new_fact_private" style={{ cursor: 'pointer' }} data-i18n="config_ai_memory_scope_session">{t('config_ai_memory_scope_session')}</label>
                                </div>
                                <div>
                                    <button className="btn btn-primary" onClick={() => actions.addFactManual()} style={{ padding: '8px 16px', fontSize: '12px', fontWeight: '500', height: 'auto' }} data-i18n="config_ai_memory_btn_add">{t('config_ai_memory_btn_add')}</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>


            <div id="contextRegenerateModal" style={{ display: 'none', position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.6)', zIndex: '10000', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)', animation: 'fadeIn 0.2s ease' }} onClick={e => { if (e.target === e.currentTarget) actions.closeRegenerateModal(); }}>
                <div style={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-color)', borderRadius: '12px', width: '95%', maxWidth: '500px', padding: '24px', boxShadow: '0 20px 50px rgba(0,0,0,0.5)', animation: 'scaleIn 0.25s cubic-bezier(0.34,1.56,0.64,1)' }}>
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>🔄 <span id="contextRegenerateTitle"></span></h3>
                    <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: 'var(--text-muted)' }}>Le résumé actuel sera remplacé par le nouveau résumé généré.</p>
                    <textarea id="contextRegenerateInstruction" className="edit-textarea" style={{ minHeight: '80px' }}></textarea>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                        <button className="btn btn-secondary" onClick={() => actions.closeRegenerateModal()}><span id="contextRegenerateCancelBtn"></span></button>
                        <button className="btn btn-primary" id="contextRegenerateSubmitBtn" onClick={() => actions.submitRegenerate()}><span id="contextRegenerateBtnLabel"></span></button>
                    </div>
                </div>
            </div>
        </div>
    </>;
}
