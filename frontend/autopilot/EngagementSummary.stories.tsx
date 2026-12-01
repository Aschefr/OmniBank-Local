import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { EngagementSummary } from './EngagementSummary';

export default { title: 'Auto-Pilote/Résumé de mission', component: EngagementSummary, args: {
    t: key => (fr as Record<string,string>)[key] ?? key, close: fn(),
    status: { preset: 'custom', bank_auto_sync_enabled: true, threshold: 93, managed_subtoggles: { one: true, two: true } },
} } satisfies Meta<typeof EngagementSummary>;

export const Mission: StoryObj<typeof EngagementSummary> = {
    play: async ({canvas, args, userEvent}) => {
        await waitFor(() => expect(canvas.getByText(fr.autopilot_preset_custom.replace('{active}', '2'))).toBeVisible());
        await expect(canvas.getByText(/93%/)).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name: fr.autopilot_hud_close_title}));
        await waitFor(() => expect(args.close).toHaveBeenCalledTimes(1));
    },
};
