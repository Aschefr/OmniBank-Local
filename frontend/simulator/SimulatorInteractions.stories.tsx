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
type Run = { scenario_id: number | null; account_id: number | null; scenario_level: number; variable_expense_adjustment_pct: number; horizon_months: number };
const t = tableStory.args.t;
const cents = (amount: number) => Math.round(amount * 100) / 100;

function fixture() {
    const config: Settings = { sim_horizon: '6' };
    const scenario = { id: 1, name: 'Budget test', color: '#8b5cf6', events: [{
        id: 9, label: 'Réparation', event_type: 'one_off_expense', is_active: true,
        amount: 120.26, start_date: '2026-01-12', duration_months: 1, account_id: 2,
    }] };
    const scenarios = [scenario];
    let nextId = 100;
    const runs: Run[] = [];
    return {
        state: { config, runs, scenarios },
        connect() {
            const storage = new Map<string, string>();
            const app = { config: {}, accounts: [{ id: 2, name: 'Livret' }], currentView: 'simulator' };
            const API: Host['API'] = {
                async get<T>(url: string): Promise<T> {
                    if (url === '/api/config/') return { ...config } as T;
                    if (url === '/api/simulator/scenarios') return structuredClone(scenarios) as T;
                    return [] as T;
                },
                async post<T>(url: string, body: unknown): Promise<T> {
                    if (url === '/api/config/') {
                        Object.assign(config, body);
                        return undefined as T;
                    }
                    if (url === '/api/simulator/scenarios') {
                        const created = {...body as typeof scenario, id: nextId++};
                        scenarios.push(created);
                        return {id: created.id} as T;
                    }
                    if (url.endsWith('/events')) {
                        const parent = scenarios.find(item => item.id === Number(url.split('/').at(-2)))!;
                        const event = {...body as typeof scenario.events[number], id: nextId++};
                        parent.events.push(event);
                        return {id: event.id} as T;
                    }
                    const run = body as Run;
                    runs.push(run);
                    const selected = scenarios.find(item => item.id === run.scenario_id);
                    const impact = -cents((selected?.events ?? []).reduce((sum, event) => sum + (event.is_active ? event.amount : 0), 0));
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
                async put(url, body) {
                    const id = Number(url.split('/').at(-1));
                    const records = url.includes('/events/') ? scenarios.flatMap(item => item.events) : scenarios;
                    Object.assign(records.find(item => item.id === id)!, body);
                },
                async del(url) {
                    const id = Number(url.split('/').at(-1));
                    if (url.includes('/events/')) {
                        for (const item of scenarios) item.events = item.events.filter(event => event.id !== id);
                    } else {
                        scenarios.splice(scenarios.findIndex(item => item.id === id), 1);
                    }
                },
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

export const ScenarioLifecycle: StoryObj<typeof ConnectedStory> = {
    play: async ({canvas, canvasElement, userEvent}) => {
        await canvas.findByRole('checkbox', {name: 'Réparation'});
        const picker = canvas.getByRole('combobox', {name: fr.sim_title});
        const balance = () => canvasElement.querySelector('#simKpiGridContainer .sim-card-val');
        const dialog = () => within(canvas.getByRole('dialog'));
        async function menuAction(name: string) {
            await userEvent.click(canvas.getByTitle(fr.sim_scenario_actions));
            await userEvent.click(canvas.getAllByRole('button', {name: new RegExp(name)}).find(button => button.textContent?.includes(name))!);
        }
        await userEvent.click(canvas.getByRole('button', {name: new RegExp(fr.sim_btn_presets)}));
        await expect(canvas.getByRole('dialog')).toHaveAccessibleName(fr.sim_modal_presets_title);
        await userEvent.click(dialog().getAllByRole('button', {name: fr.btn_close})[0]);
        await userEvent.click(canvas.getByRole('button', {name: new RegExp(fr.sim_btn_new_scenario)}));
        await userEvent.type(dialog().getByLabelText(new RegExp(fr.sim_field_name)), 'Vacances');
        await userEvent.type(dialog().getByLabelText(fr.sim_field_description), 'Juillet');
        fireEvent.input(dialog().getByLabelText(fr.sim_field_color), {target:{value:'#2358aa'}});
        await userEvent.click(dialog().getByRole('button', {name: fr.btn_save}));
        await waitFor(() => expect(picker).toHaveValue('100'));
        await expect(scenario.state.scenarios.at(-1)).toMatchObject({name:'Vacances', description:'Juillet', color:'#2358aa'});
        await menuAction(fr.sim_btn_edit);
        await expect(dialog().getByLabelText(fr.sim_field_description)).toHaveValue('Juillet');
        const name = dialog().getByLabelText(new RegExp(fr.sim_field_name));
        await userEvent.clear(name);
        await userEvent.type(name, 'Voyage{Enter}');
        await waitFor(() => expect(canvas.getByRole('option', {name:/Voyage/})).toBeInTheDocument());
        await userEvent.click(canvas.getAllByRole('button', {name:new RegExp(fr.sim_btn_add_event)})[0]);
        await userEvent.type(dialog().getByLabelText(new RegExp(fr.sim_field_label)), 'Billet');
        const amount = dialog().getByLabelText(fr.sim_field_amount + ' *');
        await userEvent.clear(amount);
        await userEvent.type(amount, '16.42');
        fireEvent.change(dialog().getByLabelText(new RegExp(fr.sim_field_start_date)), {target:{value:'2026-12-15'}});
        await userEvent.type(dialog().getByLabelText(fr.sim_field_description), 'Retour');
        await userEvent.click(dialog().getByRole('button', {name:fr.btn_save}));
        await waitFor(() => expect(balance()).toHaveTextContent('483,58 €'));
        await expect(scenario.state.scenarios.at(-1)?.events[0]).toMatchObject({amount:16.42, start_date:'2026-12-15', notes:'Retour'});
        await userEvent.selectOptions(picker, '1');
        await waitFor(() => expect(balance()).toHaveTextContent('379,74 €'));
        await userEvent.selectOptions(picker, '100');
        await waitFor(() => expect(balance()).toHaveTextContent('483,58 €'));
        await userEvent.click(canvas.getByTitle(fr.sim_btn_delete));
        await waitFor(() => expect(balance()).toHaveTextContent('500,00 €'));
        await expect(canvas.queryByRole('checkbox', {name:'Billet'})).not.toBeInTheDocument();
        await menuAction(fr.sim_btn_delete);
        await waitFor(() => expect(picker).toHaveValue('1'));
        await menuAction(fr.sim_btn_delete);
        await userEvent.click(await within(canvasElement.querySelector<HTMLElement>('#simEventsContainer')!).findByRole('button', {name:new RegExp(fr.sim_empty_btn_new_scenario)}));
        await expect(canvas.getByRole('dialog')).toHaveAccessibleName(fr.sim_modal_scenario_title);
        await userEvent.click(dialog().getByRole('button', {name:fr.btn_cancel}));
        await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
    },
};

export const AdvancedPreferences: StoryObj<typeof ConnectedStory> = {
    play: async ({canvas, canvasElement, userEvent}) => {
        await canvas.findByRole('checkbox', {name:'Réparation'});
        const balance = () => canvasElement.querySelector('#simKpiGridContainer .sim-card-val');
        await userEvent.click(canvas.getByRole('button', {name:new RegExp(fr.sim_btn_switch_advanced)}));
        const level = canvas.getByRole('slider', {name:fr.sim_adv_scenario_title});
        await userEvent.click(canvas.getByRole('button', {name:fr.sim_adv_level_hard}));
        await waitFor(() => expect(level).toHaveValue('100'));
        fireEvent.input(level, {target:{value:'45'}});
        await waitFor(() => expect(scenario.state.runs.at(-1)?.scenario_level).toBe(0.45));
        const sources = canvas.getByRole('button', {name:new RegExp(fr.sim_show_details)});
        sources.focus();
        await userEvent.keyboard(' ');
        await expect(sources).toHaveAttribute('aria-expanded','true');
        const details = canvas.getByText(fr.sim_adv_more_settings);
        await userEvent.click(details);
        const outliers = canvas.getByRole('combobox', {name:new RegExp(fr.sim_adv_purchases_label)});
        await userEvent.selectOptions(outliers,'5');
        await userEvent.selectOptions(canvas.getByRole('combobox', {name:new RegExp(fr.sim_adv_income_label)}),'custom');
        const income = canvas.getByRole('spinbutton', {name:fr.sim_adv_income_custom});
        await userEvent.clear(income);
        await userEvent.type(income,'2150');
        await userEvent.tab();
        const inflation = canvas.getByRole('spinbutton', {name:fr.sim_adv_extra_inflation});
        await userEvent.clear(inflation);
        await userEvent.type(inflation,'3.5');
        await userEvent.tab();
        await userEvent.selectOptions(canvas.getByRole('combobox', {name:fr.sim_adv_rhythm_label}),'historical');
        await waitFor(() => expect(scenario.state.runs.at(-1)).toMatchObject({
            income_mode:'custom', custom_income_amount:2150, inflation_rate:0.035,
            outlier_sensitivity:5, scenario_level:0.45, seasonality_mode:'historical',
        }));
        await waitFor(() => expect(scenario.state.config).toMatchObject({
            sim_sources_open:'true', sim_adv_details_open:'true', sim_custom_income:'2150', sim_seasonality_mode:'historical',
        }));
        await userEvent.click(canvas.getByRole('button', {name:'Recharger la simulation'}));
        await waitFor(() => expect(canvas.getByRole('spinbutton', {name:fr.sim_adv_income_custom})).toHaveValue(2150));
        await expect(canvas.getByRole('button', {name:new RegExp(fr.sim_hide_details)})).toHaveAttribute('aria-expanded','true');
        await userEvent.click(canvas.getByRole('button', {name:fr.sim_adv_back_to_recommended}));
        await waitFor(() => expect(scenario.state.runs.at(-1)).toMatchObject({scenario_level:0, income_mode:'auto', inflation_rate:0}));
        await userEvent.selectOptions(canvas.getByLabelText(new RegExp(fr.sim_account_label)), '2');
        await userEvent.click(await canvas.findByRole('button', {name:/16%/}));
        await waitFor(() => expect(balance()).toHaveTextContent('-4,26 €'));
        await userEvent.click(canvas.getByRole('checkbox',{name:'Réparation'}));
        await waitFor(() => expect(balance()).toHaveTextContent('116,00 €'));
        await userEvent.click(canvas.getByRole('button',{name:'↺ ' + fr.sim_btn_reset_effort}));
        await waitFor(() => expect(balance()).toHaveTextContent('100,00 €'));
        await expect(scenario.state.runs.at(-1)?.variable_expense_adjustment_pct).toBe(0);
    },
};
