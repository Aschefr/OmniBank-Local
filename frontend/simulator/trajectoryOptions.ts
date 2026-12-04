import type { ChartConfiguration } from 'chart.js';
import type { trajectoryData } from './trajectoryData';

export function trajectoryOptions(data: ReturnType<typeof trajectoryData>, isDark: boolean, isMobile: boolean): ChartConfiguration<'line'> {
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.07)';
    const zeroGridColor = isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(0, 0, 0, 0.22)';
    const textColor = isDark ? '#94a3b8' : '#64748b';

    const tickFontSize = isMobile ? 10 : 11;

    return {
        type: 'line',
        data,
        options: {
            events: [],
            responsive: true,
            maintainAspectRatio: false,
            animation: {
                duration: 250,
                easing: 'easeOutQuad'
            },
            interaction: {
                intersect: false,
                mode: 'index'
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.95)',
                    titleColor: isDark ? '#fff' : '#0f172a',
                    bodyColor: isDark ? '#cbd5e1' : '#334155',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    borderWidth: 1,
                    padding: 10,
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) label += ': ';
                            if (context.parsed.y === null) return label;
                            label += context.parsed.y.toLocaleString('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' €';
                            return label;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        color: gridColor,
                    },
                    ticks: {
                        color: textColor,
                        font: { size: tickFontSize },
                        maxTicksLimit: isMobile ? 6 : 12,
                        maxRotation: isMobile ? 35 : 0
                    }
                },
                y: {
                    grace: '5%',
                    grid: {
                        color: (context) => {
                            if (context.tick && context.tick.value === 0) {
                                return zeroGridColor;
                            }
                            return gridColor;
                        },
                        lineWidth: (context) => {
                            if (context.tick && context.tick.value === 0) {
                                return 1.5;
                            }
                            return 1;
                        },
                    },
                    ticks: {
                        color: textColor,
                        font: { size: tickFontSize },
                        maxTicksLimit: isMobile ? 5 : 8,
                        callback: function(value) {
                            if (isMobile && Math.abs(Number(value)) >= 1000) {
                                return (Number(value) / 1000).toLocaleString('fr-FR', {maximumFractionDigits: 0}) + ' k€';
                            }
                            return value.toLocaleString('fr-FR') + ' €';
                        }
                    }
                }
            }
        }
    };
}
