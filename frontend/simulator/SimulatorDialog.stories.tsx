import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { SimulatorDialog } from './SimulatorDialog';

const t = (key: string) => (fr as Record<string,string>)[key] ?? key;
export default { title: 'Simulateur/Formulaires', component: SimulatorDialog, args: { t, close: fn(), save: fn() },
    decorators: [Story => <><link rel="stylesheet" href="/static/css/views/simulator.css" /><Story /></>],
} satisfies Meta<typeof SimulatorDialog>;
type Story = StoryObj<typeof SimulatorDialog>;
export const Evenement: Story = {
    args: { kind: 'event', today: '2026-12-01', event: null, accounts: [{ id: 4, name: 'Compte' }] },
    play: async ({ canvas, args, userEvent }) => {
        const type = canvas.getByLabelText(fr.sim_field_type);
        await userEvent.selectOptions(type, 'recurring_income');
        const duration = canvas.getByLabelText(fr.sim_field_duration);
        await userEvent.clear(duration);
        await userEvent.type(duration, '8');
        await userEvent.selectOptions(type, 'one_off_income');
        await expect(duration).toHaveValue(1);
        await userEvent.type(canvas.getByLabelText(new RegExp(fr.sim_field_label)), 'Prime');
        await userEvent.selectOptions(canvas.getByLabelText(fr.sim_field_account), '4');
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_save }));
        if (args.kind === 'event') await expect(args.save).toHaveBeenCalledWith({
            label: 'Prime', start_date: '2026-12-01', event_type: 'one_off_income', amount: 1000,
            duration_months: 1, account_id: 4, notes: '', is_active: true,
        });
    },
};
export const ModifierScenario: Story = {
    args: { kind: 'scenario', scenario: { name: 'Travaux', color: '#81aabb' } },
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByRole('dialog')).toHaveAccessibleName(fr.sim_modal_scenario_edit_title);
        await expect(canvas.getByLabelText(new RegExp(fr.sim_field_name))).toHaveValue('Travaux');
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_cancel }));
        await expect(args.close).toHaveBeenCalledOnce();
    },
};
export const ModelesOrganisation: Story = {
    args: { kind: 'presets', lang: 'en', org: true, apply: fn(), presets: [
        { id: 'one', i18n_key: 'p1', name: 'Modèle', name_en: 'Project', desc_en: 'Investment', description: '', color: '#abc' },
        { id: 'two', i18n_key: 'p2', name: 'Personnel', description: '', color: '#acb', personal_only: true },
    ] },
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.queryByText('Personnel')).toBeNull();
        await userEvent.click(canvas.getByText('Project'));
        if (args.kind === 'presets') await expect(args.apply).toHaveBeenCalledWith('one');
    },
};
