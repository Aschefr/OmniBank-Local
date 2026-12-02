import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {RhythmCard} from './TrendCards';
import {analyticsTrends} from './trends';
import {formatCurrency} from '../common/format';

export default {
    title: 'Synthèse/Rythme des dépenses',
    component: RhythmCard,
    args:{rhythm:{income:365.25, fixed:12, variable:24}},
    beforeEach() {
        const previous = analyticsTrends._get('analytics_rhythm_granularity');
        analyticsTrends._set('analytics_rhythm_granularity','month');
        return () => {
            if (previous == null) window.ProfileStorage?.remove('analytics_rhythm_granularity');
            else analyticsTrends._set('analytics_rhythm_granularity',previous);
        };
    },
} satisfies Meta<typeof RhythmCard>;

export const DailyAmounts: StoryObj<typeof RhythmCard> = {
    play: async ({canvasElement,userEvent}) => {
        const day = canvasElement.querySelector<HTMLButtonElement>('[data-gran="day"]')!;
        await userEvent.click(day);
        await expect(day).toHaveAttribute('aria-pressed','true');
        await expect(canvasElement.querySelector('#anRhythmIncome')?.firstChild?.textContent?.trim()).toBe(formatCurrency(12));
        await expect(canvasElement.querySelector('#anRhythmNet')).toHaveTextContent('+');
    },
};
