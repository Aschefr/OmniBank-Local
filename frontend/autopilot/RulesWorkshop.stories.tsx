import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { RulesWorkshop } from './RulesWorkshop';

export default { title: 'Auto-Pilote/Règles apprises', component: RulesWorkshop, args: {
    t: key => (fr as Record<string,string>)[key] ?? key, initiallyCollapsed: true, persist: fn(),
    rules: Array.from({ length: 16 }, (_, i) => ({ id: i + 1, raw_pattern: 'CB ' + (i + 1), clean_description: 'Marchand ' + (i + 1),
        category: 'Courses', is_manual: i === 0 })),
} } satisfies Meta<typeof RulesWorkshop>;
export const Atelier: StoryObj<typeof RulesWorkshop> = {
    play: async ({ canvas, userEvent, args }) => {
        const section = canvas.getByRole('button');
        await expect(section).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(section);
        await expect(args.persist).toHaveBeenCalledWith(false);
        await expect(canvas.getByText('Marchand 15')).toBeVisible();
        await expect(canvas.queryByText('Marchand 16')).toBeNull();
        await expect(canvas.getByText(fr.autopilot_rule_manual)).toBeVisible();
        await expect(section).toHaveTextContent('16');
        section.focus();
        await userEvent.keyboard('[Space]');
        await expect(section).toHaveAttribute('aria-expanded','false');
        await userEvent.keyboard('{Enter}');
        await expect(section).toHaveAttribute('aria-expanded','true');
    },
};
