import type {ReviewOperation} from './review';
import type {ReviewLabels} from './ReviewBadges';

// Filtres de la revue : [suffixe d'id, clé, libellé, icône, mode où il s'affiche]
export const reviewFilters = [
    ['Pending','pending','bank_sync_filter_pending','lightning','pending'],
    ['All','all','bank_sync_filter_all','','both'],
    ['AutoReconciled','auto_reconciled','bank_sync_filter_auto_reconciled','robot','statement'],
    ['AutoCommitted','auto_committed','bank_sync_filter_auto_committed','robot','statement'],
    ['Add','add','bank_sync_filter_add','','pending'],
    ['Reconcile','reconcile','bank_sync_filter_reconcile','','pending'],
    ['Coming','coming','bank_sync_filter_coming','hourglass','pending'],
    ['AlreadyInDb','already_in_db','bank_sync_filter_already_in_db','check-circle','statement'],
    ['Ignored','ignored','bank_sync_status_already_processed_short','','pending'],
] as const;

export function filterVisible(key:string, mode:string, statement:boolean, csv:boolean, counts:Record<string,number>) {
    return (mode==='both' || (mode==='statement')===statement) && (key!=='coming' || !!counts.coming) && !(key==='coming' && csv);
}

export type PhoneTone = 'plain' | 'wait' | 'auto' | 'link' | 'muted';
export interface PhoneStatus {tone:PhoneTone; icon?:string; label:string}

/** État d'une ligne en un mot, pour le téléphone (l'ordinateur garde son badge détaillé). */
export function phoneStatus(tx:ReviewOperation, statement:boolean, labels:ReviewLabels):PhoneStatus {
    const t=(key:string)=>labels.t(key);
    const rec=tx.is_reconciled, already=tx.already_reconciled;
    if (statement) {
        if (tx.audit_needs_review || tx.audit_status==='pending_review') return {tone:'wait',icon:'lightning',label:t('review_st_check')};
        if (tx.audit_status==='auto_reconciled') return {tone:'auto',icon:'steering-wheel',label:t('review_st_matched')};
        if (tx.audit_status==='auto_committed') return {tone:'auto',icon:'steering-wheel',label:t('review_st_added')};
    }
    if (tx.is_dismissed || tx.is_auto_dismissed || tx._excluded || (statement && (tx.audit_status==='dismissed' || tx.audit_status==='auto_dismissed')))
        return {tone:'muted',icon:'eye-slash',label:t('review_st_ignored')};
    if (tx.is_coming) return {tone:'wait',icon:'hourglass',label:t('review_st_waiting')};
    if (rec && already) return {tone:'muted',icon:'check-plain',label:t('review_st_checked')};
    if (statement && tx.audit_status==='already_reconciled') return {tone:'muted',icon:'check-plain',label:t('review_st_checked')};
    if (rec) return {tone:'link',icon:'link',label:t(statement ? 'review_st_matched' : 'review_st_reconcile')};
    return {tone:'plain',label:t('review_st_new')};
}

export function signedAmount(tx:ReviewOperation) {
    const debit=Number(tx.raw_amount)<0;
    const amount=typeof tx.amount==='number' && !Number.isNaN(tx.amount) ? tx.amount : Math.abs(parseFloat(String(tx.raw_amount)) || 0);
    return {debit, amount:Math.abs(amount)};
}

/** Regroupe les lignes (déjà triées, plus récentes d'abord) par jour d'opération. */
export function byDay(rows:ReviewOperation[]) {
    const days:{date:string;rows:ReviewOperation[];total:number}[]=[];
    for (const tx of rows) {
        let day=days.at(-1);
        if (!day || day.date!==tx.date_operation) days.push(day={date:tx.date_operation,rows:[],total:0});
        day.rows.push(tx);
        const {debit,amount}=signedAmount(tx);
        day.total+=debit ? -amount : amount;
    }
    return days;
}

export function dayTitle(date:string, lang:string) {
    const value=new Date(date+'T00:00:00');
    if (!Number.isFinite(value.getTime())) return date;
    const text=value.toLocaleDateString(lang || undefined,{weekday:'long',day:'numeric',month:'long'});
    return text.charAt(0).toUpperCase()+text.slice(1);
}
