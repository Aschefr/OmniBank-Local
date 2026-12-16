import {routePresentation,useNavigationView} from './NavigationPresentation';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

export const routes = [
    {view:'overview', icon:'gauge', key:'nav_cockpit', label:'Cockpit'},
    {view:'dashboard', icon:'notebook', key:'nav_dashboard', label:'Journal'},
    {view:'all_operations', icon:'list-magnifying-glass', key:'nav_history', label:'Historique'},
    {view:'analytics', icon:'chart-pie-slice', key:'nav_analytics', label:'Synthèse'},
    {view:'budgets', icon:'target', key:'nav_budgets', label:'Budgets'},
    {view:'simulator', icon:'sliders-horizontal', key:'nav_simulator', label:'Simulateur'},
    {view:'chat', icon:'chats-circle', key:'nav_chat', label:'Chat IA'},
    {view:'recurrences', icon:'repeat', key:'nav_recurrences', label:'Récurrences'},
    {view:'categories', icon:'tag', key:'nav_categories', label:'Catégories'},
    {view:'accounts', icon:'bank', key:'nav_accounts', label:'Comptes'},
    {view:'autopilot', icon:'steering-wheel', key:'nav_autopilot', label:'Auto-Pilote'},
    {view:'history', icon:'clock-counter-clockwise', key:'nav_history_actions', label:'Actions'},
    {view:'config', icon:'gear-six', key:'nav_configuration', label:'Configuration'},
];
type Route = typeof routes[number];
type Navigate = (view:string) => void;

function RouteLabel({route, iconId}: {route:Route; iconId?:string}) {
    const {alert,tooltip}=routePresentation(route.view,useNavigationView());
    return <><svg className="nav-ico" id={iconId} aria-hidden="true" {...(tooltip && {title:tooltip})}
        style={alert ? {color:'var(--warning)',filter:'drop-shadow(0 0 3px color-mix(in srgb, var(--warning) 60%, transparent))'} : undefined}>
        {tooltip && <title>{tooltip}</title>}
        <use href={'#ni-'+route.icon}/></svg>
        <span data-i18n={route.key}>{window.i18n?.t(route.key) || route.label}</span></>;
}

export function MobileRouteTab({view,navigate}:{view:string;navigate:Navigate}) {
    const model=useNavigationView();
    const route=routes.find(item=>item.view===view)!;
    const {active,hidden,buttonTitle}=routePresentation(view,model);
    return <button type="button" className={'nav-btn tabbar-btn'+(active?' active':'')+(hidden?' is-hidden':'')}
        style={hidden?{display:'none'}:undefined} data-view={view} title={buttonTitle} onClick={()=>navigate(view)}>
        <span className="tabbar-pill"><svg className="nav-ico" aria-hidden="true"><use href={'#ni-'+route.icon}/></svg></span>
        <span data-i18n={route.key}>{window.i18n?.t(route.key) || route.label}</span>
    </button>;
}

export function RouteButtons({navigate, mobile = false, overflow = []}: {navigate:Navigate; mobile?:boolean; overflow?:string[]}) {
    const model=useNavigationView();
    const selected=useRef<HTMLButtonElement>(null);
    useLayoutEffect(()=>{
        if (!mobile) selected.current?.scrollIntoView({behavior:'smooth',block:'nearest',inline:'nearest'});
    },[model.active,mobile]);
    return <>{routes.map(route => {
        const pilot = route.view === 'autopilot';
        const {active,hidden,buttonTitle}=routePresentation(route.view,model);
        const label = <RouteLabel route={route} iconId={pilot ? (mobile ? 'autopilotMobileNavIcon' : 'autopilotNavIcon') : undefined}/>;
        return <button key={route.view} data-view={route.view} ref={active?selected:undefined} title={buttonTitle}
            className={'nav-btn'+(active?' active':'')+(hidden?' is-hidden':'')+(overflow.includes(route.view)?' nav-overflowed':'')}
            style={{...(mobile && {textAlign:'left' as const,...(pilot && {display:'flex',justifyContent:'space-between',alignItems:'center'})}),...(hidden && {display:'none'})}}
            onClick={() => navigate(route.view)}>
            {mobile && pilot ? <span style={{display:'flex', alignItems:'center', gap:10}}>{label}</span> : label}
        </button>;
    })}</>;
}

