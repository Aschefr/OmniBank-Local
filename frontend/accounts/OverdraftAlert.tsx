import {LineIcon} from '../layout/LineIcon';
import {createRef, useImperativeHandle, useState} from 'react';

export interface OverdraftWarning {
    transaction_id:number; date:string; transaction_description:string; projected_balance:number;
    covered_by_income?:boolean; planned_income_before_risk?:number; planned_income_total?:number; projected_balance_with_income?:number;
}

export const overdraftAlert=createRef<{update(warning?:OverdraftWarning):void}>();
interface Props {
    warning?:OverdraftWarning;
    money(value:number):string;
    date(value:string):string;
    t(key:string):string;
    tp(key:string, values:Record<string,string>):string;
    locate(id:number):void;
}
export function OverdraftAlert({warning:w,money,date,t,tp,locate}:Props) {
    const covered=!!w?.covered_by_income;
    const amount=w ? money(w.projected_balance) : '';
    const when=w ? date(w.date) : '';
    const income=w ? money((covered ? w.planned_income_before_risk : 0) || w.planned_income_total || 0) : '';
    let explanation='';
    if (w) {
        if (covered) explanation=tp('msg_overdraft_covered_by_income',{date:when,amount,income});
        else if (w.projected_balance_with_income!==undefined && w.projected_balance_with_income>w.projected_balance) {
            explanation=tp('msg_overdraft_reduced_by_income',{date:when,amount,income,reduced_amount:money(w.projected_balance_with_income)});
        } else explanation=tp('msg_overdraft_explanation',{date:when});
    }
    return <div className="stat-box warning" id="overdraftBox" style={{display:w?'block':'none',position:'relative'}}>
        {w && <><div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
            <div><span className="stat-label" id="lblOverdraft">{t(covered?'stat_contingent_cashflow':'stat_overdraft')}</span>
                <span className={'stat-value'+(covered?'':' text-red')} id="valOverdraft" style={{display:'block',color:covered?'var(--warning)':'var(--danger)'}}>{amount}</span>
                <div className="stat-subtext privacy-blur" id="valOverdraftDate">{when} ({w.transaction_description})
                    {covered && <> • <span style={{color:'var(--success)',fontWeight:700}}><LineIcon name="check-circle"/> {tp('overview_overdraft_covered_sub',{income})}</span></>}</div>
            </div><span id="btnLocateOverdraft" role="button" tabIndex={0} style={{cursor:'pointer',fontSize:16,padding:4}}
                title={t('tooltip_locate_overdraft')} aria-label={t('tooltip_locate_overdraft')} onClick={()=>locate(w.transaction_id)}
                onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();locate(w.transaction_id);}}}><LineIcon name="magnifying-glass"/></span>
        </div><div id="valOverdraftExplanation" className="privacy-blur" style={{fontSize:11.5,color:'var(--text-muted)',marginTop:8,lineHeight:1.35,borderTop:'1px dashed color-mix(in srgb, var(--danger) 30%, transparent)',paddingTop:6}}>{explanation}</div></>}
    </div>;
}

export function SidebarOverdraft({locate}:Pick<Props,'locate'>) {
    const [warning,update]=useState<OverdraftWarning>();
    useImperativeHandle(overdraftAlert,()=>({update}),[]);
    return <OverdraftAlert warning={warning} money={value=>formatCurrency(value)} date={value=>formatDate(value)} t={key=>window.i18n.t(key)}
        tp={(key,values)=>window.i18n.tp(key,values)} locate={locate}/>;
}
