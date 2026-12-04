import type {CockpitStats} from './cockpitFinances';

export interface HealthSnapshot {stats:CockpitStats; provisionalTip:string; organization:boolean}

export function HealthBadge({model,t,money}:{model?:HealthSnapshot; t(key:string):string; money(value:number):string}) {
    if (!model) return <div id="ovHealthBadge" className="overview-health-badge">—</div>;
    const {stats,provisionalTip,organization}=model;
    const warning=stats.overdraft_warning;
    let tone='success', title='';
    let label=organization ? t('overview_org_health_ok') || '✨ Trésorerie Saine' : t('overview_health_ok') || '✨ Budget Équilibré';
    if (warning?.covered_by_income) {
        tone='warning';
        label=t('overview_health_contingent_cashflow') || '⏳ Vigilance trésorerie';
        const values={date:window.formatDate(warning.date),amount:money(warning.projected_balance),
            income:money(warning.planned_income_before_risk || warning.planned_income_total || 0)};
        const template=t('overview_health_contingent_tooltip') || 'Creux de trésorerie temporaire ({amount} au {date}) absorbé par les rentrées prévues (+{income}).';
        title=template.replace('{date}',values.date).replace('{amount}',values.amount).replace('{income}',values.income);
    } else if (warning) {
        tone='danger';
        label=t('overview_health_danger') || '⚠️ Risque Découvert';
    } else if (stats.rest_to_live < 0) {
        tone='warning';
        label=t('overview_health_warning') || '⚡ Reste à vivre négatif';
    } else if (provisionalTip) {
        tone='warning';
        label=t('overview_health_provisional');
        title=provisionalTip;
    }
    return <div id="ovHealthBadge" className={'overview-health-badge '+tone+' badge-'+tone} title={title}>{label}</div>;
}