export function DesktopNavigation({navigate}: {navigate:Navigate}) {
    const nav = useRef<HTMLElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState<{top:number; right:number} | null>(null);
    const [overflow, setOverflow] = useState<string[]>([]);
    useLayoutEffect(() => {
        const bar = nav.current!, more = trigger.current!;
        let frame = 0;
        let disposed = false;
        function measure() {
            frame = 0;
            if (bar.offsetParent === null) { setPosition(null); return; }
            const items = [...bar.querySelectorAll<HTMLButtonElement>('button[data-view]')];
            // Measure the actual flex layout, including translated labels and font metrics.
            const previous = items.filter(item => item.classList.contains('nav-overflowed'));
            const previousMore = more.hidden;
            const focused = document.activeElement;
            previous.forEach(item => item.classList.remove('nav-overflowed'));
            more.hidden = true;
            const tooWide = () => bar.scrollWidth > bar.clientWidth + 1;
            if (tooWide()) {
                more.hidden = false;
                for (const item of [...items].reverse()) {
                    if (!tooWide()) break;
                    if (item.style.display !== 'none' && !item.classList.contains('active')) item.classList.add('nav-overflowed');
                }
            }
            const hidden = items.filter(item => item.classList.contains('nav-overflowed')).map(item => item.dataset.view!);
            const rect = more.getBoundingClientRect();
            items.forEach(item => item.classList.toggle('nav-overflowed',previous.includes(item)));
            more.hidden = previousMore;
            if (focused instanceof HTMLElement && focused !== document.activeElement && bar.contains(focused) && focused.offsetParent) {
                focused.focus({preventScroll:true});
            }
            mutations.takeRecords();
            setOverflow(previous => previous.join() === hidden.join() ? previous : hidden);
            if (!hidden.length) setPosition(null);
            else {
                const right = Math.max(8, window.innerWidth - rect.right);
                setPosition(old => old && (old.top !== rect.bottom+6 || old.right !== right) ? {top:rect.bottom+6,right} : old);
            }
        }
        function schedule() { if (!disposed && !frame) frame = requestAnimationFrame(measure); }
        const mutations = new MutationObserver(schedule);
        mutations.observe(bar,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style']});
        const resize = new ResizeObserver(schedule);
        resize.observe(bar);
        if (bar.parentElement) resize.observe(bar.parentElement);
        window.addEventListener('resize', schedule);
        void document.fonts.ready.then(schedule);
        function wheel(event:WheelEvent) {
            if (event.deltaY && bar.scrollWidth > bar.clientWidth) { event.preventDefault(); bar.scrollLeft += event.deltaY; }
        }
        bar.addEventListener('wheel',wheel,{passive:false});
        measure();
        return () => {
            disposed = true;
            cancelAnimationFrame(frame);
            mutations.disconnect();
            resize.disconnect();
            window.removeEventListener('resize',schedule);
            bar.removeEventListener('wheel',wheel);
        };
    }, []);
    useEffect(() => {
        if (!position) return;
        const dismiss = (event:MouseEvent) => {
            if (event.target instanceof Node && !menu.current?.contains(event.target) && !trigger.current?.contains(event.target)) setPosition(null);
        };
        const escape = (event:KeyboardEvent) => { if (event.key === 'Escape') {setPosition(null); trigger.current?.focus();} };
        document.addEventListener('click',dismiss);
        window.addEventListener('keydown',escape);
        return () => { document.removeEventListener('click',dismiss); window.removeEventListener('keydown',escape); };
    }, [position]);
    return <nav ref={nav} className="main-nav">
        <RouteButtons navigate={navigate} overflow={overflow}/>
        <button ref={trigger} type="button" className="nav-btn nav-more-btn" hidden={!overflow.length}
            aria-haspopup="true" aria-expanded={!!position} onClick={() => {
                const rect = trigger.current!.getBoundingClientRect();
                setPosition(position ? null : {top:rect.bottom+6, right:Math.max(8,window.innerWidth-rect.right)});
            }}>
            <svg className="nav-ico" aria-hidden="true"><use href="#ni-dots-three-circle"/></svg>
            <span><span data-i18n="nav_more">{window.i18n?.t('nav_more') || 'Plus'}</span> ▾</span>
        </button>
        {createPortal(<div ref={menu} className="nav-more-menu" hidden={!position} style={position ?? undefined}>
            {position && routes.filter(route => overflow.includes(route.view)).map(route =>
                <button type="button" className="nav-more-item" key={route.view} onClick={() => {setPosition(null); navigate(route.view);}}>
                    <RouteLabel route={route}/>
                </button>)}
        </div>,document.body)}
    </nav>;
}

// Menu latéral (écrans larges) : écrans principaux, outils, puis Configuration en bas. Le profil se range sous ce menu
// (le sélecteur de profil de l'en-tête y est posé par la feuille de style).
const mainViews = ['overview', 'dashboard', 'autopilot', 'budgets', 'analytics', 'accounts'];
/** Groupe « Outils » du menu, repris tel quel par la page « Plus » du téléphone */
export const toolViews = ['recurrences', 'all_operations', 'simulator', 'chat', 'categories', 'history'];

function SideLink({view, navigate}:{view:string; navigate:Navigate}) {
    const model = useNavigationView();
    const route = routes.find(item => item.view === view)!;
    const {active, hidden, alert, buttonTitle} = routePresentation(view, model);
    if (hidden) return null;
    const count = view === 'autopilot' ? model.reviewCount : 0;
    return <button type="button" data-view={view} title={buttonTitle} aria-current={active ? 'page' : undefined}
        className={'nav-btn sx-side-link' + (active ? ' active' : '')} onClick={() => navigate(view)}>
        <svg className="nav-ico" aria-hidden="true"><use href={'#ni-' + route.icon}/></svg>
        <span className="sx-side-label" data-i18n={route.key}>{window.i18n?.t(route.key) || route.label}</span>
        {count > 0 && <span className={'sx-side-badge' + (alert ? ' is-new' : '')}>{count}</span>}
    </button>;
}

export function SideNavigation({navigate, showChangelog}:{navigate:Navigate; showChangelog():void}) {
    const [version, setVersion] = useState<string>((window.app as {_appVersion?:string} | undefined)?._appVersion || '');
    useEffect(() => {
        const update = (event:Event) => setVersion(String((event as CustomEvent).detail || ''));
        window.addEventListener('sx-app-version', update);
        return () => window.removeEventListener('sx-app-version', update);
    }, []);
    return <aside className="sx-side" aria-label={window.i18n?.t('nav_menu_label') || 'Menu'}>
        <div className="sx-side-brand">
            <button type="button" className="sx-side-home" onClick={() => navigate('overview')}>
                <img src="/static/img/logo-coin.svg" alt="" width="30" height="30"/>
                <span>Sesterix</span>
            </button>
            {version && <button type="button" className="sx-side-version" onClick={showChangelog}
                title={window.i18n?.t('changelog_title') || 'Nouveautés'}>v{version}</button>}
        </div>
        <nav className="sx-side-nav">
            {mainViews.map(view => <SideLink key={view} view={view} navigate={navigate}/>)}
            <div className="sx-side-group" data-i18n="nav_group_tools">{window.i18n?.t('nav_group_tools') || 'Outils'}</div>
            {toolViews.map(view => <SideLink key={view} view={view} navigate={navigate}/>)}
        </nav>
        <div className="sx-side-foot">
            <SideLink view="config" navigate={navigate}/>
            <div className="sx-side-profile-slot"/>
        </div>
    </aside>;
}
