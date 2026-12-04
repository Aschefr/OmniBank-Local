import {translateUi} from '../locale/translateUi';
import {createRef, useImperativeHandle, useRef, useState} from 'react';
import {CommittedInput} from '../common/CommittedInput';

export interface PayDraft {type:string; day:string; second:string; category:string; threshold:string}
export interface QuickPayModel {org:boolean; bimonthly:boolean; categories:string[]; fields:PayDraft}
export const quickPay = createRef<{update(model:QuickPayModel):void}>();
const defaults:QuickPayModel = {org:false,bimonthly:false,categories:[],fields:{type:'monthly',day:'',second:'',category:'',threshold:'30'}};

export function QuickPaySettings({save,t}: {save(values:PayDraft):Promise<void>; t(key:string):string}) {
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
    return <div id="quickSettingsBox" style={{display:model.org ? 'none' : 'block', marginTop: 'auto', padding: '14px', borderRadius: '8px', backgroundColor: 'var(--bg-body)', border: '1px solid var(--border-color)'}}>
                    <div className="sidebar-section-title" style={{marginBottom: '10px'}} data-i18n="dashboard_quick_settings">{translateUi("dashboard_quick_settings", "JOUR DE PAIE")}</div>
                    <div id="quickPayContainer" style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                        <div id="quickPayTypeContainer" style={{display:model.bimonthly ? 'flex' : 'none', alignItems: 'center', justifyContent: 'space-between'}}>
                            <span style={{fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: '500'}} data-i18n="label_pay_type">{translateUi("label_pay_type", "Paie type :")}</span>
                            <select id="quickPayType" className="inline-input" style={{padding: '4px 8px', fontSize: '12.5px', borderRadius: '6px'}} value={draft.type} onChange={e => change('type', e.target.value, true)}>
                                <option value="monthly" data-i18n="opt_pay_monthly">{translateUi("opt_pay_monthly", "Mensuelle")}</option>
                                <option value="bimonthly" id="quickPayOptBimonthly" hidden={!model.bimonthly} disabled={!model.bimonthly} data-i18n="opt_pay_bimonthly">{translateUi("opt_pay_bimonthly", "Bi-mensuelle")}</option>
                            </select>
                        </div>
                        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                            <span style={{fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: '500'}} id="lblQuickPayDay1" >{t(double ? 'label_pay_days' : 'label_pay_day')}</span>
                            <div style={{display: 'flex', gap: '5px'}}>
                                <CommittedInput type="number" id="quickPayDay" className="inline-input" style={{width: '52px', padding: '5px 6px', fontSize: '13.5px', textAlign: 'center', fontWeight: 'bold', borderRadius: '6px', border: '1px solid var(--accent)', color: 'var(--accent)'}} min="1" max="31" value={draft.day} onChange={e => change('day', e.target.value)} onCommit={input => change('day',input.value,true)} />
                                <CommittedInput type="number" id="quickPayDay2" className="inline-input" style={{display:double ? 'block' : 'none', width: '52px', padding: '5px 6px', fontSize: '13.5px', textAlign: 'center', fontWeight: 'bold', borderRadius: '6px', border: '1px solid var(--accent)', color: 'var(--accent)'}} min="1" max="31" value={draft.second} onChange={e => change('second', e.target.value)} onCommit={input => change('second',input.value,true)} />
                            </div>
                        </div>
                        <div style={{borderTop: '1px dashed var(--border-color)', margin: '4px 0'}}></div>
                        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                            <span style={{fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: '500'}} data-i18n="label_pay_category">{translateUi("label_pay_category", "Catégorie paie :")}</span>
                            <select id="quickPayCategory" className="inline-input" style={{padding: '4px 8px', fontSize: '12px', borderRadius: '6px', width: '115px'}} value={draft.category} onChange={e => change('category',e.target.value,true)}>
                                <option value="" data-i18n="opt_any_category">{t('opt_any_category')}</option>
                                {model.categories.map(name => <option key={name} value={name}>{name}</option>)}
                            </select>
                        </div>
                        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                            <span style={{fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: '500'}} data-i18n="label_pay_threshold">{translateUi("label_pay_threshold", "Seuil mini (%) :")}</span>
                            <CommittedInput type="number" id="quickPayThreshold" className="inline-input" style={{width: '60px', padding: '4px 6px', fontSize: '12.5px', textAlign: 'center', borderRadius: '6px'}} min="0" max="100" placeholder="30" value={draft.threshold} onChange={e => change('threshold', e.target.value)} onCommit={input => change('threshold',input.value,true)} />
                        </div>
                    </div>
                    <p style={{fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px', lineHeight: '1.35'}} data-i18n="dashboard_pay_algo_hint">{translateUi("dashboard_pay_algo_hint", "Sert de base à l'algorithme pour repérer tes salaires dans l'historique.")}</p>
                </div>;
}
