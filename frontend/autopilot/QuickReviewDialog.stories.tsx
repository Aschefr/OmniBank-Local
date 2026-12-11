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
