export interface BalancePoint {
    month: string;
    simulated_end_balance: number;
    baseline_end_balance: number;
    optimistic_end_balance: number;
    pessimistic_end_balance: number;
}

export function trajectoryData(months: BalancePoint[], confidence: boolean, horizon: number,
    monthLabel: (month: string) => string, t: (key: string) => string) {
    const line = { tension: 0.25, fill: false };
    const smaller = horizon > 60;
    const simulated = months.map(m => m.simulated_end_balance);
    const simulation = { ...line, label: t('sim_chart_legend_simulated'), data: simulated,
        borderColor: '#8b5cf6', backgroundColor: 'rgba(139, 92, 246, 0.1)', borderWidth: 2.5,
        pointBackgroundColor: simulated.map(v => v < 0 ? '#ef4444' : '#8b5cf6'), pointBorderColor: '#fff',
        pointRadius: horizon > 120 ? 0 : smaller ? 1.5 : 4, pointHoverRadius: smaller ? 4 : 6 };
    const baseline = { ...line, label: t('sim_chart_legend_baseline'), data: months.map(m => m.baseline_end_balance),
        borderColor: '#94a3b8', borderWidth: 2, borderDash: [5, 5], pointBackgroundColor: '#94a3b8',
        pointRadius: horizon > 120 ? 0 : smaller ? 1 : 3, pointHoverRadius: smaller ? 4 : 6 };
    const band = { ...line, borderColor: 'rgba(139, 92, 246, 0.25)', backgroundColor: 'rgba(139, 92, 246, 0.06)',
        borderWidth: 1, borderDash: [3, 3], pointRadius: 0, pointHoverRadius: 3 };
    const datasets = confidence ? [
        { ...band, label: t('sim_tooltip_optimistic'), data: months.map(m => m.optimistic_end_balance) },
        simulation,
        { ...band, label: t('sim_tooltip_pessimistic'), data: months.map(m => m.pessimistic_end_balance), fill: '-2' },
        baseline,
    ] : [simulation, baseline];
    return { labels: months.map(m => monthLabel(m.month)), datasets };
}
