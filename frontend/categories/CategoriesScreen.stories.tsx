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

const openAutomations = fn();
const reallocate = fn();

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
            remove: async (id, target) => {
                reallocate(id, target);
                rows = rows.filter(row => row.id !== id);
                return { action_id: 0 };
            },
            saveLabels: async values => { Object.assign(labels, values); },
            notify: fn(), message: fn(), openAutomations,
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

export const TypesAndAutomation: Story = {
    args: { empty: false },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByTitle(fr.smart_label_automations_title));
        await expect(openAutomations).toHaveBeenCalled();
        const label = canvas.getByPlaceholderText(fr.type_income);
        await userEvent.clear(label);
        await userEvent.type(label, 'Recettes');
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_save_names }));
        const select = canvas.getByRole('combobox');
        await userEvent.selectOptions(select, within(select).getByRole('option', { name: 'Recettes' }));
        const name = canvas.getByPlaceholderText(fr.cat_name_ph);
        await userEvent.type(name, 'Prime{Enter}');
        const added = await canvas.findByText('Prime');
        await expect(added.closest('section')).toHaveAttribute('data-cat-type', 'income');
        await expect(name).toHaveValue('');
        await userEvent.click(within(added.closest('tr')!).getByTitle(fr.tooltip_edit));
        const dialog = within(canvas.getByRole('dialog'));
        await userEvent.selectOptions(dialog.getByRole('combobox'), 'neutral');
        await userEvent.click(dialog.getByRole('button', { name: fr.btn_save }));
        await expect((await canvas.findByText('Prime')).closest('section')).toHaveAttribute('data-cat-type', 'neutral');
    },
};

export const DeletionAndCancellation: Story = {
    args: { empty: false },
    play: async ({ canvas, userEvent }) => {
        const row = within((await canvas.findByText('Transport')).closest('tr')!);
        await userEvent.click(row.getByTitle(fr.cat_action_reopen));
        await userEvent.click(await row.findByTitle(fr.cat_action_close));
        await row.findByTitle(fr.cat_action_reopen);
        const remove = row.getByTitle(fr.tooltip_delete);
        for (const method of ['cancel', 'backdrop', 'escape']) {
            await userEvent.click(remove);
            const dialog = canvas.getByRole('dialog');
            if (method === 'cancel') await userEvent.click(within(dialog).getByRole('button', { name: fr.btn_cancel }));
            else if (method === 'backdrop') await userEvent.click(dialog);
            else await userEvent.keyboard('{Escape}');
            await expect(canvas.queryByRole('dialog')).toBeNull();
            await expect(remove).toHaveFocus();
        }
        await userEvent.keyboard('{Enter}');
        const dialog = within(await canvas.findByRole('dialog'));
        await userEvent.selectOptions(dialog.getByRole('combobox'), 'Alimentation');
        await userEvent.click(dialog.getByRole('button', { name: fr.btn_delete }));
        await expect(reallocate).toHaveBeenCalledWith(2, 'Alimentation');
        await expect(canvas.queryByText('Transport')).toBeNull();
    },
};

export const PhoneActions: Story = {
    args: { empty: false },
    beforeEach: () => {
        const match = window.matchMedia.bind(window);
        const original = window.matchMedia;
        window.matchMedia = query => query === '(max-width: 768px)'
            ? new Proxy(match(query), { get: (target, key) => key === 'matches' || Reflect.get(target, key, target) })
            : match(query);
        return () => { window.matchMedia = original; };
    },
    play: async ({ canvas, userEvent }) => {
        const category = await canvas.findByText('Transport');
        await userEvent.click(category);
        const menu = within(await within(document.body).findByRole('menu'));
        await userEvent.click(menu.getByRole('menuitem', { name: fr.tooltip_delete }));
        await expect(canvas.getByRole('dialog')).toHaveTextContent('Transport');
        await userEvent.click(within(canvas.getByRole('dialog')).getByRole('button', { name: fr.btn_cancel }));
        await expect(canvas.queryByRole('dialog')).toBeNull();
        await expect(within(document.body).queryByRole('menu')).toBeNull();
    },
};
