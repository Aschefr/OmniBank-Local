import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { AutomationSettings } from './AutomationSettings';

export default { title: 'Auto-Pilote/Automatismes', component: AutomationSettings, args: {
    t: key => (fr as Record<string,string>)[key] ?? key, change: fn(),
    status: { is_enabled: true, managed_subtoggles: { auto_reconcile_transactions: true } },
} } satisfies Meta<typeof AutomationSettings>;
export const Automatismes: StoryObj<typeof AutomationSettings> = {
    play: async ({ canvas, args, userEvent }) => {
        const options = canvas.getAllByRole('checkbox');
        await expect(options).toHaveLength(15);
        await expect(canvas.getByText('1/5')).toBeVisible();
        const reconcile = canvas.getByRole('checkbox', { name: fr.autopilot_subtoggle_auto_reconcile_transactions });
        await expect(reconcile).toBeChecked();
        await userEvent.click(reconcile.closest('label')!);
        await expect(args.change).toHaveBeenCalledWith('auto_reconcile_transactions', false);
    },
};
