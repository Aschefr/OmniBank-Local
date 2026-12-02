import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

const routes = [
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

function RouteLabel({route, iconId, overflow}: {route:Route; iconId?:string; overflow?:HTMLElement}) {
    const svg = overflow?.querySelector('svg');
    return <><svg className="nav-ico" id={iconId} aria-hidden="true"
        style={svg ? {color:svg.style.color, filter:svg.style.filter} : undefined}>
        {svg?.getAttribute('title') && <title>{svg.getAttribute('title')}</title>}
        <use href={'#ni-'+route.icon}/></svg>
        <span data-i18n={route.key}>{window.i18n?.t(route.key) || route.label}</span></>;
}

export function RouteButtons({navigate, mobile = false}: {navigate:Navigate; mobile?:boolean}) {
    return <>{routes.map(route => {
        const pilot = route.view === 'autopilot';
        const label = <RouteLabel route={route} iconId={pilot ? (mobile ? 'autopilotMobileNavIcon' : 'autopilotNavIcon') : undefined}/>;
        return <button key={route.view} data-view={route.view} className={'nav-btn'+(route.view === 'dashboard' ? ' active' : '')}
            style={mobile ? {textAlign:'left', ...(pilot && {display:'flex', justifyContent:'space-between', alignItems:'center'})} : undefined}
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
            items.forEach(item => item.classList.remove('nav-overflowed'));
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
            more.hidden = !hidden.length;
            mutations.takeRecords();
            setOverflow(previous => previous.join() === hidden.join() ? previous : hidden);
            if (!hidden.length) setPosition(null);
            else {
                const rect = more.getBoundingClientRect();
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
        <RouteButtons navigate={navigate}/>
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
                    <RouteLabel route={route} overflow={nav.current?.querySelector<HTMLElement>('[data-view="'+route.view+'"]') ?? undefined}/>
                </button>)}
        </div>,document.body)}
    </nav>;
}
