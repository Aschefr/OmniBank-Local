import { useEffect, useState } from 'react';
import Chart from 'chart.js/auto';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, waitFor, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import tableStory from './MonthlyTable.stories';
import screenStory from './SimulatorScreen.stories';
import { SimulatorController } from './SimulatorController';
import { ConnectedSimulatorScreen } from './SimulatorScreen';

type Host = ConstructorParameters<typeof SimulatorController>[0];
type Settings = Record<string, string>;
type Run = { account_id: number | null; scenario_level: number; variable_expense_adjustment_pct: number; horizon_months: number };
const t = tableStory.args.t;
const cents = (amount: number) => Math.round(amount * 100) / 100;

function fixture() {
    const config: Settings = { sim_horizon: '6' };
    const scenario = { id: 1, name: 'Budget test', color: '#8b5cf6', events: [{
        id: 9, label: 'Réparation', event_type: 'one_off_expense', is_active: true,
        amount: 120.26, start_date: '2026-01-12', duration_months: 1, account_id: 2,
    }] };
    const runs: Run[] = [];
    return {
        state: { config, runs },
        connect() {
            const storage = new Map<string, string>();
            const app = { config: {}, accounts: [{ id: 2, name: 'Livret' }], currentView: 'simulator' };
            const API: Host['API'] = {
                async get<T>(url: string): Promise<T> {
                    if (url === '/api/config/') return { ...config } as T;
                    if (url === '/api/simulator/scenarios') return [structuredClone(scenario)] as T;
                    return [] as T;
                },
                async post<T>(url: string, body: unknown): Promise<T> {
                    if (url === '/api/config/') {
                        Object.assign(config, body);
                        return undefined as T;
                    }
                    const run = body as Run;
                    runs.push(run);
                    const impact = scenario.events[0].is_active ? -120.26 : 0;
                    const baseline = run.account_id === 2 ? 100 : 500;
                    const adjustment = cents(-100 * run.variable_expense_adjustment_pct);
                    const balance = cents(baseline + impact + adjustment);
                    const month = { ...tableStory.args.months[0], simulated_end_balance: balance, baseline_end_balance: baseline,
                        difference: cents(balance - baseline), simulated_events_impact: impact,
                        optimistic_end_balance: cents(balance + 5), pessimistic_end_balance: cents(balance - 5) };
                    return { ...screenStory.args.data, simulated_final_balance: balance, baseline_final_balance: baseline,
                        total_difference: month.difference, min_simulated_balance: balance, is_overdraft_risk: balance < 0,
                        monthly_data: [month], variable_expense_stddev: run.account_id === 2 ? 3.5 : 0 } as T;
                },
                async put(_url, body) { Object.assign(scenario.events[0], body); },
                async del() {},
            };
            return new SimulatorController({
                app, API, Chart, i18n: { t, tp: tableStory.args.tp, lang: 'fr' },
                ProfileStorage: {
                    get: key => storage.get(key) ?? null,
                    set: (key, value) => storage.set(key, value === null ? '' : String(value)),
                },
                showToast() {}, async showInlineConfirm() { return true; },
            });
        },
    };
}

let scenario = fixture();
function ConnectedStory() {
    const [controller, setController] = useState(scenario.connect);
    useEffect(() => { void controller.init(); }, [controller]);
    return <>
        <button type="button" onClick={() => setController(scenario.connect())}>Recharger la simulation</button>
        <ConnectedSimulatorScreen store={controller} />
    </>;
}

export default {
    title: 'Écrans/Simulateur/Interactions',
    component: ConnectedStory,
    beforeEach() { scenario = fixture(); },
} satisfies Meta<typeof ConnectedStory>;

