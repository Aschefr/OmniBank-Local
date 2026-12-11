import {useState} from 'react';
import {useDismissibleMenu} from '../layout/useDismissibleMenu';
import {LineIcon} from '../layout/LineIcon';

interface Account { id: number; name: string }
interface Scenario extends Account { color: string; events?: { is_active: boolean }[] }
type Mode = 'recommended' | 'advanced';
export interface SimulatorHeaderProps {
    scenarios: Scenario[]; accounts: Account[]; activeScenarioId: number | null; accountId: number | null;
    horizonMonths: number; simMode: Mode; t: (key: string) => string;
    onScenarioChange(value: string): void; onAccountChange(value: string): void; onHorizonChange(value: string): void;
    setSimMode(mode: Mode): void; openPresetsModal(): void; openNewScenarioModal(): void;
    duplicateScenario(id: number): void; openEditScenarioModal(id: number): void; deleteScenario(id: number): void;
}

const horizons = [6, 12, 18, 24, 36, 60, 120, 180, 240, 300];

function ScenarioMenu({ scenario, controls }: { scenario: Scenario; controls: SimulatorHeaderProps }) {
    const {open, setOpen, wrapper, trigger} = useDismissibleMenu();
    return <div ref={wrapper} className="sim-scenario-menu">
        <button ref={trigger} className="btn btn-ghost btn-xs" style={{ fontSize: 16, padding: '2px 6px', lineHeight: 1 }}
            title={controls.t('sim_scenario_actions')} aria-expanded={open} onClick={() => setOpen(!open)}>⋮</button>
        <div className={'sim-scenario-dropdown' + (open ? ' open' : '')} onClick={() => setOpen(false)}>
            <button onClick={() => controls.duplicateScenario(scenario.id)}><LineIcon name="clipboard-text"/> {controls.t('sim_btn_duplicate')}</button>
            <button onClick={() => controls.openEditScenarioModal(scenario.id)}><LineIcon name="pencil-simple"/> {controls.t('sim_btn_edit')}</button>
            <button style={{ color: 'var(--danger)' }} onClick={() => controls.deleteScenario(scenario.id)}><LineIcon name="trash"/> {controls.t('sim_btn_delete')}</button>
        </div>
    </div>;
}

export function SimulatorHeader(props: SimulatorHeaderProps) {
    const { t, scenarios, accounts, activeScenarioId, accountId, horizonMonths, simMode } = props;
    const scenario = scenarios.find(item => item.id === activeScenarioId);
    const [settingsOpen, setSettingsOpen] = useState(false);
    return <>
        <div className="view-header-title-group">
            <h2 className="view-header-title"><LineIcon name="sliders-horizontal" size={20} className="view-title-ico" /> <span>{t('sim_title')}</span></h2>
            <button type="button" className="btn btn-primary sim-new-icon" onClick={() => props.openNewScenarioModal()}
                title={t('sim_btn_new_scenario')} aria-label={t('sim_btn_new_scenario')}><svg className="ico" width={18} height={18} aria-hidden="true"><use href="#ni-plus" /></svg></button>
            <div className="filter-pill sim-scenario-pill" style={{ borderColor: scenario?.color ?? 'var(--border-color)' }}>
                <span className="filter-pill-label"><LineIcon name="flask" /></span>
                <select id="simActiveScenarioSelect" className="filter-pill-select" style={{ minWidth: 180, fontWeight: 700 }}
                    aria-label={t('sim_title')} value={activeScenarioId ?? ''} onChange={e => props.onScenarioChange(e.target.value)}>
                    {!scenarios.length && <option value="">{t('sim_no_scenario_created')}</option>}
                    {scenarios.map(s => <option key={s.id} value={s.id}>{s.name} ({s.events?.filter(e => e.is_active).length ?? 0} {t('sim_events_count_suffix')})</option>)}
                </select>
                {scenario && <ScenarioMenu key={scenario.id} scenario={scenario} controls={props} />}
            </div>
        </div>
        <div className={'view-header-toolbar' + (settingsOpen ? ' sim-settings-open' : '')}>
            <button type="button" className="btn btn-secondary sim-settings-toggle" onClick={() => setSettingsOpen(!settingsOpen)}
                aria-expanded={settingsOpen} aria-controls="simSettings"><svg className="ico" width={16} height={16} aria-hidden="true"><use href="#ni-sliders-horizontal" /></svg> <span>{t('sim_btn_settings')}</span></button>
            <div className="sim-mode-toggle-group" id="simModeToggleGroup" style={{ display: 'inline-flex', background: 'var(--bg-base)',
                border: '1px solid var(--border-color)', borderRadius: 10, padding: 2, gap: 2, alignItems: 'center' }}>
                {(['recommended', 'advanced'] as const).map(mode => <button type="button" key={mode}
                    id={mode === 'recommended' ? 'simModeRecommendedBtn' : 'simModeAdvancedBtn'}
                    className={'btn btn-xs ' + (mode === simMode ? 'btn-primary' : 'btn-ghost')}
                    style={{ fontSize: 11, padding: '3px 12px', borderRadius: 10, display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: mode === simMode ? 700 : 500 }}
                    title={t('sim_mode_' + mode + '_tooltip')} onClick={() => props.setSimMode(mode)}>
                    <LineIcon name={mode === 'recommended' ? 'target' : 'gear-six'} size={14} /> <span>{t('sim_mode_' + mode)}</span>
                </button>)}
            </div>
            <div id="simSettings" className="sim-settings">
            <div className="filter-pill">
                <label className="filter-pill-label" htmlFor="simAccountSelect"><LineIcon name="bank" /> {t('sim_account_label')}</label>
                <select id="simAccountSelect" className="filter-pill-select" style={{ minWidth: 140 }}
                    value={accountId ?? ''} onChange={e => props.onAccountChange(e.target.value)}>
                    <option value="">{t('sim_all_liquid_accounts')}</option>
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
            </div>
            <div className="filter-pill">
                <label className="filter-pill-label" htmlFor="simHorizonSelect"><LineIcon name="hourglass" /> {t('sim_horizon_label')}</label>
                <select id="simHorizonSelect" className="filter-pill-select" style={{ minWidth: 85 }}
                    value={horizonMonths} onChange={e => props.onHorizonChange(e.target.value)}>
                    {horizons.map(n => <option key={n} value={n}>{t('sim_horizon_' + (n < 60 ? n + 'm' : n / 12 + 'y'))}</option>)}
                </select>
            </div>
            <button className="btn btn-secondary toolbar-btn" onClick={() => props.openPresetsModal()}><LineIcon name="sparkle" /> <span>{t('sim_btn_presets')}</span></button>
            </div>
            <button className="btn btn-primary toolbar-btn sim-new-btn" onClick={() => props.openNewScenarioModal()}><LineIcon name="plus" /> <span>{t('sim_btn_new_scenario')}</span></button>
        </div>
    </>;
}
