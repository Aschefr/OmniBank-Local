import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ProfileAppearance} from './ProfileAppearance';

export default {component: ProfileAppearance, title: 'Profils/Apparence',
    args: {initialIcon: '🌙', initialColor: '#123456', preview: fn()}} satisfies Meta<typeof ProfileAppearance>;

export const CustomProfile: StoryObj<typeof ProfileAppearance> = {
    play: async ({canvas, args, userEvent}) => {
        const custom = canvas.getByPlaceholderText('Emoji...');
        await expect(custom).toHaveValue('🌙');
        await userEvent.click(canvas.getByRole('button', {name:'🏠'}));
        await expect(custom).toHaveValue('');
        await userEvent.click(canvas.getByRole('button', {name:'😊'}));
        await userEvent.click(canvas.getByRole('button', {name:'🚀'}));
        await expect(custom).toHaveValue('🚀');
        const color = canvas.getByRole('button', {name:'#10b981'});
        color.focus();
        await userEvent.keyboard('{Enter}');
        await expect(color).toHaveAttribute('aria-pressed','true');
        await expect(args.preview).toHaveBeenCalledWith('#10b981');
    },
};
