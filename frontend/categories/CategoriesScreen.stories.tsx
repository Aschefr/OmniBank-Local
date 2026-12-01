import { useMemo } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { CategoriesScreen } from './CategoriesScreen';
import type { Category, CategoryServices } from './types';

const sample: Category[] = [
    { id: 1, name: 'Alimentation', type: 'expense_var', is_closed: false },
    { id: 2, name: 'Transport', type: 'expense_var', is_closed: true },
    { id: 3, name: 'Salaire', type: 'income', is_closed: false },
];

function Example({ empty }: { empty: boolean }) {
    const services = useMemo((): CategoryServices => {
        let rows = empty ? [] : [...sample];
        let nextId = 4;
        const labels: Record<string, string> = {};
        const t = (key: string) => (fr as Record<string, string>)[key] ?? key;
        return {
            t, typeLabel: type => labels['type_label_' + type] || t('type_' + type),
            matches: (name, query) => name.toLowerCase().includes(query.toLowerCase()),
            list: async () => rows,
            create: async data => {
                rows = [...rows, { ...data, id: nextId++, is_closed: false }];
                return { action_id: 0 };
            },
            update: async (id, data) => {
                rows = rows.map(row => row.id === id ? { id, ...data } : row);
                return { action_id: 0 };
            },
            remove: async id => {
                rows = rows.filter(row => row.id !== id);
                return { action_id: 0 };
            },
            saveLabels: async values => { Object.assign(labels, values); },
            notify: fn(), message: fn(), openAutomations: fn(),
        };
    }, [empty]);
    return <CategoriesScreen services={services} />;
}

export default { title: 'Écrans/Catégories', component: Example } satisfies Meta<typeof Example>;
type Story = StoryObj<typeof Example>;
export const Populated: Story = {
    args: { empty: false },
    play: async ({ canvas, userEvent }) => {
        const name = await canvas.findByText('Alimentation');
        const row = within(name.closest('tr')!);
        await userEvent.click(row.getByTitle(fr.tooltip_edit));
        const dialog = within(canvas.getByRole('dialog'));
        const input = dialog.getByRole('textbox');
        await userEvent.clear(input);
        await userEvent.type(input, 'Épicerie');
        await userEvent.click(dialog.getByRole('button', { name: fr.btn_save }));
        await expect(await canvas.findByText('Épicerie')).toBeVisible();
        await userEvent.type(canvas.getByRole('searchbox'), 'Salaire');
        await expect(canvas.queryByText('Épicerie')).toBeNull();
        await expect(canvas.getByText('Salaire')).toBeVisible();
    },
};
export const Empty: Story = {
    args: { empty: true },
    play: async ({ canvas, userEvent }) => {
        await expect(await canvas.findAllByText(fr.cat_empty_list)).toHaveLength(5);
        await userEvent.type(canvas.getByPlaceholderText(fr.cat_name_ph), 'Transport');
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_add }));
        await expect(await canvas.findByText('Transport')).toBeVisible();
    },
};
