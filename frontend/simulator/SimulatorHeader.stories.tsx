import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { SimulatorHeader } from './SimulatorHeader';

export default { title: 'Simulateur/Commandes', decorators: [Story => <div id="simulatorRoot"><link rel="stylesheet" href="/static/css/views/simulator.css" /><Story /></div>], component: SimulatorHeader, args: {
    t: key => (fr as Record<string,string>)[key] ?? key,
    accounts: [{ id: 2, name: 'Livret' }], accountId: null, horizonMonths: 36, simMode: 'recommended',
    scenarios: [{ id: 7, name: 'Projet', color: '#acf', events: [{ is_active: true }, { is_active: false }] }], activeScenarioId: 7,
    setSimMode: fn(), onScenarioChange: fn(), onHorizonChange: fn(), onAccountChange: fn(), openPresetsModal: fn(),
    openNewScenarioModal: fn(), duplicateScenario: fn(), deleteScenario: fn(), openEditScenarioModal: fn(),
} } satisfies Meta<typeof SimulatorHeader>;

export const Controls: StoryObj<typeof SimulatorHeader> = {
    play: async ({ canvas, userEvent, args }) => {
        await expect(canvas.getByRole('option', { name: /Projet \(1 / })).toHaveValue('7');
        await userEvent.selectOptions(canvas.getByLabelText(new RegExp(fr.sim_horizon_label)), '120');
        await expect(args.onHorizonChange).toHaveBeenCalledWith('120');
        await userEvent.selectOptions(canvas.getByLabelText(new RegExp(fr.sim_account_label)), '2');
        await expect(args.onAccountChange).toHaveBeenCalledWith('2');
        const menu = canvas.getByTitle(fr.sim_scenario_actions);
        await userEvent.click(menu);
        await expect(menu).toHaveAttribute('aria-expanded', 'true');
        await userEvent.click(canvas.getByRole('button', { name: new RegExp(fr.sim_btn_duplicate) }));
        await expect(args.duplicateScenario).toHaveBeenCalledWith(7);
        await userEvent.click(menu);
        canvas.getByRole('button', {name: new RegExp(fr.sim_btn_edit)}).focus();
        await userEvent.keyboard('{Escape}');
        await expect(menu).toHaveFocus();
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        await userEvent.keyboard(' ');
        await expect(menu).toHaveAttribute('aria-expanded', 'true');
        await userEvent.click(canvas.getByRole('heading'));
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
    },
};
