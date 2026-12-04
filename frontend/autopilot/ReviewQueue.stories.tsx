import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { ReviewQueue } from './ReviewQueue';

export default {
    title: 'Auto-Pilote/Opérations à vérifier',
    component: ReviewQueue,
    args: {
        t: (key) => (fr as Record<string, string>)[key] ?? key,
        date: (value) => value,
        money: (value) => value.toFixed(2) + ' €',
        validate: fn(async () => {}),
        link: fn(async () => {}),
        edit: fn(),
        statement: fn(),
        items: [
            {
                id: 5,
                date_operation: '2026-12-01',
                amount: -35.05,
                type: 'expense_var',
                ai_pending: true,
                bank_amount: -35.05,
                forecast_amount: -36,
                description: 'Courses',
                raw_description: 'CB SUPERMARCHE',
                confidence_score: 79.6,
                candidate_forecasts: [{ id: 23, description: 'Prévision', amount: 36 }],
            },
        ],
    },
} satisfies Meta<typeof ReviewQueue>;

export const AvecPrevision: StoryObj<typeof ReviewQueue> = {
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByRole('status')).toHaveTextContent(fr.autopilot_review_ai_banner_one);
        const link = () =>
            canvas.queryByRole('button', { name: fr.autopilot_review_btn_link_short }) ??
            canvas.getByRole('button', { name: fr.autopilot_review_btn_link_action });
        await userEvent.click(link());
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_cancel }));
        await expect(args.link).not.toHaveBeenCalled();
        await userEvent.click(link());
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_review_btn_link_confirm }));
        await expect(args.link).toHaveBeenCalledWith(5, 23);
        await userEvent.click(canvas.getAllByTitle(fr.autopilot_review_btn_edit)[0]);
        await expect(args.edit).toHaveBeenCalledWith(5);
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_review_btn_confirm }));
        await expect(args.validate).toHaveBeenCalledWith(5);
    },
};

export const Vide: StoryObj<typeof ReviewQueue> = {
    args: { items: [] },
    play: async ({ canvas, args, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_view_last_statement_btn }));
        await expect(args.statement).toHaveBeenCalledOnce();
    },
};

export const NouvelleSuggestion: StoryObj<typeof ReviewQueue> = {
    render: function RefreshingQueue(args) {
        const [forecastId, setForecastId] = useState(23);
        const items = (args.items ?? []).map((item) => ({
            ...item,
            candidate_forecasts: [{ id: forecastId, description: 'Prévision ' + forecastId, amount: 36 }],
        }));
        return (
            <>
                <button onClick={() => setForecastId(24)}>Actualiser la suggestion</button>
                <ReviewQueue {...args} items={items} />
            </>
        );
    },
    play: async ({ canvas, args, userEvent }) => {
        const link = () =>
            canvas.queryByRole('button', { name: fr.autopilot_review_btn_link_short }) ??
            canvas.getByRole('button', { name: fr.autopilot_review_btn_link_action });
        await userEvent.click(link());
        await expect(canvas.getByRole('button', { name: fr.autopilot_review_btn_link_confirm })).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: 'Actualiser la suggestion' }));
        await expect(canvas.queryByRole('button', { name: fr.autopilot_review_btn_link_confirm })).toBeNull();
        await userEvent.click(link());
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_review_btn_link_confirm }));
        await expect(args.link).toHaveBeenCalledWith(5, 24);
    },
};
