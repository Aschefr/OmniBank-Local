import {signedAmount,type PendingOperation} from './pendingSummary';
import type {LinkTarget} from './LinkTargets';

export interface GhostLinkModel {
    ghost:PendingOperation;
    review?:{accountIndex:number;csvId:string;connectionId:number|string|null};
}
export interface GhostLinkValues {target:LinkTarget;description:string;amount:number;category:string|null;date:string}
export type Field='desc'|'amount'|'cat';
export type Source='db'|'online';
export type Sources=Record<Field,Source>;
export interface Draft {description:string;amount:string;category:string;date:string}

export async function ghostCategories(ghost:PendingOperation) {
    let names:string[]=[];
    try {
        const categories=window.app?.categoriesList?.length ? window.app.categoriesList : await API.get<typeof window.app.categoriesList>('/api/categories/');
        const types=signedAmount(ghost)<0 ? ['expense_var','expense_fixed'] : ['income'];
        names=(categories ?? []).filter(cat => !cat.is_closed && types.includes(cat.type)).map(cat => cat.name);
    } catch { /* Le formulaire reste utilisable sans le catalogue. */ }
    if (!names.length) names=Number(ghost.raw_amount ?? 0)<0 ? ['Alimentation','Loisirs','Transport','Logement','Autre'] : ['Salaire','Autre'];
    return [...new Set(names)].sort((a,b)=>a.localeCompare(b));
}
export async function findTargets(query:string,accountId:number|null|undefined,unreconciled:boolean) {
    const params=new URLSearchParams({limit:'40',order:'asc'});
    if (accountId) params.set('account_id',String(accountId));
    if (unreconciled) params.set('unreconciled_only','true');
    if (query.trim()) params.set('search',query.trim());
    const list=await API.get<LinkTarget[]>('/api/transactions/?'+params);
    return (list ?? []).slice().sort((a,b)=>(a.date_operation ?? '').localeCompare(b.date_operation ?? '') || a.id-b.id);
}
export const readTarget=(id:number)=>API.get<LinkTarget>('/api/transactions/'+id);
export function valuesFrom(ghost:PendingOperation,target:LinkTarget,sources:Sources) {
    const amount=sources.amount==='db' ? Number(target.amount) : Math.abs(Number(ghost.amount) || signedAmount(ghost) || 0);
    return {
        description:sources.desc==='db' ? target.description : ghost.description || ghost.raw_description || '',
        amount:amount ? amount.toFixed(2) : '',
        category:(sources.cat==='db' ? target.category ?? '' : ghost.category ?? '').trim(),
    };
}
