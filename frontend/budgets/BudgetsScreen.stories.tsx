import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { BudgetsScreen } from './BudgetsScreen';

export default { title: 'Écrans/Budgets', component: BudgetsScreen, args: {
    org: false, t: key => (fr as Record<string,string>)[key] ?? key, back: fn(),
    actions: { selectedCategories: [], showAddForm: fn(), openBudgetAutomationsModal: fn(), openSuggestions: fn(),
        openDisplayPrefs: fn(), openBulkDelete: fn(), closeUnifiedModal: fn(), showEditSection: fn(), toggleType: fn(),
        onPeriodChange: fn(), renderCatCheckboxes: fn(), toggleCloseFromModal: fn(), hideEditSection: fn(), saveForm: fn() },
} } satisfies Meta<typeof BudgetsScreen>;
export const Tools: StoryObj<typeof BudgetsScreen> = {
    play: async ({ canvas, args, userEvent }) => {
        const tools = canvas.getByRole('button', { name: fr.bv_tools });
        await userEvent.click(tools);
        await expect(tools).toHaveAttribute('aria-expanded','true');
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('menu')).toBeNull();
        await userEvent.click(tools);
        await userEvent.click(canvas.getByRole('menuitem', { name: fr.bv_prefs_menu }));
        await expect(args.actions.openDisplayPrefs).toHaveBeenCalledOnce();
        await expect(tools).toHaveAttribute('aria-expanded','false');
    },
};
