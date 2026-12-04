import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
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
        await expect(canvas.getByText('1/4')).toBeVisible();
        const reconcile = canvas.getByRole('checkbox', { name: fr.autopilot_subtoggle_auto_reconcile_transactions });
        await expect(reconcile).toBeChecked();
        await userEvent.click(reconcile.closest('label')!);
        await expect(args.change).toHaveBeenCalledWith('auto_reconcile_transactions', false);
    },
};


export const AlwaysAvailable: StoryObj<typeof AutomationSettings> = {
    args:{status:{is_enabled:true, managed_subtoggles:{bank_auto_sync_enabled:true,enable_budget_creation_suggestions:true,
        enable_budget_recalibration_suggestions:true}}},
    play:async ({canvas,userEvent,args}) => {
        const group=canvas.getByText(fr.autopilot_cat_always).closest<HTMLElement>('.ap-automation-group')!;
        await expect(within(group).getByText('3/3')).toBeVisible();
        await expect(within(group).getByText(fr.autopilot_cat_always_desc)).toBeVisible();
        await expect(within(group).queryByText(fr.autopilot_badge_driven)).toBeNull();
        await userEvent.click(within(group).getByRole('checkbox',{name:fr.autopilot_subtoggle_bank_auto_sync_enabled}));
        await expect(args.change).toHaveBeenCalledWith('bank_auto_sync_enabled',false);
    },
};
