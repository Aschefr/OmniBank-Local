import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { DecisionActions, decisionButtons, type DecisionActionSource } from './DecisionActions';

export default {
    title: 'Auto-Pilote/Actions de décision',
    component: DecisionActions,
    args: {
        id: 42,
        undone: false,
        t: (key) => (fr as Record<string, string>)[key] ?? key,
        run: fn(),
        buttons: decisionButtons({ action: 'AUTO_COMMIT', decision_type: 'new_entry', entity_type: 'transaction' }),
    },
} satisfies Meta<typeof DecisionActions>;

function mutation(source: DecisionActionSource, title: string, command: string): StoryObj<typeof DecisionActions> {
    return {
        args: { buttons: decisionButtons(source) },
        play: async ({ canvas, userEvent, args }) => {
            await userEvent.click(canvas.getByTitle(title));
            await expect(args.run).toHaveBeenCalledWith(command, 42);
        },
    };
}

export const Delier = mutation(
    { action: 'LINKED_MANUAL', decision_type: 'reconcile', entity_type: 'transaction' },
    fr.autopilot_feed_btn_unlink_manual_title,
    'unlinkManualForecast',
);
export const Depointer = mutation(
    { action: 'AUTO_COMMIT', decision_type: 'reconciliation', entity_type: 'transaction' },
    fr.autopilot_feed_btn_unpoint_title,
    'unpointDecision',
);
export const Retablir = mutation(
    { action: 'AUTO_SKIPPED_UNRECONCILED', decision_type: 'recurrence_skip' },
    fr.autopilot_feed_btn_restore_recurrence_title,
    'rollbackDecision',
);
export const Annulee: StoryObj<typeof DecisionActions> = {
    args: { undone: true },
    play: async ({ canvas }) => {
        await expect(canvas.getAllByRole('button')).toHaveLength(1);
        await expect(canvas.getByText(fr.autopilot_feed_badge_undone)).toBeVisible();
    },
};

export const ReopenSeries = mutation(
    {action:'AUTO_CLOSED_SKIPPED',decision_type:'recurrence_close'},
    fr.autopilot_feed_btn_reopen_recurrence_title,
    'rollbackDecision',
);
