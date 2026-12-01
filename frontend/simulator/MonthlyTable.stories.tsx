import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { MonthlyTable, type ForecastMonth } from './MonthlyTable';

const t = (key: string) => (fr as Record<string,string>)[key] ?? key;
const january: ForecastMonth = { month: '2026-01', start_balance_simulated: 100, baseline_income: 0, baseline_fixed: 0,
    baseline_variable: 0, simulated_events_impact: -120.26, simulated_net: -120.26, simulated_end_balance: -20.26,
    difference: -120.26, baseline_end_balance: 100, baseline_inflation_delta: 0, is_min_cash: true, events_applied: ['Réparation'] };

export default { title: 'Simulateur/Détail mensuel', component: MonthlyTable,
    decorators: [Story => <div><link rel="stylesheet" href="/static/css/views/simulator.css" /><Story /></div>],
    args: { months: [january, { ...january, month: '2026-02', start_balance_simulated: -20.26,
        simulated_end_balance: 200, baseline_end_balance: 220, difference: -20, simulated_net: 220.26,
        baseline_income: 220.26, simulated_events_impact: 0, is_min_cash: false, events_applied: [] }],
        t, tp: (key, params) => t(key).replace(/\{(\w+)\}/g, (_, name: string) => params[name]), monthLabel: month => month },
} satisfies Meta<typeof MonthlyTable>;

export const Projection: StoryObj<typeof MonthlyTable> = {
    play: async ({ canvas }) => {
        const [first, second, total] = canvas.getAllByRole('row').slice(1);
        await expect(first).toHaveClass('sim-negative-month');
        await expect(within(first).getByText('Réparation')).toBeVisible();
        await expect(within(first).getAllByRole('cell')[3]).toHaveTextContent(/^0,00 €$/);
        await expect(within(second).getAllByRole('cell')[5]).toHaveTextContent('—');
        const cells = within(total).getAllByRole('cell');
        await expect(cells[5]).toHaveTextContent('-120,26 €');
        await expect(cells[6]).toHaveTextContent('+100,00 €');
        await expect(cells[7]).toHaveTextContent('-20,00 € vs base');
    },
};
