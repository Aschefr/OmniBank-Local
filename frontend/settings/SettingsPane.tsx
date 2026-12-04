import {Children, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {permissiveMatch} from '../common/format';

interface Props {
    tab: string;
    active: string;
    query: string;
    children: ReactNode;
}

export function SettingsPane({tab, active, query, children}: Props) {
    const pane = useRef<HTMLDivElement>(null);
    const [matches,setMatches] = useState<boolean[]>([]);
    const term = query.trim();
    useLayoutEffect(() => {
        const root = pane.current;
        if (!root || !term) return;
        const groups = root.children;
        function readCards() {
            const next = Array.from(groups, group => {
                const card = group.querySelector<HTMLElement>('.config-card');
                if (!card || card.hidden || card.style.display === 'none') return false;
                return permissiveMatch(card.innerText || card.textContent, term);
            });
            setMatches(previous => previous.length === next.length && previous.every((value,i) => value === next[i]) ? previous : next);
        }
        readCards();
        // Some panel text arrives after navigation or a language change.
        const observer = new MutationObserver(readCards);
        observer.observe(root, {childList:true,characterData:true,subtree:true});
        return () => observer.disconnect();
    }, [term, children]);
    const visible = term ? matches.some(Boolean) : active === tab;
    return <div ref={pane} className="config-tab-pane" id={'configPane_'+tab} style={{display:visible ? undefined : 'none'}}>
        {Children.map(children, (child,index) => <div style={{display: !term || matches[index] ? 'contents' : 'none'}}>{child}</div>)}
    </div>;
}
