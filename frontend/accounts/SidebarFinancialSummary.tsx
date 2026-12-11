import {LineIcon} from '../layout/LineIcon';
import {translateUi} from '../locale/translateUi';
import {createRef,useImperativeHandle,useState,type KeyboardEvent} from 'react';
import type {ShellActions} from '../layout/shellActions';
import type {Stats} from './sidebar';

export const sidebarSummary = createRef<{update(stats:Stats,org:boolean):void}>();

interface Props {
    app:Pick<ShellActions['app'],'showUnreconciledBeforePay'|'showPayHistoryModal'|'showPayOverrideModal'>;
    navigate(view:string):void;
    money(value:number):string;
    date(value:string):string;
    t(key:string):string;
    translateIncome(key:string,values:{income:string;total:string}):string;
}
export function SidebarFinancialSummary({app,navigate,money,date,t,translateIncome}:Props) {
    const [model,setModel] = useState<{stats:Stats;org:boolean}>();
    useImperativeHandle(sidebarSummary,() => ({update:(stats,org) => setModel({stats,org})}),[]);
    const stats=model?.stats, org=model?.org;
    const income = stats?.unreconciled_income || 0;
    const incomeText = stats && income > 0 ? {income:money(income),total:money(stats.rest_to_live_with_income ?? stats.rest_to_live+income)} : undefined;
    function activate(event:KeyboardEvent<HTMLElement>) {
        if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); event.currentTarget.click();}
    }
    return <>
                    <div className="stat-box" style={{borderColor: 'rgba(255, 152, 0, 0.3)', backgroundColor: 'rgba(255, 152, 0, 0.05)', cursor: 'pointer',display:org?'none':'flex'}} role="button" tabIndex={0} onKeyDown={activate} id="unreconciledBox" onClick={() => app.showUnreconciledBeforePay()}>
                        <span className="stat-label" style={{color: 'var(--text-main)', fontWeight: '600', fontSize: '11px', marginBottom: '6px', display: 'block'}} data-i18n="stat_unreconciled_before_pay">{translateUi("stat_unreconciled_before_pay", "Dépenses non rapprochées avant paie")}</span>
                        <span className="stat-value privacy-blur" id="valUnreconciled" style={{color: '#ff9800'}}>{stats ? money(stats.unreconciled_expenses || 0) : '0.00 €'}</span>
                    </div>
                    <div className="stat-box" style={{borderColor: 'rgba(255, 152, 0, 0.3)', backgroundColor: 'rgba(255, 152, 0, 0.05)', cursor: 'pointer',display:org?'flex':'none'}} role="button" tabIndex={0} onKeyDown={activate} id="plannedExpensesBox" onClick={() => navigate('all_operations')}>
                        <span className="stat-label" style={{color: 'var(--text-main)', fontWeight: '600', fontSize: '11px', marginBottom: '6px', display: 'block'}} data-i18n="stat_planned_expenses">{translateUi("stat_planned_expenses", "Dépenses prévues")}</span>
                        <span className="stat-value privacy-blur" id="valPlannedExpenses" style={{color: '#ff9800'}}>{stats ? money(stats.total_unreconciled_expenses || 0) : '0.00 €'}</span>
                    </div>
                    <div className="stat-box highlight" id="restToLiveBox">
                        <span className="stat-label" id="restToLiveLabel" data-i18n={org ? 'stat_can_spend' : 'stat_rest_to_live'}>{t(org ? 'stat_can_spend' : 'stat_rest_to_live')}</span>
                        <span className="stat-value" id="valRestToLive" style={{color:stats?.savings_overflow ? (stats.savings_overflow.fully_consumed ? 'var(--danger)' : 'var(--warning)') : undefined}}>{stats ? money(stats.rest_to_live) : '0.00 €'}</span>
                        <div className="stat-subtext privacy-blur" id="valRestToLiveSub" title={incomeText && translateIncome('overview_rav_planned_income_tooltip',incomeText)} style={{display:incomeText?'block':'none',color:'var(--success)', fontWeight: '600', fontSize: '11px', marginTop: '4px'}}>{incomeText && translateIncome('overview_rav_planned_income',incomeText)}</div>
                    </div>
                    <div className="stat-box" id="nextPayBox" style={{display:stats && (!stats.next_pay_date || org) ? 'none' : undefined,borderColor: 'rgba(51, 102, 255, 0.4)', backgroundColor: 'rgba(51, 102, 255, 0.1)'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <span className="stat-label" style={{color: 'var(--accent)', fontWeight: '600'}} data-i18n="stat_next_pay_estimated">{translateUi("stat_next_pay_estimated", "Prochaine paie (Estimée)")}</span>
                            <div style={{display: 'flex', gap: '8px'}}>
                                <span role="button" tabIndex={0} onKeyDown={activate} style={{cursor: 'pointer', fontSize: '14px'}} onClick={() => app.showPayHistoryModal()} data-i18n-title="tooltip_estimation_details" title={t('tooltip_estimation_details')}><LineIcon name="info"/></span>
                                <span role="button" tabIndex={0} onKeyDown={activate} style={{cursor: 'pointer', fontSize: '14px'}} onClick={() => app.showPayOverrideModal()} data-i18n-title="tooltip_correct_prediction" title={t('tooltip_correct_prediction')}><LineIcon name="pencil-simple"/></span>
                            </div>
                        </div>
                        <span className="stat-value" id="valNextPayAmount" style={{color: 'var(--text-main)'}}>{stats?.next_pay_date ? money(stats.next_pay_amount) : '0.00 €'}</span>
                        <div className="stat-subtext" id="valNextPayDate" style={{fontWeight: '600', color: 'var(--text-muted)', marginTop: '4px'}}>{stats?.next_pay_date && date(stats.next_pay_date) + (stats.is_pay_override ? ' '+t('msg_manual') : '')}</div>
                    </div>
    </>;
}
