import type {Meta,StoryObj} from '@storybook/react-vite';
import {useRef,useState} from 'react';
import {expect,waitFor} from 'storybook/test';
import {SeenBadge,sinceText,useSeenFigure} from './seenFigure';

const money=(amount:number)=>amount.toFixed(2)+' €';
function Figure({id,start}:{id:string;start:number}) {
    const [value,setValue]=useState(start);
    const ref=useRef<HTMLDivElement>(null);
    const seen=useSeenFigure(id,value,ref);
    return <div>
        <div className="label">Reste à vivre<SeenBadge figure={seen} value={value} money={money}/></div>
        <div ref={ref} className="amount">{seen.shown===null ? '' : seen.shown.toFixed(2)}</div>
        <button type="button" onClick={()=>setValue(v=>Math.round((v-30)*100)/100)}>Dépense de 30 €</button>
        <button type="button" onClick={()=>setValue(v=>Math.round((v-0.4)*100)/100)}>Dépense de 0,40 €</button>
    </div>;
}
// Mémoire du profil en mémoire vive : chaque histoire part d'un état connu
function memory(seen:Record<string,[number,number]>) {
    const store=new Map<string,string>([['seen_figures',JSON.stringify(seen)]]);
    const previous=window.ProfileStorage;
    window.ProfileStorage={get:key=>store.get(key) ?? null,set:(key,value)=>void store.set(key,String(value)),remove:key=>void store.delete(key)};
    return {read:()=>JSON.parse(store.get('seen_figures') || '{}') as Record<string,[number,number]>,restore:()=>{window.ProfileStorage=previous;}};
}
let mem:ReturnType<typeof memory>;

export default {title:'Commun/Dernier chiffre vu',component:Figure} satisfies Meta<typeof Figure>;

export const FirstTimeNoBadge:StoryObj<typeof Figure> = {
    args:{id:'cockpit:rav:all:2026-12-01',start:1268.15},
    beforeEach:()=>{mem=memory({}); return mem.restore;},
    play:async({canvasElement})=>{
        await waitFor(()=>expect(mem.read()['cockpit:rav:all:2026-12-01']?.[0]).toBe(1268.15));
        await expect(canvasElement.querySelector('.amount')!.textContent).toBe('1268.15');
        await expect(canvasElement.querySelector('.sx-seen-badge')).toBeNull();
    }
};

export const ChangedSinceLastSeen:StoryObj<typeof Figure> = {
    args:{id:'cockpit:rav:all:2026-12-01',start:1268.15},
    beforeEach:()=>{mem=memory({'cockpit:rav:all:2026-12-01':[1312.40,Date.now()-3600000]}); return mem.restore;},
    play:async({canvasElement,userEvent})=>{
        const amount=canvasElement.querySelector('.amount')!;
        // Le chiffre glisse depuis l'ancienne valeur, puis s'arrête sur la nouvelle
        await waitFor(()=>expect(amount.textContent).toBe('1268.15'),{timeout:3000});
        const badge=canvasElement.querySelector<HTMLElement>('.sx-seen-badge')!;
        await expect(badge.textContent).toContain('44.25 €');
        await expect(badge.textContent).toContain('↓');
        await expect(badge.getAttribute('aria-label')).toContain('44.25 €');
        await expect(mem.read()['cockpit:rav:all:2026-12-01'][0]).toBe(1268.15);
        // Un changement à l'écran s'ajoute à l'écart déjà affiché
        await userEvent.click(canvasElement.querySelector('button')!);
        await waitFor(()=>expect(amount.textContent).toBe('1238.15'),{timeout:3000});
        await expect(canvasElement.querySelector('.sx-seen-badge')!.textContent).toContain('74.25 €');
        await expect(mem.read()['cockpit:rav:all:2026-12-01'][0]).toBe(1238.15);
    }
};

export const SmallChangeIgnored:StoryObj<typeof Figure> = {
    args:{id:'budget:env:7:2026-12-01~2026-12-31',start:200},
    beforeEach:()=>{mem=memory({'budget:env:7:2026-12-01~2026-12-31':[200.6,Date.now()-60000]}); return mem.restore;},
    play:async({canvasElement,userEvent})=>{
        await waitFor(()=>expect(mem.read()['budget:env:7:2026-12-01~2026-12-31'][0]).toBe(200));
        await expect(canvasElement.querySelector('.amount')!.textContent).toBe('200.00');
        await userEvent.click(canvasElement.querySelectorAll('button')[1]);
        await expect(canvasElement.querySelector('.amount')!.textContent).toBe('199.60');
        await expect(canvasElement.querySelector('.sx-seen-badge')).toBeNull();
    }
};

export const NewPeriodStartsClean:StoryObj<typeof Figure> = {
    args:{id:'cockpit:rav:all:2026-12-28',start:1980},
    beforeEach:()=>{mem=memory({'cockpit:rav:all:2026-11-28':[35.2,Date.now()-86400000]}); return mem.restore;},
    play:async({canvasElement})=>{
        await waitFor(()=>expect(mem.read()['cockpit:rav:all:2026-12-28']?.[0]).toBe(1980));
        await expect(canvasElement.querySelector('.amount')!.textContent).toBe('1980.00');
        await expect(canvasElement.querySelector('.sx-seen-badge')).toBeNull();
    }
};

export const SinceWording:StoryObj<typeof Figure> = {
    args:{id:'x',start:1},
    beforeEach:()=>{mem=memory({}); return mem.restore;},
    play:async()=>{
        const now=new Date(2026,11,16,9,30);
        await expect(sinceText(new Date(2026,11,16,7,5).getTime(),now)).toMatch(/^depuis \S+/);
        await expect(sinceText(new Date(2026,11,15,21,14).getTime(),now)).toMatch(/^depuis hier /);
        await expect(sinceText(new Date(2026,11,12,21,14).getTime(),now)).toMatch(/^depuis le 12/);
    }
};
