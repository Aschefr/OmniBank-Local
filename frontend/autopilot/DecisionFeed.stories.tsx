import { decisionButtons } from './DecisionActions';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { DecisionFeed, decisionParams } from './DecisionFeed';

export default {
    title: 'Auto-Pilote/Journal des décisions',
    component: DecisionFeed,
    args: {
        query: { page: 1, filter: '', showUndone: true },
        total: 51,
        pageSize: 25,
        batches: [],
        lang: 'fr',
        change: fn(),
        restore: fn(),
        rollback: fn(),
        openTransaction: fn(),
        runDecision: fn(),
        t: (key) => (fr as Record<string, string>)[key] ?? key,
    },
} satisfies Meta<typeof DecisionFeed>;

export const Filtrage: StoryObj<typeof DecisionFeed> = {
    play: async ({ canvas, args, userEvent }) => {
        await expect(
            canvas.getByText(
                fr.autopilot_feed_pagination_info
                    .replace('{page}', '2')
                    .replace('{totalPages}', '3')
                    .replace('{total}', '51'),
            ),
        ).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_feed_pagination_next }));
        await expect(args.change).toHaveBeenLastCalledWith({ ...args.query, page: 2 });
        for (const [filter, param] of [
            ['type:new_entry', 'decision_type'],
            ['action:AUTO_COMMIT', 'action'],
        ]) {
            await userEvent.selectOptions(canvas.getByRole('combobox'), filter);
            const query = { ...args.query, page: 0, filter };
            await expect(args.change).toHaveBeenLastCalledWith(query);
            await expect(decisionParams(query, 25).get(param)).toEqual(filter.split(':')[1]);
        }
        await userEvent.click(canvas.getByRole('checkbox'));
        await expect(args.change).toHaveBeenLastCalledWith({ page: 0, filter:'action:AUTO_COMMIT', showUndone: false });
        await expect(canvas.getByRole('checkbox')).not.toBeChecked();
    },
};
export const Vide: StoryObj<typeof DecisionFeed> = {
    args: { total: 0, query: { page: 0, filter: '', showUndone: true } },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('button', { name: fr.autopilot_feed_pagination_next })).toBeDisabled();
        await expect(canvas.getByRole('button', { name: fr.autopilot_feed_pagination_prev })).toBeDisabled();
    },
};

export const Lot: StoryObj<typeof DecisionFeed> = {
    args: {
        batches: [
            {
                id: '123456789',
                rows: [
                    {
                        id: 71,
                        label: 'Marchand',
                        category: 'Courses',
                        color: '#3366ff',
                        status: 'Confirmé',
                        badge: 'badge-blue',
                        tooltip: 'Confirmé',
                        score: 92,
                        amount: { text: '-5,30 €', struck: false },
                        amountColor: 'inherit',
                        undone: false,
                        edited: false,
                        buttons: decisionButtons({
                            action: 'AUTO_COMMIT',
                            decision_type: 'new_entry',
                            entity_type: 'transaction',
                        }),
                        details: {
                            d: {
                                account_name: 'Principal',
                                action: 'AUTO_COMMIT',
                                decision_type: 'new_entry',
                                amount: -5.3,
                            },
                            lang: 'fr',
                            events: [],
                        },
                    },
                ],
                restoreId: 'avant',
                undone: false,
            },
        ],
    },
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.click(canvas.getByRole('button',{name:fr.autopilot_restore_points_btn}));
        await expect(args.restore).toHaveBeenCalledWith();
        const row = canvas.getByRole('button', { name: /Marchand/ });
        row.focus();
        await userEvent.keyboard('{Enter}');
        await expect(row).toHaveAttribute('aria-expanded', 'true');
        await expect(canvas.getByText('Principal')).toBeVisible();
        await userEvent.click(canvas.getByTitle(fr.autopilot_feed_btn_rollback_title));
        await expect(args.runDecision).toHaveBeenCalledWith('rollbackDecision', 71);
        await expect(row).toHaveAttribute('aria-expanded', 'true');
        const code = canvas.getByText('#12345678');
        const card = code.closest('.ap-batch-card');
        await userEvent.click(code);
        await expect(card).toHaveClass('collapsed');
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_feed_collapse_batches }));
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_feed_expand_batches }));
        await expect(card).not.toHaveClass('collapsed');
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_restore_btn }));
        await expect(args.restore).toHaveBeenCalledWith('avant');
        await userEvent.click(canvas.getByTitle(fr.autopilot_inspect_item));
        await expect(args.runDecision).toHaveBeenCalledWith('inspectDecisionEntity',71);
        await userEvent.click(canvas.getByTitle(fr.autopilot_feed_btn_override_title));
        await expect(args.runDecision).toHaveBeenCalledWith('editDecision',71);
        await userEvent.click(canvas.getByRole('button',{name:fr.autopilot_feed_batch_rollback}));
        await expect(args.rollback).toHaveBeenCalledWith('123456789',expect.any(HTMLButtonElement));

    },
};

export const MobileActions:StoryObj<typeof DecisionFeed> = {
    args:Lot.args,
    decorators:[Story => <div className="pilot-phone-story"><style>{".pilot-phone-story .ap-mrow,.pilot-phone-story .ap-mbatch-head{display:flex}"}</style><Story/></div>],
    play:async ({canvasElement,userEvent,args}) => {
        const body=within(canvasElement.ownerDocument.body);
        const batch=canvasElement.querySelector<HTMLButtonElement>('.ap-mbatch-head .ap-mbtn-more')!;
        const row=canvasElement.querySelector<HTMLButtonElement>('.ap-mrow .ap-mbtn-more')!;
        await userEvent.click(batch);
        await expect(body.getByRole('menuitem',{name:fr.autopilot_feed_batch_rollback})).toBeInTheDocument();
        await userEvent.click(body.getByRole('menuitem',{name:fr.autopilot_restore_btn}));
        await expect(args.restore).toHaveBeenCalledWith('avant');
        await userEvent.click(row);
        await expect(body.getByRole('menu')).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        await expect(body.queryByRole('menu')).not.toBeInTheDocument();
        await expect(row).toHaveFocus();
    },
};
