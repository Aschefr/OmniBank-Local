import type {ComponentProps} from 'react';
import type {ReviewRow} from './ReviewRow';
import type {ReviewAccountTabs,ReviewSummary} from './ReviewSummary';
import type {ReviewOperation} from './review';

interface StatementStats {total:number; reconciled:number; committed:number; pending:number}
export interface StatementReviewState {
    open:boolean; statement:boolean; csv:boolean; scores:boolean; filter:string;
    pendingCount:number; statementCount:number; date:string; stats:StatementStats|null;
    descriptions:string[]; accounts:{id:number;name:string}[]; accountId:string; warnings:string[];
    suspicious:string; master:'none'|'all'|'some'; filterCounts:Record<string,number>;
    tabs:ComponentProps<typeof ReviewAccountTabs>|null;
    summary:ComponentProps<typeof ReviewSummary>|null;
    table:{rows:ReviewOperation[];props:Omit<ComponentProps<typeof ReviewRow>,'tx'>;empty?:{text:string;columns:number}}|null;
    aiBanner:{text:string;complete:boolean}|null; aiBusy:boolean;
}

const initial:StatementReviewState = {
    open:false,statement:false,csv:false,scores:false,filter:'pending',pendingCount:0,statementCount:0,
    date:'',stats:null,descriptions:[],accounts:[],accountId:'',warnings:[],suspicious:'',
    master:'all',filterCounts:{},tabs:null,summary:null,table:null,aiBanner:null,aiBusy:false,
};
let current=initial;
const subscribers=new Set<()=>void>();

export const statementReviewState = {
    read:()=>current,
    subscribe(listener:()=>void) {
        subscribers.add(listener);
        return ()=>{subscribers.delete(listener);};
    },
    update(values:Partial<StatementReviewState>) {
        current={...current,...values};
        subscribers.forEach(listener=>listener());
    },
    reset() {
        current=initial;
        subscribers.forEach(listener=>listener());
    },
};
