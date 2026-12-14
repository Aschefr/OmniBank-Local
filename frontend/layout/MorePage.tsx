import {Fragment, useSyncExternalStore} from 'react';
import {LineIcon} from './LineIcon';
import {routes, toolViews} from './DesktopNavigation';
import {routePresentation, useNavigationView} from './NavigationPresentation';
import {sessionHeader} from '../settings/sessionHeaderRequests';
import {profileColor} from '../settings/profileColor';
import type {DisplayPreferences} from './displayPreferences';

interface Theme {id:string; nameKey:string}
interface Language {code:string; flag?:string; label:string}
interface Props {
    navigate(view:string):void;
    close():void;
    t(key:string):string;
    themes:Theme[]; theme:string; chooseTheme(id:string):void;
    languages:Language[]; language:string; chooseLanguage(code:string):void;
    preferences:DisplayPreferences;
    openServer():void;
}
// Écrans hors du menu du bas, en grille : les pages principales de l'ordinateur, puis ses outils dans le même ordre
const pages = ['budgets', 'analytics', 'accounts'];

function label(t:Props['t'], key:string, fallback:string) {
    const value = t(key);
    return value && value !== key ? value : fallback;
}

/** Page « Plus » du téléphone : profil actif et autres profils, outils, réglages rapides. */
export function MorePage(props:Props) {
    const {navigate, close, t, preferences} = props;
    const model = useNavigationView();
    const {profile} = useSyncExternalStore(sessionHeader.subscribe, sessionHeader.snapshot);
    const {privacy, compact} = useSyncExternalStore(preferences.subscribe, preferences.snapshot);
    const active = profile ? profile.profiles.find(p => p.id === profile.activeId) ?? profile.profiles[0] : undefined;
    const others = profile ? profile.profiles.filter(p => p !== active) : [];
    const then = (action:() => void) => () => { close(); action(); };
    return <div className="sx-more">
        <h2 className="sx-more-title">{label(t, 'nav_more', 'Plus')}</h2>
        {profile && active && <section className="sx-more-profile">
            <div className="sx-more-card sx-more-me">
                <span className="sx-more-avatar" style={{background:profileColor(active.color)}} aria-hidden="true">{active.icon && active.icon !== '👤' ? active.icon : (active.name || '?').slice(0, 1).toUpperCase()}</span>
                <span className="sx-more-me-text"><strong>{active.name}</strong>
                    <span>{label(t, 'sx_more_profile_active', 'Profil actif')}</span></span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={then(profile.edit)}>
                    <LineIcon name="pencil-simple" size={15} /> <span>{label(t, 'sx_more_edit', 'Modifier')}</span></button>
            </div>
            <div className="sx-more-chips">
                {others.map(p => <button key={p.id} type="button" className="sx-more-chip" onClick={then(() => profile.select(p))}>
                    <span className="sx-more-dot" style={{background:profileColor(p.color)}} aria-hidden="true" />{p.name}
                    {p.has_pin && <LineIcon name="lock-simple" size={13} />}</button>)}
                <button type="button" className="sx-more-chip is-add" onClick={then(profile.create)}>
                    <LineIcon name="plus" size={13} /> {label(t, 'sx_more_new_profile', 'Nouveau')}</button>
                {active.has_pin && <button type="button" className="sx-more-chip is-add" onClick={then(profile.lock)}>
                    <LineIcon name="lock-simple" size={13} /> {label(t, 'profiles_lock_session', 'Verrouiller la session')}</button>}
            </div>
        </section>}

        {([['nav_group_pages', 'Pages', pages], ['nav_group_tools', 'Outils', toolViews]] as const).map(([key, fallback, views]) => <Fragment key={key}>
        <h3 className="sx-more-heading">{label(t, key, fallback)}</h3>
        <div className="sx-more-card sx-more-tools">
            {views.map(view => {
                const route = routes.find(r => r.view === view);
                const {active:current, hidden} = routePresentation(view, model);
                if (!route || hidden) return null;
                return <button key={view} type="button" data-view={view} className={'sx-more-tool' + (current ? ' active' : '')} onClick={() => navigate(view)}>
                    <span className="sx-more-tool-ico"><svg className="nav-ico" aria-hidden="true"><use href={'#ni-' + route.icon} /></svg></span>
                    <span>{label(t, route.key, route.label)}</span></button>;
            })}
        </div></Fragment>)}

        <h3 className="sx-more-heading">{label(t, 'sx_more_settings', 'Réglages')}</h3>
        <div className="sx-more-card sx-more-list">
            <div className="sx-more-row sx-more-row-seg">
                <span className="sx-more-row-ico"><LineIcon name="palette" size={18} /></span>
                <span className="sx-more-row-label">{label(t, 'sx_more_appearance', 'Apparence')}</span>
                <span className="sx-more-seg" role="group">
                    {props.themes.map(theme => <button key={theme.id} type="button" aria-pressed={props.theme === theme.id}
                        onClick={() => props.chooseTheme(theme.id)}>{label(t, theme.nameKey, theme.id)}</button>)}
                </span>
            </div>
            <label className="sx-more-row">
                <span className="sx-more-row-ico"><LineIcon name={privacy ? 'eye-slash' : 'eye'} size={18} /></span>
                <span className="sx-more-row-label">{label(t, 'tooltip_hide_amounts', 'Masquer les montants')}</span>
                <input type="checkbox" className="sx-switch" checked={privacy} onChange={() => preferences.toggle('privacy')} />
            </label>
            <label className="sx-more-row">
                <span className="sx-more-row-ico"><LineIcon name="list" size={18} /></span>
                <span className="sx-more-row-label">{label(t, 'tooltip_compact_mode', 'Affichage compact')}</span>
                <input type="checkbox" className="sx-switch" checked={compact} onChange={() => preferences.toggle('compact')} />
            </label>
            <label className="sx-more-row">
                <span className="sx-more-row-ico"><LineIcon name="globe" size={18} /></span>
                <span className="sx-more-row-label">{label(t, 'mobile_select_language', 'Langue')}</span>
                <select className="sx-more-select" value={props.language} onChange={e => props.chooseLanguage(e.target.value)}>
                    {props.languages.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
                </select>
            </label>
            <button type="button" className="sx-more-row" onClick={then(props.openServer)}>
                <span className="sx-more-row-ico"><LineIcon name="link" size={18} /></span>
                <span className="sx-more-row-label">{label(t, 'mobile_action_server', 'Serveur')}</span>
                <LineIcon name="caret-right" size={15} className="sx-more-caret" />
            </button>
            <button type="button" className={'sx-more-row' + (routePresentation('config', model).active ? ' active' : '')} onClick={() => navigate('config')}>
                <span className="sx-more-row-ico"><LineIcon name="gear-six" size={18} /></span>
                <span className="sx-more-row-label">{label(t, 'nav_configuration', 'Configuration')}</span>
                <LineIcon name="caret-right" size={15} className="sx-more-caret" />
            </button>
        </div>
    </div>;
}
