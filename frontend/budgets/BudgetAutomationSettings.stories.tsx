import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import type { HistoryItem } from './BudgetHistory';
import { BudgetAutomationSettings } from './BudgetAutomationSettings';

const initial = {
    enable_budget_creation_suggestions: 'true', auto_create_budget_envelopes: 'true',
    enable_budget_recalibration_suggestions: 'true', auto_apply_budget_suggestions: 'true',
    budget_minimum_threshold: '1', budget_suggestion_engine: 'ai',
};
const meta = {
    title: 'Budgets/Automation settings', component: BudgetAutomationSettings,
    args: {
        initial, active: true, isAiEnabled: false, configured: true, cold: true, count: 2,
        recent: async (): Promise<HistoryItem[]> => [], relative: () => '', probe: fn(async () => true), analyze: fn(), history: fn(), close: fn(), save: fn(async () => { })
    },
} satisfies Meta<typeof BudgetAutomationSettings>;
export default meta;

export const SaveWithDisabledParents: StoryObj<typeof meta> = {
    play: async ({ canvas, userEvent, args }) => {
        const [create, automatic, recalibrate, apply] = canvas.getAllByRole('checkbox');
        await userEvent.click(create);
        await userEvent.click(recalibrate);
        await expect(automatic).toBeDisabled();
        await expect(apply).toBeDisabled();
        await expect(canvas.getAllByRole('radio')[1]).toBeDisabled();
        const threshold = canvas.getByRole('spinbutton');
        await userEvent.clear(threshold);
        await userEvent.type(threshold, '12');
        await userEvent.click(canvas.getByRole('button', { name: /Enregistrer|Save|btn_save/i }));
        await expect(args.save).toHaveBeenCalledWith({
            ...initial, enable_budget_creation_suggestions: 'false',
            auto_create_budget_envelopes: 'false', enable_budget_recalibration_suggestions: 'false',
            auto_apply_budget_suggestions: 'false', budget_suggestion_engine: 'deterministic', budget_minimum_threshold: '12'
        }, args.close);
    },
};
export const RecentActions: StoryObj<typeof meta> = {
    args: { isAiEnabled: true, recent: async () => [{ decision_id: 31, type: 'creation', name: 'Tram <local>', amount: 12.45 }] },
    play: async ({ canvas, userEvent }) => {
        const toggle = canvas.getByRole('button', { expanded: false });
        toggle.focus();
        await userEvent.keyboard('{Enter}');
        await expect(await canvas.findByText('Tram <local>')).toBeVisible();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    },
};
