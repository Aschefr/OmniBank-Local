interface GaugeLabels {avg?: string; zero?: string; max?: string; isRunway?: boolean}
export const cockpitGauges = {
    _buildAnalogGaugeSVG(needleAngle: number, id = 'cadence', _colorClass = 'cadence-blue', labels: GaugeLabels | null = null) {
        const size = 180;
        const avgLabel = (labels && labels.avg) || window.i18n.t('cockpit_cadence_scale_avg') || 'Moy.';
        const zeroLabel = (labels && labels.zero) || window.i18n.t('cockpit_cadence_scale_zero') || '0';
        const maxLabel = (labels && labels.max) || window.i18n.t('cockpit_cadence_scale_max') || '2×';
        const isRunway = !!(labels && labels.isRunway);
        const gradId = isRunway ? 'cockpitRunwayGrad' : 'cockpitAnalogGrad';

        return `
            <svg class="cockpit-gauge-svg cockpit-analog-svg" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="0%">
                        ${isRunway ? `
                        <stop offset="0%" stop-color="#ef4444" />
                        <stop offset="25%" stop-color="#f59e0b" />
                        <stop offset="50%" stop-color="#10b981" />
                        <stop offset="75%" stop-color="#06b6d4" />
                        <stop offset="100%" stop-color="#6366f1" />
                        ` : `
                        <stop offset="0%" stop-color="#10b981" />
                        <stop offset="35%" stop-color="#06b6d4" />
                        <stop offset="50%" stop-color="#3b82f6" />
                        <stop offset="75%" stop-color="#f59e0b" />
                        <stop offset="100%" stop-color="#ef4444" />
                        `}
                    </linearGradient>
                </defs>
                <!-- Background track -->
                <path class="cockpit-analog-bg"
                    d="M 24 108 A 66 66 0 0 1 156 108"
                    fill="none" stroke-width="10" stroke-linecap="round" />
                <!-- Colored arc -->
                <path class="cockpit-analog-arc"
                    d="M 24 108 A 66 66 0 0 1 156 108"
                    fill="none" stroke="url(#${gradId})" stroke-width="10" stroke-linecap="round" />

                <!-- Tick Marks -->
                <!-- Left (0) -->
                <line x1="16" y1="108" x2="22" y2="108" class="cockpit-gauge-tick" />
                <text x="18" y="125" text-anchor="middle" class="cockpit-gauge-scale-txt">${zeroLabel}</text>

                <!-- Center (Moy.) -->
                <line x1="90" y1="34" x2="90" y2="40" class="cockpit-gauge-tick" />
                <text x="90" y="27" text-anchor="middle" class="cockpit-gauge-scale-txt">${avgLabel}</text>

                <!-- Right (2x) -->
                <line x1="158" y1="108" x2="164" y2="108" class="cockpit-gauge-tick" />
                <text x="162" y="125" text-anchor="middle" class="cockpit-gauge-scale-txt">${maxLabel}</text>

                <!-- Needle -->
                <g id="cockpitNeedle_${id}" class="cockpit-gauge-needle" style="transform-origin: 90px 108px; transform: rotate(-90deg);" data-target-angle="${needleAngle}">
                    <polygon points="87.5,108 92.5,108 91,48 89,48" fill="#f43f5e" />
                    <line x1="90" y1="108" x2="90" y2="46" stroke="#f43f5e" stroke-width="2.5" stroke-linecap="round" />
                    <circle cx="90" cy="46" r="3" fill="#fb7185" />
                    <circle cx="90" cy="108" r="7.5" class="cockpit-needle-pivot-bg" stroke-width="2" />
                    <circle cx="90" cy="108" r="4" fill="#f43f5e" />
                </g>
            </svg>
        `;
    },

    _buildGaugeSVG(percent: number, id: string, plannedPercent: number | null = null, plannedTitle = '', plannedVariant = 'planned-green') {
        // SVG donut gauge with animated arc
        const size = 180;
        const strokeWidth = 12;
        const radius = (size - strokeWidth) / 2;
        const circumference = 2 * Math.PI * radius;

        const hasPlanned = plannedPercent !== null && plannedPercent > percent;

        return `
            <svg class="cockpit-gauge-svg" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
                <circle class="cockpit-gauge-bg"
                    cx="${size / 2}" cy="${size / 2}" r="${radius}"
                    stroke-width="${strokeWidth}" />
                ${hasPlanned ? `
                <circle class="cockpit-gauge-arc-planned ${plannedVariant}"
                    id="cockpitArc_${id}_planned"
                    cx="${size / 2}" cy="${size / 2}" r="${radius}"
                    stroke-width="${strokeWidth}"
                    stroke-dasharray="${circumference}"
                    stroke-dashoffset="${circumference}"
                    transform="rotate(-90 ${size / 2} ${size / 2})">
                    ${plannedTitle ? `<title>${plannedTitle}</title>` : ''}
                </circle>
                ` : ''}
                <circle class="cockpit-gauge-arc"
                    id="cockpitArc_${id}"
                    cx="${size / 2}" cy="${size / 2}" r="${radius}"
                    stroke-width="${strokeWidth}"
                    stroke-dasharray="${circumference}"
                    stroke-dashoffset="${circumference}"
                    transform="rotate(-90 ${size / 2} ${size / 2})" />
            </svg>
        `;
        // Animation is triggered after DOM insert via requestAnimationFrame below
    },
};
