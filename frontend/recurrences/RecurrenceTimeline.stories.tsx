import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import en from '../../static/i18n/en.json';
import { RecurrenceTimeline } from './RecurrenceTimeline';
import styles from './recurrences.css?inline';

export const HorizontalScroll: StoryObj<typeof RecurrenceTimeline> = {
    decorators:[Story=><div style={{width:320}}><Story/></div>],
    play: async ({canvas})=>{
        const scroller=canvas.getByText('Transport').closest<HTMLElement>('.gantt-scroll-wrapper')!;
        await expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);
        scroller.scrollLeft=120;
        await expect(scroller.scrollLeft).toBeGreaterThan(0);
        scroller.scrollLeft=0;
        await expect(scroller.scrollLeft).toBe(0);
    },
};

export default { title: 'Écrans/Récurrences/Chronogramme', component: RecurrenceTimeline,
    decorators: [Story => <><style>{styles}</style><Story /></>], args: {
        year: 2026, locale: 'en-GB', language: 'en', expanded: new Set<number>(),
        templates: [{ id: 4, description: 'Transport', category: 'Transit', displayAmount: -12.25, frequency: 'monthly' }],
        transactions: [
            { id: 2, recurrence_id: 4, date_operation: '2026-01-14', amount: -15, description: 'Second' },
            { id: 1, recurrence_id: 4, date_operation: '2026-01-11', amount: -12.25, description: 'First', reconciliation_date: '2026-01-12', needs_review: true },
            { id: 3, recurrence_id: 4, date_operation: '2026-03-21', amount: -12.25, description: 'Skipped', is_skipped: true },
        ],
        money: value => value.toFixed(2), t: key => (en as Record<string,string>)[key] ?? key,
        colors: () => ({ border: '#e06050', text: '#eee', label: 'Expense' }), autoSkip: () => null,
        toggle: fn(), showSegment: fn(),
    } } satisfies Meta<typeof RecurrenceTimeline>;
export const MonthlyOccurrences: StoryObj<typeof RecurrenceTimeline> = {
    play: async ({ canvas, userEvent, args }) => {
        const day = canvas.getByText('11th+1');
        await expect(day.closest('.gantt-segment')).toHaveClass('gantt-segment-review');
        await expect(canvas.getByText('21st').closest('.gantt-segment')).toHaveClass('gantt-segment-skipped');
        await userEvent.click(day.closest<HTMLElement>('.gantt-segment')!);
        await expect(args.showSegment).toHaveBeenCalledWith(1, 4, day.closest('.gantt-segment'));
        await expect(args.toggle).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByText('Transport'));
        await expect(args.toggle).toHaveBeenCalledWith(4);
    },
};
