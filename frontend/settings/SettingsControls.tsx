import {EmojiIcon} from '../layout/IconText';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export const settingsTabs = ['general', 'profiles', 'categorization', 'ai', 'data', 'advanced'] as const;
type Tab = typeof settingsTabs[number];
export function settingsTab(value?: string): Tab {
    if (value === 'security') return 'profiles';
    return settingsTabs.find(tab => tab === value) ?? 'general';
}
interface Theme { id: string; icon: string; nameKey: string; descKey: string; type: string }
export interface SettingsProps {
    query?: string; active: Tab; t(key: string): string; select(tab: Tab): void; search(value: string): void;
    themes: Theme[]; currentTheme: string; applyTheme(id: string): void; themeContainer?: HTMLElement;
}

function Icon({ name, size }: { name: string; size: number }) {
    return <svg className="config-svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><use href={'/static/img/settings-icons.svg#' + name} /></svg>;
}
export function SettingsThemes({ themes, currentTheme, applyTheme, t }: SettingsProps) {
    const [selected, setSelected] = useState(currentTheme);
    useEffect(() => {
        const update = (event: Event) => setSelected((event as CustomEvent<{ themeId: string }>).detail.themeId);
        window.addEventListener('themeChanged', update);
        return () => window.removeEventListener('themeChanged', update);
    }, []);
    return <div className="config-card" id="themeConfigCard">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}><h3><span className="config-h-icon"><Icon name="theme" size={18} /></span> <span>{t('theme_manager_title')}</span></h3></div>
        <p style={{ color: 'var(--text-muted)', fontSize: 12.5, marginBottom: 16 }}>{t('theme_manager_desc')}</p>
        <div className="theme-config-grid" id="themeConfigGrid">{themes.map(theme => {
            const active = theme.id === selected;
            const choose = () => { setSelected(theme.id); applyTheme(theme.id); };
            return <div key={theme.id} role="button" tabIndex={0} aria-pressed={active} className={'theme-card theme-card-' + theme.id + (active ? ' active' : '')}
                onClick={choose} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } }}>
                <div className="theme-card-header"><div className="theme-card-title"><span className="theme-card-icon"><EmojiIcon emoji={theme.icon}/></span><span>{t(theme.nameKey)}</span></div>
                    <div className={'theme-card-radio' + (active ? ' active' : '')}><span className="theme-card-radio-dot" /></div></div>
                <div className={'theme-card-ui-mockup theme-mockup-' + theme.id}><div className="theme-mockup-header"><div className="theme-mockup-dots">
                    {['var(--danger)','var(--warning)','var(--success)'].map(color => <span key={color} style={{ background: color }} />)}</div><span className="theme-mockup-badge">{theme.type.toUpperCase()}</span></div>
                    <div className="theme-mockup-body"><div className="theme-mockup-sidebar">{[0,1,2].map(i => <div key={i} className={'theme-mockup-nav-item' + (!i ? ' active' : '')} />)}</div>
                        <div className="theme-mockup-main"><div className="theme-mockup-card"><div className="theme-mockup-card-label">{t('settings_theme_sample_balance')}</div><div className="theme-mockup-card-val">8 592,36 €</div>
                            <div className="theme-mockup-card-sub"><span className="theme-mockup-pill">+287,50 €</span></div></div></div></div>
                </div><p className="theme-card-desc">{t(theme.descKey)}</p>
            </div>;
        })}</div>
    </div>;
}

export function SettingsHeader(props: SettingsProps) {
    const { active, t, select, search } = props;
    return <>
        <div className="view-header-bar config-header-bar" style={{ position: 'relative', top: 0, marginTop: 0, paddingTop: 0, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div className="view-header-title-group"><h2 className="view-header-title"><span className="config-h-icon"><Icon name="settings" size={22} /></span> <span>{t('nav_configuration')}</span></h2></div>
            <div className="config-search-box"><span className="config-search-icon"><Icon name="search" size={15} /></span><input type="text" id="configSearchInput" className="config-search-input" placeholder={t('config_search_placeholder')} value={props.query} onChange={e => search(e.currentTarget.value)} /></div>
        </div>
        <div className="config-tabs-bar" id="configTabsBar" role="tablist">{settingsTabs.map(tab => <button key={tab} type="button" role="tab" aria-selected={active === tab} className={'config-tab-btn' + (active === tab ? ' active' : '')} data-tab={tab} onClick={() => select(tab)}>
            <span className="config-tab-icon"><Icon name={tab} size={16} /></span><span>{t('config_tab_' + tab)}</span>
        </button>)}</div>
    </>;
}

export function SettingsControls(props: SettingsProps) {
    const themes = <SettingsThemes {...props}/>;
    return <><SettingsHeader {...props}/>{props.themeContainer ? createPortal(themes, props.themeContainer) : themes}</>;
}
