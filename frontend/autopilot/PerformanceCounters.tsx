export interface PilotMetrics {
    accuracy_rate: number;
    hours_saved_estimate: number;
    auto_reconciled: number;
    auto_committed: number;
    promoted_recurrences: number;
    budget_mutations: number;
}

const counters = [
    ['kpiReconciled', 'reconciled', 'auto_reconciled'],
    ['kpiCommitted', 'committed', 'auto_committed'],
    ['kpiRecurrences', 'recurrences', 'promoted_recurrences'],
    ['kpiBudgets', 'budgets', 'budget_mutations'],
] as const;

export function PerformanceCounters({ data, t }: { data: PilotMetrics | null; t: (key: string) => string }) {
    return <>
        <div className="ap-hero-kpi-grid">
            <div className="ap-hero-kpi-card ap-hero-kpi-emerald">
                <span className="ap-kpi-label">{t('autopilot_kpi_accuracy')}</span>
                <div id="kpiAccuracy" className="ap-hero-kpi-val">{data?.accuracy_rate ?? '--'}%</div>
                <span className="ap-kpi-sub">{t('autopilot_kpi_accuracy_sub')}</span>
            </div>
            <div className="ap-hero-kpi-card ap-hero-kpi-accent">
                <span className="ap-kpi-label">{t('autopilot_kpi_hours_saved')}</span>
                <div id="kpiHoursSaved" className="ap-hero-kpi-val">{data ? data.hours_saved_estimate.toLocaleString(document.documentElement.lang || undefined) : '--'} h</div>
                <span className="ap-kpi-sub">{t('autopilot_kpi_hours_saved_sub')}</span>
            </div>
        </div>
        <div className="ap-sec-kpi-grid">{counters.map(([id, key, field]) =>
            <div className="ap-sec-kpi-item" key={id}>
                <span className="ap-sec-kpi-label">{t('autopilot_kpi_' + key)}</span>
                <span id={id} className="ap-sec-kpi-val">{data?.[field] ?? 0}</span>
            </div>)}</div>
    </>;
}
