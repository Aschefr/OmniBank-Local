import {EmojiIcon} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
import {AutomationSwitch, useAutomationMaster} from '../autopilot/AutomationSwitch';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AutomationDialog, DrivenBadge } from '../AutomationDialog';
import {mountBudgetDialog} from './budgetDialogsLifecycle';
import { RecentHistory, type HistoryItem } from './BudgetHistory';
import { t, tp } from './labels';

interface Values {
    enable_budget_creation_suggestions: string;
    auto_create_budget_envelopes: string;
    enable_budget_recalibration_suggestions: string;
    auto_apply_budget_suggestions: string;
    budget_suggestion_engine: string;
    budget_minimum_threshold: string;
}
interface Props {
    initial: Values; active: boolean; isAiEnabled: boolean; configured: boolean;
    lastRun?: string; cold: boolean; count: number;
    recent(): Promise<HistoryItem[]>; relative(date: string): string; probe(): Promise<boolean>;
    analyze(): void; history(): void; save(values: Values, close: () => void): Promise<void>; close(): void;
}
function OllamaStatus({ available, configured, probe }: { available: boolean; configured: boolean; probe: Props['probe'] }) {
    const [online, setOnline] = useState<boolean | null>(null);
    useEffect(() => {
        let live = true;
        if (available && configured) probe().then(result => { if (live) setOnline(result); }, () => { if (live) setOnline(false); });
        return () => { live = false; };
    }, [available, configured, probe]);
    const text = !available ? t('budget_auto_engine_ai_disabled') : !configured ? t('budget_auto_engine_ai_unconfigured') :
        online === null ? "Connexion à l'IA..." : online ? t('budget_auto_engine_ai_online') : t('budget_auto_engine_ai_offline');
    const color = online === null ? 'var(--text-muted)' : online ? 'var(--success)' : 'var(--warning)';
    const rgb = online === null ? '148,163,184' : online ? '16,185,129' : '245,158,11';
    return <span id="ollama_status_badge" style={{ fontSize: 12, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'rgba(' + rgb + ',0.15)', color, whiteSpace: 'nowrap' }}>{text}</span>;
}
function SettingToggle({ id, label, checked, change, driven, icon, warning, disabled }: {
    id: string; label: string; checked: boolean; change(value: boolean): void; driven: boolean; icon?: string; warning?: string; disabled?: boolean;
}) {
    return <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer', margin: '0' }}>
        <input type="checkbox" id={id} disabled={disabled} checked={checked} onChange={event => change(event.target.checked)} style={{ marginTop: '3px', width: '18px', height: '18px', flexShrink: '0', accentColor: driven ? 'var(--success)' : 'var(--accent)', cursor: 'pointer' }} />
        <div style={{ flex: '1', minWidth: '0' }}>
            <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>{icon && <EmojiIcon emoji={icon}/>} <span>{t('autopilot_subtoggle_' + id.replace(/^cfg_/, ''))}</span></span>
                {icon ? driven && <DrivenBadge t={t} size={12} /> : <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {driven && <DrivenBadge t={t} size={12} />}
                    <span style={{ fontSize: 12, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'color-mix(in srgb, var(--warning) 15%, transparent)', color: 'var(--warning)', whiteSpace: 'nowrap' }}>{t('budget_auto_badge_autonomous')}</span>
                </div>}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px', lineHeight: '1.4' }}>
                {t(label + '_desc')}
            </div>
            {warning && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.35 }}>{t(warning)}</div>}
        </div>
    </label>;
}

