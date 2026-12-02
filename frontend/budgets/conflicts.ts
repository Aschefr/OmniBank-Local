import type {Envelope} from './render';

export function categoryConflicts(budgets: Envelope[], { id = 0, period, start, end, accounts = [] }: {id?:number; period:string; start?:string;end?:string; accounts?:number[]}) {
    const win = (p:string | undefined, s?:string, e?:string) => (p === 'custom' && s && e) ? [s, e] : ['0000-01-01', '9999-12-31'];
    const [s1, e1] = win(period, start, end);
    const acc1 = new Set(accounts);
    const map:Record<string,string[]> = {};
    for (const b of budgets) {
        if (b.id === id || b.is_closed || b.is_project || (b.envelope_type || 'spending') !== 'spending') continue;
        const [s2, e2] = win(b.period, b.start_date, b.end_date);
        if (s1 > e2 || s2 > e1) continue;
        const acc2 = new Set(b.account_ids || []);
        if (acc1.size && acc2.size && ![...acc1].some(a => acc2.has(a))) continue;
        for (const c of (b.categories || [])) (map[c] = map[c] || []).push(b.name);
    }
    return map;
}
