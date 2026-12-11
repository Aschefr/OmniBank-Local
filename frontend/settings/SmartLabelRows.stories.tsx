import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {SmartLabelRow} from './SmartLabelRows';

export default {
    title: 'Settings/Smart label rules', component: SmartLabelRow,
    decorators: [Story => <table><tbody><Story/></tbody></table>],
} satisfies Meta<typeof SmartLabelRow>;

export const RuleActions: StoryObj<typeof SmartLabelRow> = {
    args: {
        m: {id: 42, raw_pattern: '<Market>', category: 'Courses', clean_description: 'Market'},
        actions: {toggleManual: fn(), toggleMappingStatus: fn(), deleteMapping: fn(), toggleMultiMapping: fn(), openEditModal: fn()},
    },
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText('<Market>')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name: /Courses/}));
        await expect(args.actions.openEditModal).toHaveBeenCalledWith(42);
        await userEvent.click(canvas.getByRole('button', {name: /Multi-catégories/}));
        await expect(args.actions.toggleMultiMapping).toHaveBeenCalledWith(42);
    },
};