function dependency(enabled: boolean) { return { opacity: enabled ? 1 : 0.45, pointerEvents: enabled ? 'auto' as const : 'none' as const }; }
export function BudgetAutomationSettings({ initial, active:initialActive, isAiEnabled, configured, lastRun: lastRunIso, cold: isColdStart, count: activeEnvelopes, recent, relative, probe, analyze, history, save, close }: Props) {
    const master = useAutomationMaster(initialActive, close, t);
    const {active} = master;
    const [isEnableCreation, setCreation] = useState(initial.enable_budget_creation_suggestions === 'true');
    const [isAutoCreate, setAutoCreate] = useState(initial.auto_create_budget_envelopes === 'true');
    const [isEnableRecalib, setRecalib] = useState(initial.enable_budget_recalibration_suggestions === 'true');
    const [isAutoApply, setAutoApply] = useState(initial.auto_apply_budget_suggestions === 'true');
    const [currentEngine, setEngine] = useState(isAiEnabled ? initial.budget_suggestion_engine : 'deterministic');
    const [threshold, setThreshold] = useState(initial.budget_minimum_threshold);
    const [saving, setSaving] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [items, setItems] = useState<HistoryItem[] | null>(null);
    const recentBox = useRef<HTMLDivElement>(null);
    useEffect(() => { let live = true; recent().then(rows => { if (live) setItems(rows || []); }, () => { if (live) setItems([]); }); return () => { live = false; }; }, [recent]);
    useEffect(() => { if (expanded) recentBox.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [expanded]);
    const toggle = () => setExpanded(value => !value);
    const relativeLastRun = lastRunIso && relative(lastRunIso);
    const fullDateLastRun = lastRunIso && new Date(lastRunIso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const isEnableCreationAp = active && initial.enable_budget_creation_suggestions === 'true';
    const isAutoCreateAp = active && initial.auto_create_budget_envelopes === 'true';
    const isEnableRecalibAp = active && initial.enable_budget_recalibration_suggestions === 'true';
    const isAutoApplyAp = active && initial.auto_apply_budget_suggestions === 'true';
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        try {
            await save({
                enable_budget_creation_suggestions: String(isEnableCreation), auto_create_budget_envelopes: String(isEnableCreation && isAutoCreate),
                enable_budget_recalibration_suggestions: String(isEnableRecalib), auto_apply_budget_suggestions: String(isEnableRecalib && isAutoApply),
                budget_suggestion_engine: isAiEnabled ? currentEngine : 'deterministic', budget_minimum_threshold: String(parseFloat(threshold) || 1)
            }, close);
        } finally { setSaving(false); }
    }
    return <AutomationDialog id="budgetAutomationsModal" panelClass="budget-automations-modal" headerClass="budget-automations-modal-header"
        titleId="budgetAutomationTitle" title={t('budget_automations_title')} description={t('budget_automations_desc')} active={active} badgeSize={12} t={t} close={close}>
        <form id="budgetAutomationsForm" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: '0', overflow: 'hidden', margin: '0' }}>

            <div className="budget-automations-body" style={{ flex: '1 1 auto', minHeight: '0', overflowY: 'auto', padding: 'clamp(14px, 3vw, 20px) clamp(16px, 3.5vw, 24px)', display: 'flex', flexDirection: 'column', gap: '14px', scrollbarWidth: 'thin' }}>
                <AutomationSwitch {...master}/>

                <div className="budget-automations-status-card" style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'rgba(var(--accent-rgb, 59, 130, 246), 0.05)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <LineIcon name="clock"/> <span>{t('budget_auto_schedule_title')}</span>
                        </span>
                        <span style={{ fontSize: '12px', fontWeight: '600', padding: '2px 8px', borderRadius: '8px', background: 'color-mix(in srgb, var(--success) 15%, transparent)', color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }}></span>
                            {lastRunIso ? (t('budget_auto_badge_up_to_date') || 'À jour') : 'En attente d\'analyse'}
                        </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-main)', display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
                        <strong style={{ color: 'var(--text-muted)' }}>{t('budget_auto_last_run_label') || 'Dernière analyse exécutée'} :</strong>
                        <span>{lastRunIso ? <><strong>{relativeLastRun}</strong> ({fullDateLastRun})</> : (t('budget_auto_last_run_never') || 'Aucune analyse récente enregistrée')}</span>
                    </div>
                    <div style={{ fontSize: '12px', color: isColdStart ? 'var(--accent)' : 'var(--text-muted)', background: 'var(--bg-surface)', padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', lineHeight: '1.4' }}>
                        {tp(isColdStart ? 'budget_auto_mode_cold_start' : 'budget_auto_mode_monitoring', { count: activeEnvelopes })
                            .split(/<strong>(.*?)<\/strong>/g).map((part, index) => index % 2 ? <strong key={index}>{part}</strong> : part)}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px', borderTop: '1px dashed var(--border-color)', paddingTop: '8px' }}>
                        <div style={{ fontWeight: '700', color: 'var(--text-main)', marginBottom: '2px' }}>{t('budget_auto_triggers_title')}</div>
                        <div>{t('budget_auto_trigger_import')}</div>
                        <div>{t('budget_auto_trigger_month')}</div>
                        <div>{t('budget_auto_trigger_startup')}</div>
                        <div>{t('budget_auto_trigger_manual')}</div>
                    </div>
                </div>

                <div style={{ padding: '13px 14px', borderRadius: '10px', border: isEnableCreationAp ? '1.5px solid color-mix(in srgb, var(--success) 45%, transparent)' : '1px solid var(--border-color)', background: isEnableCreationAp ? 'color-mix(in srgb, var(--success) 5%, transparent)' : 'var(--bg-base)', boxShadow: isEnableCreationAp ? '0 0 12px color-mix(in srgb, var(--success) 8%, transparent)' : 'none', display: 'flex', flexDirection: 'column', gap: '12px', transition: 'all 0.2s ease' }}>
                    <SettingToggle id="cfg_enable_budget_creation_suggestions" label="budget_auto_enable_creation" checked={isEnableCreation} change={setCreation} driven={isEnableCreationAp} icon="✨" />

                    <div id="branch_auto_create" style={{ marginLeft: 'clamp(8px, 2vw, 16px)', borderLeft: `2px solid ${isEnableCreation ? 'var(--accent)' : 'var(--border-color)'}`, paddingLeft: 'clamp(8px, 2vw, 14px)', display: 'flex', flexDirection: 'column', gap: '10px', transition: 'opacity 0.2s ease, border-color 0.2s ease' }}>

                        <div id="box_engine_budget_suggestions" style={{ ...dependency(isEnableCreation), padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-surface)', transition: 'opacity 0.2s ease' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '4px' }}>
                                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span><LineIcon name="brain"/></span> <span>{t('budget_auto_engine_title')}</span>
                                </span>
                                <OllamaStatus available={isAiEnabled} configured={configured} probe={probe} />
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px', lineHeight: '1.4' }}>
                                {t('budget_auto_engine_desc')}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px' }}>
                                <label id="engine_lbl_deterministic" style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '9px 10px', borderRadius: '6px', border: `1.5px solid ${currentEngine === 'deterministic' ? 'var(--accent)' : 'var(--border-color)'}`, background: currentEngine === 'deterministic' ? 'rgba(var(--accent-rgb), 0.08)' : 'transparent', cursor: 'pointer', transition: 'all 0.2s ease' }}>
                                    <input type="radio" name="budget_suggestion_engine" value="deterministic" disabled={!isEnableCreation} checked={currentEngine === 'deterministic'} onChange={() => setEngine('deterministic')} style={{ marginTop: '2px', accentColor: 'var(--accent)', cursor: 'pointer' }} />
                                    <div style={{ flex: '1', minWidth: '0' }}>
                                        <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)' }}><LineIcon name="gear-six"/> {t('budget_auto_engine_deterministic')}</div>
                                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', lineHeight: '1.3' }}>{t('budget_auto_engine_deterministic_desc')}</div>
                                    </div>
                                </label>
                                <label id="engine_lbl_ai" style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '9px 10px', borderRadius: '6px', border: `1.5px solid ${currentEngine === 'ai' ? 'var(--accent)' : 'var(--border-color)'}`, background: currentEngine === 'ai' ? 'rgba(var(--accent-rgb), 0.08)' : 'transparent', cursor: isAiEnabled ? 'pointer' : 'not-allowed', opacity: isAiEnabled ? '1' : '0.45', transition: 'all 0.2s ease' }} title={isAiEnabled ? undefined : t('budget_auto_engine_ai_disabled_hint')}>
                                    <input type="radio" name="budget_suggestion_engine" value="ai" checked={currentEngine === 'ai'} disabled={!isAiEnabled || !isEnableCreation} onChange={() => setEngine('ai')} style={{ marginTop: '2px', accentColor: 'var(--accent)', cursor: isAiEnabled ? 'pointer' : 'not-allowed' }} />
                                    <div style={{ flex: '1', minWidth: '0' }}>
                                        <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)' }}><LineIcon name="robot"/> {t('budget_auto_engine_ai')}</div>
                                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', lineHeight: '1.3' }}>{t('budget_auto_engine_ai_desc')}</div>
                                        {!isAiEnabled && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, fontStyle: 'italic' }}> {t('budget_auto_engine_ai_disabled_hint')}</div>}
                                    </div>
                                </label>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                                <button type="button" className="btn btn-secondary" disabled={!isEnableCreation} onClick={() => { analyze(); close(); }} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', padding: '5px 12px', borderRadius: '6px' }} title="Lancer immédiatement une recherche et un calcul de suggestions">
                                    <span><LineIcon name="rocket-launch"/></span> <span>{t('budget_auto_btn_run_analysis_now')}</span>
                                </button>
                            </div>
                        </div>

                        <div id="box_auto_create_budget_envelopes" style={{ ...dependency(isEnableCreation), padding: '10px 12px', borderRadius: '8px', border: isAutoCreateAp ? '1.5px solid color-mix(in srgb, var(--success) 45%, transparent)' : '1px solid var(--border-color)', background: isAutoCreateAp ? 'color-mix(in srgb, var(--success) 5%, transparent)' : 'var(--bg-surface)', boxShadow: isAutoCreateAp ? '0 0 12px color-mix(in srgb, var(--success) 8%, transparent)' : 'none', transition: 'all 0.2s ease' }}>
                            <SettingToggle id="cfg_auto_create_budget_envelopes" label="budget_auto_create" checked={isAutoCreate} change={setAutoCreate} driven={isAutoCreateAp} disabled={!isEnableCreation} />
                        </div>
                    </div>
                </div>

                <div style={{ padding: '13px 14px', borderRadius: '10px', border: isEnableRecalibAp ? '1.5px solid color-mix(in srgb, var(--success) 45%, transparent)' : '1px solid var(--border-color)', background: isEnableRecalibAp ? 'color-mix(in srgb, var(--success) 5%, transparent)' : 'var(--bg-base)', boxShadow: isEnableRecalibAp ? '0 0 12px color-mix(in srgb, var(--success) 8%, transparent)' : 'none', display: 'flex', flexDirection: 'column', gap: '12px', transition: 'all 0.2s ease' }}>
                    <SettingToggle id="cfg_enable_budget_recalibration_suggestions" label="budget_auto_enable_recalib" checked={isEnableRecalib} change={setRecalib} driven={isEnableRecalibAp} icon="📊" />

                    <div id="branch_auto_apply" style={{ marginLeft: 'clamp(8px, 2vw, 16px)', borderLeft: `2px solid ${isEnableRecalib ? 'var(--accent)' : 'var(--border-color)'}`, paddingLeft: 'clamp(8px, 2vw, 14px)', display: 'flex', flexDirection: 'column', gap: '8px', transition: 'opacity 0.2s ease, border-color 0.2s ease' }}>
                        <div id="box_auto_apply_budget_suggestions" style={{ ...dependency(isEnableRecalib), padding: '10px 12px', borderRadius: '8px', border: isAutoApplyAp ? '1.5px solid color-mix(in srgb, var(--success) 45%, transparent)' : '1px solid var(--border-color)', background: isAutoApplyAp ? 'color-mix(in srgb, var(--success) 5%, transparent)' : 'var(--bg-surface)', boxShadow: isAutoApplyAp ? '0 0 12px color-mix(in srgb, var(--success) 8%, transparent)' : 'none', transition: 'all 0.2s ease' }}>
                            <SettingToggle id="cfg_auto_apply_budget_suggestions" label="budget_auto_apply" checked={isAutoApply} change={setAutoApply} driven={isAutoApplyAp} disabled={!isEnableRecalib} warning="budget_auto_apply_warning" />
                        </div>
                    </div>
                </div>

                <div style={{ padding: '13px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1', minWidth: '220px' }}>
                        <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span><LineIcon name="target"/></span> <span>{t('budget_min_threshold_title')}</span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px', lineHeight: '1.4' }}>
                            {t('budget_min_threshold_desc')}
                        </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <input type="number" id="cfg_budget_minimum_threshold" className="inline-input" aria-label={t("budget_min_threshold_title")} value={threshold} onChange={event => setThreshold(event.target.value)} min="1" step="1" style={{ width: '80px', textAlign: 'right', padding: '4px 8px', fontSize: '13px', fontWeight: '600', borderRadius: '6px' }} />
                        <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: '600' }}>€</span>
                    </div>
                </div>

                <div ref={recentBox} id="boxRecentAutomationsContainer" className="budget-automations-recent-box" style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', display: 'flex', flexDirection: 'column', gap: '6px', transition: 'all 0.2s ease' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none', gap: '8px' }} role="button" tabIndex={0} aria-expanded={expanded} onClick={toggle} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }} title={t('budget_auto_recent_actions_desc')}>
                        <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', minWidth: '0' }}>
                            <span><LineIcon name="file-text"/></span> <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t('budget_auto_recent_actions_title')}</span>
                            <span id="recentAutomationsCountBadge" style={{ fontSize: '12px', fontWeight: '600', padding: '1px 6px', borderRadius: '10px', background: 'rgba(var(--accent-rgb, 59, 130, 246), 0.12)', color: 'var(--accent)', display: items?.length ? 'inline-block' : 'none' }}>{items?.length || 0}</span>
                        </span>
                        <span id="recentAutomationsToggleIcon" style={{ fontSize: '12px', color: 'var(--text-muted)', transition: 'transform 0.2s ease', flexShrink: '0' }}>{expanded ? '▼' : '►'}</span>
                    </div>
                    <div id="recentAutomationsList" style={{ display: expanded ? 'flex' : 'none', flexDirection: 'column', gap: '6px', marginTop: '4px', maxHeight: '240px', overflowY: 'auto', paddingRight: '2px', scrollbarWidth: 'thin' }}>
                        {items ? <RecentHistory items={items} relative={relative} open={() => { close(); history(); }} /> : <div style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center', padding: '10px' }}>
                            <span><LineIcon name="hourglass"/> Chargement...</span>
                        </div>}
                    </div>
                </div>
            </div>

            <div className="modal-footer-pinned budget-automations-modal-footer">
                <button type="button" className="btn btn-secondary" onClick={close}>
                    {t('btn_cancel')}
                </button>
                <button type="submit" disabled={saving} className="btn btn-primary" style={{ fontWeight: '600' }}>
                    {t('btn_save')}
                </button>
            </div>
        </form>
    </AutomationDialog>;
}

let dismiss: (() => void) | undefined;
export function openBudgetSettings(props: Omit<Props, 'close'>) {
    dismiss?.();
    const close = mountBudgetDialog(unmount => <BudgetAutomationSettings {...props} close={() => { if (dismiss === close) dismiss = undefined; unmount(); }} />);
    dismiss = close;
}