export const ProjectionAndPersistence: StoryObj<typeof ConnectedStory> = {
    play: async ({ canvas, canvasElement, userEvent }) => {
        const chart = () => Chart.getChart(canvasElement.querySelector('canvas')!);
        const balance = () => canvasElement.querySelector('#simKpiGridContainer .sim-card-val');
        const monthlyBalance = () => canvasElement.querySelector('#simMonthlyTableContainer tfoot td:nth-child(8)');

        await waitFor(() => expect(balance()).toHaveTextContent('379,74 €'));
        await waitFor(() => expect(chart()?.data.datasets).toHaveLength(2));

        await userEvent.selectOptions(canvas.getByLabelText(new RegExp(fr.sim_account_label)), '2');
        await waitFor(() => expect(balance()).toHaveTextContent('-20,26 €'));
        await waitFor(() => expect(chart()?.data.datasets.map(series => series.data)).toEqual([[-15.26], [-20.26], [-25.26], [100]]));
        const disclosure = canvas.getByRole('button', { name: new RegExp(fr.sim_table_toggle) });
        disclosure.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(monthlyBalance()).toHaveTextContent('-20,26 €'));
        await userEvent.keyboard(' ');
        await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(disclosure);
        await waitFor(() => expect(monthlyBalance()).toHaveTextContent('-20,26 €'));

        const accountChart = chart();
        await userEvent.click(canvas.getByRole('button', { name: /16%/ }));
        await waitFor(() => expect(balance()).toHaveTextContent('-4,26 €'));
        await waitFor(() => expect(monthlyBalance()).toHaveTextContent('-4,26 €'));
        await waitFor(() => expect(chart()?.data.datasets[1].data).toEqual([-4.26]));
        await expect(chart()).toBe(accountChart);
        await expect(scenario.state.runs.at(-1)).toMatchObject({ account_id: 2, variable_expense_adjustment_pct: -0.16 });
        await waitFor(() => expect(scenario.state.config.sim_custom_var_expense_adj).toBe('-0.16'));

        await userEvent.click(canvas.getByRole('button', { name: 'Recharger la simulation' }));
        await waitFor(() => expect(balance()).toHaveTextContent('-4,26 €'));
        await waitFor(() => expect(monthlyBalance()).toHaveTextContent('-4,26 €'));
        await waitFor(() => expect(chart()?.data.datasets[1].data).toEqual([-4.26]));

        await userEvent.click(canvas.getByRole('checkbox', { name: 'Réparation' }));
        await waitFor(() => expect(balance()).toHaveTextContent('116,00 €'));
        await waitFor(() => expect(monthlyBalance()).toHaveTextContent('116,00 €'));
        await expect(canvas.getByRole('checkbox', { name: 'Réparation' })).not.toBeChecked();
        await userEvent.click(canvas.getByTitle(fr.sim_btn_edit));
        const dialog = await canvas.findByRole('dialog');
        await expect(within(dialog).getByLabelText(fr.sim_field_amount + ' *')).toHaveValue(120.26);
        await expect(within(dialog).getByLabelText(fr.sim_field_account)).toHaveValue('2');
        await userEvent.click(within(dialog).getByRole('button', { name: fr.btn_cancel }));
        await waitFor(() => expect(canvas.queryByRole('dialog')).not.toBeInTheDocument());

        await userEvent.click(canvas.getByTitle(fr.sim_mode_recommended_tooltip));
        await waitFor(() => expect(balance()).toHaveTextContent('100,00 €'));
        await userEvent.click(canvas.getByTitle(fr.sim_mode_advanced_tooltip));
        await waitFor(() => expect(balance()).toHaveTextContent('116,00 €'));

        fireEvent.input(canvas.getByRole('slider', { name: fr.sim_adv_effort_title }), { target: { value: '-50' } });
        await waitFor(() => expect(balance()).toHaveTextContent('150,00 €'));
        await waitFor(() => expect(monthlyBalance()).toHaveTextContent('150,00 €'));
        await waitFor(() => expect(chart()?.data.datasets[1].data).toEqual([150]));
    },
};
