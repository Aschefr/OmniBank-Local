import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {QuickReviewDialog} from './QuickReviewDialog';

export default {title:'Auto-Pilot/Quick review', component:QuickReviewDialog} satisfies Meta<typeof QuickReviewDialog>;
const transaction = {id:5, amount:-12.75, type:'expense', date_operation:'2026-02-28', description:'Transport <test>'};
export const LinkForecast: StoryObj<typeof QuickReviewDialog> = {
    args: {
        data:{phase:'ready', tx:transaction, review:{...transaction, candidate_forecasts:[
            {id:42, description:'Abonnement', amount:-12.75, date_operation:'2026-03-01'},
        ]}},
        close:fn(), edit:fn(), validate:fn(), link:fn(),
    },
    play:async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText('Transport <test>')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:/Lier à cette prévision/}));
        await expect(args.link).toHaveBeenCalledWith(42);
        await expect(args.validate).not.toHaveBeenCalled();
    },
};

// Prélèvement annoncé d'un autre montant que le prévu : le montant de la banque en gros, le prévu dessous
export const AnnouncedOtherAmount: StoryObj<typeof QuickReviewDialog> = {
    args: {
        data:{phase:'ready', tx:{...transaction, amount:14.99, description:'Forfait Mobile'},
            review:{...transaction, amount:14.99, bank_amount:20.99, forecast_amount:14.99}},
        close:fn(), edit:fn(), validate:fn(), link:fn(),
    },
    play:async ({canvasElement}) => {
        const text = canvasElement.textContent ?? '';
        await expect(text).toContain('20,99');
        await expect(text).not.toMatch(/enregistrée\s*14,99/);
    },
};
