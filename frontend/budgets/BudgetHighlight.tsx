import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';

type BudgetTarget = {kind:'envelope'; id:number|null; name:string|null} | {kind:'period'; period:string|null; sub:string|null};
let request: ((target:BudgetTarget) => void) | undefined;

export function highlightBudget(id:number|null, name:string|null) {
    request?.({kind:'envelope', id, name});
}

export function highlightBudgetPeriod(period:string|null, sub:string|null) {
    request?.({kind:'period', period, sub});
}

function findTarget(host:HTMLElement, target:BudgetTarget) {
    if (target.kind === 'period') {
        const sub = target.sub && host.querySelector<HTMLElement>('[data-budget-period-sub="' + CSS.escape(target.sub) + '"]');
        return sub || (target.period && host.querySelector<HTMLElement>('[data-budget-period="' + CSS.escape(target.period) + '"]'));
    }
    const name = target.name?.toLowerCase();
    return Array.from(host.querySelectorAll<HTMLElement>('[data-budget-id]')).find(card =>
        (target.id !== null && card.dataset.budgetId === String(target.id)) ||
        (name && card.querySelector('strong')?.textContent.trim().toLowerCase().startsWith(name)));
}

export function BudgetHighlight({children}:{children:ReactNode}) {
    const host = useRef<HTMLDivElement>(null);
    const [target,setTarget] = useState<BudgetTarget|null>(null);
    useLayoutEffect(() => {
        request = setTarget;
        return () => { if (request === setTarget) request = undefined; };
    },[]);
    useLayoutEffect(() => {
        if (!target || !host.current) return;
        const element = findTarget(host.current, target);
        if (!element) return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        element.scrollIntoView({behavior:reduced ? 'instant' : 'smooth', block:'center'});
        const envelope = target.kind === 'envelope';
        const accent = getComputedStyle(element).getPropertyValue('--accent').trim() || 'currentColor';
        const active:Keyframe = {
            borderColor:accent,
            boxShadow:envelope ? '0 0 0 2px '+accent+', 0 0 24px rgba(var(--accent-rgb), 0.5)' : '0 0 0 3px '+accent+', 0 0 25px rgba(var(--accent-rgb), 0.45)',
            ...(envelope && !reduced ? {transform:'scale(1.02)'} : {})
        };
        const effect = element.animate([{}, {...active,offset:reduced ? 0 : 0.1}, {...active,offset:0.875}, {}],4000);
        return () => effect.cancel();
    },[target]);
    return <div ref={host} style={{display:'contents'}}>{children}</div>;
}
