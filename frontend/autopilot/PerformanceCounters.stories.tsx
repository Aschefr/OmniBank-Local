import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { PerformanceCounters } from './PerformanceCounters';

export default { title: 'Auto-Pilote/Performance', component: PerformanceCounters, args: {
    t: key => (fr as Record<string, string>)[key] ?? key, data: null,
} } satisfies Meta<typeof PerformanceCounters>;
type Story = StoryObj<typeof PerformanceCounters>;

export const Chargement: Story = {
    play: async ({ canvas }) => { await expect(canvas.getByText('--%')).toBeVisible(); },
};
export const AvecActivite: Story = {
    args: { data: { accuracy_rate: 97.4, hours_saved_estimate: 1.5, auto_reconciled: 12,
        auto_committed: 4, promoted_recurrences: 2, budget_mutations: 0 } },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('97.4%')).toBeVisible();
        await expect(canvas.getByText('1.5 h')).toBeVisible();
        await expect(canvas.getByText('12')).toHaveAttribute('id', 'kpiReconciled');
        await expect(canvas.getByText('0')).toHaveAttribute('id', 'kpiBudgets');
    },
};
