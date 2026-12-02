import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ProfilePinActions} from './ProfilePinActions';

export default {
    title: 'Réglages/Profils/Protection PIN',
    component: ProfilePinActions,
    args: {hasPin: false, translate: (_key, fallback) => fallback, manage: fn()},
} satisfies Meta<typeof ProfilePinActions>;

export const Unprotected: StoryObj<typeof ProfilePinActions> = {
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getAllByRole('button')).toHaveLength(1);
        await userEvent.click(canvas.getByRole('button', {name: /Configurer/}));
        await expect(args.manage).toHaveBeenCalled();
    },
};

export const Protected: StoryObj<typeof ProfilePinActions> = {
    args: {hasPin: true},
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(canvas.getByRole('button', {name: /Modifier/}));
        await userEvent.click(canvas.getByRole('button', {name: /Supprimer/}));
        await expect(args.manage).toHaveBeenCalledTimes(2);
    },
};
