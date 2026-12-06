import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, userEvent, within} from 'storybook/test';
import {HeaderBrand} from './HeaderBrand';

export default {title: 'Shell/Header brand', component: HeaderBrand} satisfies Meta<typeof HeaderBrand>;
export const KeyboardNavigation: StoryObj<typeof HeaderBrand> = {
    args: {version: 'v1.13.0', goHome: fn(), showChangelog: fn()},
    play: async ({canvasElement, args}) => {
        const canvas = within(canvasElement);
        canvas.getByRole('button', {name: /Sesterix/}).focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.goHome).toHaveBeenCalledTimes(1);
        await userEvent.tab();
        await expect(canvas.getByRole('button', {name: 'v1.13.0'})).toHaveFocus();
        await userEvent.keyboard(' ');
        await expect(args.showChangelog).toHaveBeenCalledTimes(1);
    },
};
