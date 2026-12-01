import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { ScenarioEvents } from './ScenarioEvents';

export default { title: 'Simulateur/Événements', decorators: [Story => <div id="simulatorRoot"><link rel="stylesheet" href="/static/css/views/simulator.css" /><Story /></div>], component: ScenarioEvents, args: {
    t: key => (fr as Record<string,string>)[key] ?? key, accounts: [{ id: 1, name: 'Livret' }],
    add: fn(), edit: fn(), remove: fn(), toggle: fn(), create: fn(), presets: fn(),
} } satisfies Meta<typeof ScenarioEvents>;
type Story = StoryObj<typeof ScenarioEvents>;
export const SansScenario: Story = {
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.click(canvas.getByRole('button', { name: new RegExp(fr.sim_empty_btn_presets) }));
        await expect(args.presets).toHaveBeenCalled();
    },
};
export const Depense: Story = {
    args: { scenario: { events: [{ id: 9, label: 'Achat', start_date: '2026-12-15', duration_months: 6,
        event_type: 'one_off_expense', account_id: 1, is_active: true, amount: 15.03 }] } },
    play: async ({ canvas, userEvent, args }) => {
        await expect(canvas.getByText('-15,03 €')).toBeVisible();
        await expect(canvas.getByText(/Livret/)).toBeVisible();
        await userEvent.click(canvas.getByRole('checkbox', { name: 'Achat' }));
        await expect(args.toggle).toHaveBeenCalledWith(9, false);
        await userEvent.click(canvas.getByTitle(fr.sim_btn_edit));
        await expect(args.edit).toHaveBeenCalledWith(9);
    },
};
