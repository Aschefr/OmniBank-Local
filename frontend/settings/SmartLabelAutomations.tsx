import {useEffect} from 'react';
import {createRoot} from 'react-dom/client';

interface Props {
    cfg: Record<string, unknown>;
    close(): void;
    save(): Promise<boolean>;
    loadHistory(): void;
}

export function SmartLabelAutomations({cfg, close, save, loadHistory}: Props) {
    useEffect(() => {
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
        document.addEventListener('keydown', escape);
        loadHistory();
        return () => document.removeEventListener('keydown', escape);
    }, [close, loadHistory]);
        const isAutopilotActive = (cfg.auto_pilot_enabled ?? 'false') === 'true';
        const isCreateCats = (cfg.auto_create_missing_categories ?? 'false') === 'true';
        const isChameleon = (cfg.auto_assign_chameleon_fallback ?? 'false') === 'true';
        const isAiEnabled = (cfg.enable_ai === 'true' || cfg.enable_ai === true);

        const isCreateCatsAp = isAutopilotActive && isCreateCats;
        const isChameleonAp = isAutopilotActive && isChameleon;

        const title = window.i18n?.t('smart_label_automations_title') || 'Automatismes de Catégorisation & Apprentissage';
        const desc = window.i18n?.t('smart_label_automations_desc') || 'Configurez l\'auto-apprentissage des commerçants et la création autonome des catégories manquantes.';

    const badge = (<span className="badge" title={window.i18n?.t('autopilot_badge_driven_hint') || 'Cet automatisme est actuellement actif sous le contrôle de l\'Auto-Pilote.'} style={{fontSize: '12px', fontWeight: '700', padding: '2px 7px', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)', display: 'inline-flex', alignItems: 'center', gap: '4px'}}>
                🤖 {window.i18n?.t('autopilot_badge_driven') || 'Auto-Pilote'}
            </span>);
    return <div id="smartLabelsAutomationsModal" onClick={event => { if (event.target === event.currentTarget) close(); }} className="modal-overlay" style={{position: 'fixed', inset: '0', zIndex: '10000', background: 'rgba(15, 23, 42, 0.85)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflowY: 'auto', padding: 'clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px)', boxSizing: 'border-box'}}>
<div className="modal smart-labels-automations-modal" style={{width: '96%', maxWidth: '640px', minWidth: '0', maxHeight: 'min(90vh, 90dvh)', display: 'flex', flexDirection: 'column', background: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-color)', borderRadius: '14px', boxShadow: 'var(--shadow-md)', padding: '0', overflow: 'hidden', animation: 'modalFadeIn 0.3s ease'}}>


                <div className="automations-modal-header">
                    <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: '1', minWidth: '0'}}>
                        <div className="modal-header-icon-badge">
                            ⚙️
                        </div>
                        <div className="modal-header-info">
                            <div style={{display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap'}}>
                                <h3 className="modal-header-title">{title}</h3>
                                {isAutopilotActive ? badge : ''}
                            </div>
                            <div className="modal-header-desc">{desc}</div>
                        </div>
                    </div>
                    <button type="button" className="modal-close-btn" onClick={close} aria-label={window.i18n?.t('btn_close') || 'Fermer'} title={window.i18n?.t('btn_close') || 'Fermer'}>✕</button>
                </div>


                <form id="smartLabelsAutomationsForm" onSubmit={async event => { event.preventDefault(); if (await save()) close(); }} style={{display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: '0', overflow: 'hidden', margin: '0'}}>


                    <div style={{flex: '1 1 auto', minHeight: '0', overflowY: 'auto', padding: 'clamp(14px, 3vw, 20px) clamp(16px, 3.5vw, 24px)', display: 'flex', flexDirection: 'column', gap: '14px', scrollbarWidth: 'thin'}}>


                        <div style={{padding: '12px 14px', borderRadius: '10px', border: isCreateCatsAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)', background: isCreateCatsAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)', boxShadow: isCreateCatsAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none', transition: 'all 0.2s ease'}}>
                            <label style={{display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer', margin: '0'}}>
                                <input type="checkbox" id="cfg_auto_create_missing_categories" defaultChecked={isCreateCats} style={{marginTop: '3px', width: '18px', height: '18px', flexShrink: '0', accentColor: isCreateCatsAp ? '#10b981' : 'var(--accent, #6366f1)', cursor: 'pointer'}}/>
                                <div style={{flex: '1', minWidth: '0'}}>
                                    <div style={{fontSize: '13px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px'}}>
                                        <span style={{display: 'flex', alignItems: 'center', gap: '6px'}}><span>📁</span> <span>{window.i18n?.t('smart_label_auto_create_cats_label') || 'Création automatique des catégories manquantes'}</span></span>
                                        {isCreateCatsAp ? badge : ''}
                                    </div>
                                    <div style={{fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px', lineHeight: '1.4'}}>
                                        {window.i18n?.t('smart_label_auto_create_cats_desc') || 'Crée automatiquement les catégories issues de vos relevés, des règles marchands ou déduites par l\'IA lorsqu\'elles n\'existent pas encore.'}
                                    </div>
                                    <div style={{fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px', padding: '6px 10px', borderRadius: '6px', background: 'var(--bg-surface)', border: '1px dashed var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px'}}>
                                        <span>{window.i18n?.t('smart_label_engine_deterministic_hint') || '⚙️ Mode Déterministe : 100% hors-ligne (colonnes de relevés et règles marchands).'}</span>
                                        <span style={{fontSize: '12px', fontWeight: '600', padding: '2px 7px', borderRadius: '4px', background: isAiEnabled ? 'rgba(99, 102, 241, 0.15)' : 'rgba(148, 163, 184, 0.15)', color: isAiEnabled ? 'var(--accent, #6366f1)' : 'var(--text-muted)'}}>
                                            {isAiEnabled ? (window.i18n?.t('smart_label_engine_ai_active_hint') || '🤖 IA locale active (enrichissement sémantique)') : (window.i18n?.t('smart_label_engine_ai_disabled_hint') || '⚪ IA désactivée (mode 100% déterministe)')}
                                        </span>
                                    </div>
                                </div>
                            </label>
                        </div>



                        <div style={{padding: '12px 14px', borderRadius: '10px', border: isChameleonAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)', background: isChameleonAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)', boxShadow: isChameleonAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none', transition: 'all 0.2s ease'}}>
                            <label style={{display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer', margin: '0'}}>
                                <input type="checkbox" id="cfg_auto_assign_chameleon_fallback" defaultChecked={isChameleon} style={{marginTop: '3px', width: '18px', height: '18px', flexShrink: '0', accentColor: isChameleonAp ? '#10b981' : 'var(--accent, #6366f1)', cursor: 'pointer'}}/>
                                <div style={{flex: '1', minWidth: '0'}}>
                                    <div style={{fontSize: '13px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px'}}>
                                        <span style={{display: 'flex', alignItems: 'center', gap: '6px'}}><span>🦎</span> <span>{window.i18n?.t('smart_label_auto_chameleon_label') || 'Affectation automatique des marchands polyvalents'}</span></span>
                                        {isChameleonAp ? badge : ''}
                                    </div>
                                    <div style={{fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px', lineHeight: '1.4'}}>
                                        {window.i18n?.t('smart_label_auto_chameleon_desc') || 'Autorise la validation automatique même pour les commerçants multi-catégories (Amazon, PayPal, etc.) vers la catégorie la plus fréquente.'}
                                    </div>
                                </div>
                            </label>
                        </div>


                        <div style={{border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px 14px', background: 'var(--bg-surface)'}}>
                            <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px'}}>
                                <span style={{fontSize: '12.5px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px'}}>
                                    <span>📜</span> <span>{window.i18n?.t('smart_label_auto_history_title') || 'Dernières règles & catégories apprises'}</span>
                                </span>
                            </div>
                            <div id="smartLabelRecentAutomationsList" style={{display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '240px', overflowY: 'auto', paddingRight: '2px', scrollbarWidth: 'thin'}}>
                                <div style={{fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center', padding: '10px'}}>
                                    <span>⏳ Chargement...</span>
                                </div>
                            </div>
                        </div>

                    </div>


                    <div className="modal-footer-pinned">
                        <button type="button" className="btn btn-secondary" onClick={close}>
                            {window.i18n?.t('btn_cancel') || 'Annuler'}
                        </button>
                        <button type="submit" className="btn btn-primary" style={{fontWeight: '600'}}>
                            {window.i18n?.t('btn_save') || 'Enregistrer'}
                        </button>
                    </div>

                </form>
            </div>
    </div>;
}

let closeCurrent: (() => void) | undefined;
export function showSmartLabelAutomations(props: Omit<Props, 'close'>) {
    closeCurrent?.();
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    function close() {
        if (closeCurrent !== close) return;
        closeCurrent = undefined;
        root.unmount();
        host.remove();
    }
    closeCurrent = close;
    root.render(<SmartLabelAutomations {...props} close={close}/>);
}
