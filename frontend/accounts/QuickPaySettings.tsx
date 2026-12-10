import {translateUi} from '../locale/translateUi';
import {createRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
import {CommittedInput} from '../common/CommittedInput';

export interface PayDraft {type:string; day:string; second:string; category:string; threshold:string}
export interface QuickPayModel {org:boolean; bimonthly:boolean; categories:string[]; fields:PayDraft}
export const quickPay = createRef<{update(model:QuickPayModel):void}>();
import type {Category} from '../categories/types';
const defaults:QuickPayModel = {org:false,bimonthly:false,categories:[],fields:{type:'monthly',day:'',second:'',category:'',threshold:'30'}};

/** Charge le jour de paie, la catégorie et le seuil dans la carte de Réglages, si elle est affichée. */
export async function loadQuickPay(config?:Record<string,unknown>) {
    if (!quickPay.current) return;
    const configs = config || await API.get<Record<string,unknown>>('/api/config/');
    const bimonthly = String(configs.enable_bimonthly) === 'true';
    let categories:string[] = [];
    try {
        categories = (await API.get<Category[]>('/api/categories/')).filter(c => c.type === 'income').map(c => c.name);
    } catch (e) {
        console.error("Échec du chargement des catégories de paie", e);
    }
    quickPay.current?.update({
        org:String(configs.enable_org_mode) === 'true', bimonthly, categories, fields:{
            type:bimonthly ? String(configs.base_pay_type || 'monthly') : 'monthly',
            day:String(configs.base_pay_day ?? ''), second:String(configs.base_pay_day_2 ?? ''),
            category:String(configs.pay_category ?? ''), threshold:String(configs.pay_threshold_percent ?? '30'),
        },
    });
}

export function QuickPaySettings({save,t,load}: {save(values:PayDraft):Promise<void>; t(key:string):string; load?():void}) {
    const [model,setModel] = useState(defaults);
    const [draft,setDraft] = useState(defaults.fields);
    const pending = useRef(0);
    const dirty = useRef(new Set<keyof PayDraft>());
    const queue = useRef(Promise.resolve());
    useImperativeHandle(quickPay, () => ({update(next) {
        setModel(next);
        if (pending.current) return;
        setDraft(previous => {
            const fields = {...next.fields};
            for (const key of dirty.current) fields[key]=previous[key];
            return fields;
        });
    }}), []);
    useEffect(() => { load?.(); }, []);
    const double = model.bimonthly && draft.type === 'bimonthly';
    function change(key:keyof PayDraft, value:string, commit=false) {
        const next = {...draft,[key]:value};
        setDraft(next);
        if (!commit) { dirty.current.add(key); return; }
        dirty.current.delete(key);
        pending.current++;
        const values = {...next, second:model.bimonthly && next.type === 'bimonthly' ? next.second : ''};
        queue.current = queue.current.then(() => save(values)).finally(() => {pending.current--;});
    }
    return <div className="config-card" id="configPayCard" style={{display:model.org ? 'none' : undefined}}>
                    <h3><span className="config-h-icon"><svg className="config-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg></span> <span data-i18n="dashboard_quick_settings">{translateUi("dashboard_quick_settings", "Jour de paie")}</span></h3>
                    <p data-i18n="dashboard_pay_algo_hint">{translateUi("dashboard_pay_algo_hint", "Utilisé par l'algorithme pour calculer le reste à vivre et détecter vos salaires.")}</p>
                    <div id="quickPayContainer" className="config-field-row pay-settings-row">
                        <div className="config-field pay-field-short" id="quickPayTypeContainer" hidden={!model.bimonthly}>
                            <label className="config-label" htmlFor="quickPayType" data-i18n="label_pay_type">{t('label_pay_type')}</label>
                            <select id="quickPayType" className="inline-input" value={draft.type} onChange={e => change('type', e.target.value, true)}>
                                <option value="monthly" data-i18n="opt_pay_monthly">{translateUi("opt_pay_monthly", "Mensuelle")}</option>
                                <option value="bimonthly" id="quickPayOptBimonthly" hidden={!model.bimonthly} disabled={!model.bimonthly} data-i18n="opt_pay_bimonthly">{translateUi("opt_pay_bimonthly", "Bi-mensuelle")}</option>
                            </select>
                        </div>
                        <div className="config-field pay-field-short">
                            <label className="config-label" htmlFor="quickPayDay" id="lblQuickPayDay1">{t(double ? 'label_pay_days' : 'label_pay_day')}</label>
                            <div className="pay-day-inputs">
                                <CommittedInput type="number" id="quickPayDay" className="inline-input" min="1" max="31" value={draft.day} onChange={e => change('day', e.target.value)} onCommit={input => change('day',input.value,true)} />
                                <CommittedInput type="number" id="quickPayDay2" className="inline-input" aria-labelledby="lblQuickPayDay1" style={{display:double ? undefined : 'none'}} min="1" max="31" value={draft.second} onChange={e => change('second', e.target.value)} onCommit={input => change('second',input.value,true)} />
                            </div>
                        </div>
                        <div className="config-field">
                            <label className="config-label" htmlFor="quickPayCategory" data-i18n="label_pay_category">{t('label_pay_category')}</label>
                            <select id="quickPayCategory" className="inline-input" value={draft.category} onChange={e => change('category',e.target.value,true)}>
                                <option value="" data-i18n="opt_any_category">{t('opt_any_category')}</option>
                                {model.categories.map(name => <option key={name} value={name}>{name}</option>)}
                            </select>
                        </div>
                        <div className="config-field pay-field-short">
                            <label className="config-label" htmlFor="quickPayThreshold" data-i18n="label_pay_threshold">{t('label_pay_threshold')}</label>
                            <CommittedInput type="number" id="quickPayThreshold" className="inline-input" min="0" max="100" placeholder="30" value={draft.threshold} onChange={e => change('threshold', e.target.value)} onCommit={input => change('threshold',input.value,true)} />
                        </div>
                    </div>
                    <p className="config-help" data-i18n="pay_threshold_help">{t('pay_threshold_help')}</p>
                </div>;
}
