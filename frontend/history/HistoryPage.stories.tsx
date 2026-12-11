import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { HistoryPage, type HistoryServices } from './HistoryPage';
import type { HistoryAction } from './model';

const action: HistoryAction = {
    id: 1, entity_id: 8, entity_type: 'transaction', action_type: 'UPDATE',
    timestamp: '2026-02-11T12:00:00', user_name: 'Camille', is_undone: false,
    previous_state: JSON.stringify({ description: 'Transport', amount: 12.05, from_account_id: 3 }),
    new_state: JSON.stringify({ description: 'Transport', amount: 19.95, from_account_id: 3 }),
};
const services: HistoryServices = {
    list: async () => [action], t: key => (fr as Record<string, string>)[key] ?? key, lang: 'fr',
    references: async () => ({ accounts: [{ id: 3, type: 'bank', name: 'Courant' }], budgets: [], recurrences: [] }),
    undo: fn(), purge: fn(), report: fn(),
};
export default { title: 'Écrans/Historique des actions', component: HistoryPage, args: { services } } satisfies Meta<typeof HistoryPage>;
type Story = StoryObj<typeof HistoryPage>;

export const Empty: Story = {
    args: { services: { ...services, list: async () => [] } },
    play: async ({ canvas }) => {
        await expect(await canvas.findByRole('cell', { name: fr.history_no_actions })).toBeVisible();
        await expect(canvas.getByRole('button', { name: /Suivant/ })).toBeDisabled();
    },
};

export const CompareChanges: Story = {
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: fr.history_detail_btn }));
        const dialog = within(canvas.getByRole('dialog'));
        await expect(await dialog.findByText('12,05 €')).toBeVisible();
        await expect(dialog.getByText('19,95 €')).toBeVisible();
        await userEvent.click(dialog.getByRole('button', { name: fr.history_show_unchanged }));
        await expect(dialog.getAllByText('Courant (bank)')).toHaveLength(2);
        await userEvent.click(dialog.getByRole('button', { name: fr.btn_close }));
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};

export const BrowseAndPurge: Story = {
    args:{services:{...services, list:async offset => Array.from({length:offset ? 1 : 50},(_,index) =>
        ({...action, id:offset+index+1, user_name:'Camille '+(offset+index+1)}))}},
    play:async ({canvas, userEvent, args}) => {
        await canvas.findByText('Camille 50', {selector:'td'});
        await userEvent.click(canvas.getByRole('button',{name:/Suivant/}));
        await canvas.findByText('Camille 51', {selector:'td'});
        await expect(canvas.getByRole('button',{name:/Suivant/})).toBeDisabled();
        await userEvent.click(canvas.getByRole('button',{name:/Précédent/}));
        const row = (await canvas.findByText('Camille 1',{selector:'td'})).closest('tr')!;
        await userEvent.click(within(row).getByRole('button',{name:fr.history_undo_btn}));
        await expect(args.services.undo).toHaveBeenCalledWith(1);
        const purge = canvas.getByRole('button',{name:fr.history_purge_btn});
        await userEvent.click(purge);
        await expect(within(canvas.getByRole('dialog')).getByRole('button',{name:fr.btn_cancel})).toHaveFocus();
        await userEvent.keyboard('{Escape}');
        await expect(args.services.purge).not.toHaveBeenCalled();
        await expect(purge).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_confirm}));
        await waitFor(() => expect(canvas.queryByRole('dialog')).not.toBeInTheDocument());
        await expect(args.services.purge).toHaveBeenCalledTimes(1);
    },
};
