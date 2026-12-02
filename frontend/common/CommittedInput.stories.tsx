import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {CommittedInput} from './CommittedInput';

export default {title: 'Settings/Committed input', component: CommittedInput} satisfies Meta<typeof CommittedInput>;
export const SaveOnCommit: StoryObj<typeof CommittedInput> = {
    args: {type: 'number', defaultValue: '12', onCommit: fn()},
    play: async ({canvas, userEvent, args}) => {
        const input = canvas.getByRole('spinbutton');
        await userEvent.clear(input);
        await userEvent.type(input, '24');
        await expect(args.onCommit).not.toHaveBeenCalled();
        await userEvent.tab();
        await expect(args.onCommit).toHaveBeenCalledOnce();
        await expect(input).toHaveValue(24);
    },
};
