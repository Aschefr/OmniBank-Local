import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { OperationLinkPanel } from './OperationLinkPanel';

const row = {
    id: 71, type: 'expense_var', description: 'Tram "A" <local>', category: 'Tickets', amount: -12.45, planned_amount: -10.01,
    holds_bank_line: true, date_operation: '2026-01-04'
};
const meta = {
    title: 'Transactions/Forecast linking', component: OperationLinkPanel, args: {
        search: async () => [row], t: key => (fr as Record<string, string>)[key] || key, save: fn(async () => { }),
        current: () => ({ description: 'Billet <test>', amount: '12.45' }),
    }
} satisfies Meta<typeof OperationLinkPanel>;
export default meta;
export const KeepForecastAmount: StoryObj<typeof OperationLinkPanel> = {
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.click(canvas.getByRole('button', { name: /Rechercher/ }));
        await userEvent.click(await canvas.findByRole('button', { name: 'Choisir' }));
        await expect(canvas.getByText('« Tram "A" <local> »')).toBeVisible();
        await userEvent.click(canvas.getAllByRole('button', {name:/^Annuler$/}).at(-1)!);
        await expect(canvas.queryByText('« Tram "A" <local> »')).toBeNull();
        await expect(args.save).not.toHaveBeenCalled();
        await userEvent.click(await canvas.findByRole('button', {name:'Choisir'}));
        await userEvent.click(canvas.getByRole('checkbox'));
        await userEvent.click(canvas.getByRole('button', { name: /Confirmer la liaison/ }));
        await expect(args.save).toHaveBeenCalledWith(71, -10.01, false);
    },
};
const retrySearch=fn(async()=>[row]);
export const RetrySearch: StoryObj<typeof OperationLinkPanel> = {
    args: { search: retrySearch },
    play: async ({ canvas, userEvent }) => {
        retrySearch.mockRejectedValueOnce(Error('indisponible')).mockResolvedValue([row]);
        await userEvent.click(canvas.getByRole('button', { name: /Rechercher/ }));
        await expect(await canvas.findByText('Erreur de recherche')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Actualiser' }));
        await expect(await canvas.findByRole('button', { name: 'Choisir' })).toBeVisible();
    },
};

export const SuggestionsFollowSearch: StoryObj<typeof OperationLinkPanel> = {
    args: { search: async query => query ? [{...row, id: 72, description: 'Bus', planned_amount: -21.05}] : [row] },
    play: async ({canvas, canvasElement, userEvent, args}) => {
        const open = canvas.getByRole('button', {name: /Rechercher/});
        await userEvent.click(open);
        await expect(open).toHaveAttribute('aria-expanded', 'true');
        await userEvent.click(await canvas.findByRole('button', {name: 'Choisir'}));
        const confirm = canvas.getByRole('button', {name: /Confirmer la liaison/});
        await expect(confirm).toBeVisible();
        await userEvent.type(canvas.getByPlaceholderText('Filtrer par libellé ou montant...'), 'Bus');
        await expect(confirm).not.toBeVisible();
        await canvas.findByText('Bus');
        await expect(canvas.queryByText(row.description)).toBeNull();
        await userEvent.click(open);
        await expect(open).toHaveAttribute('aria-expanded', 'false');
        await expect(canvasElement.querySelector('#op_link_panel')).not.toBeVisible();
        await userEvent.click(open);
        await expect(await canvas.findByText(row.description)).toBeVisible();
        await expect(args.save).not.toHaveBeenCalled();
    },
};
