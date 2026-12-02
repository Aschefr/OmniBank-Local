import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { RecurrenceReview } from './MaintenanceReview';

const groups = [41, 42].map(id => ({
    template_id: id, template_description: 'Club <' + id + '>', fallback_amount: 12.45,
    transactions: [{ id: id + 10, description: 'Billet ' + id, category: 'Sport', date_operation: '2026-02-10', amount: 0 }]
}));
const meta = {
    title: 'Settings/Maintenance recurrence review', component: RecurrenceReview, args: {
        kind: 'convert', count: 2, groups, t: key => (fr as Record<string, string>)[key] || key, money: n => n.toFixed(2) + ' €',
        finish: fn(), closeTemplate: fn(async () => true),
    }
} satisfies Meta<typeof RecurrenceReview>;
export default meta;
export const CloseThenConvert: StoryObj<typeof RecurrenceReview> = {
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.click(canvas.getAllByRole('button', { name: /Fermer/ })[0]);
        await expect(canvas.queryByText('Club <41>')).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_confirm }));
        await expect(args.finish).toHaveBeenCalledWith([52]);
    },
};
export const SelectOrphans: StoryObj<typeof RecurrenceReview> = {
    args: { kind: 'orphan' },
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.click(canvas.getAllByRole('checkbox')[0]);
        await userEvent.click(canvas.getByRole('checkbox', { name: /Billet 42/ }));
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_confirm }));
        await expect(args.finish).toHaveBeenCalledWith([52]);
    },
};
