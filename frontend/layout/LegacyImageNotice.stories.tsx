import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {LegacyImageNotice} from './LegacyImageNotice';

export default {
    title:'Navigation/Ancienne image Docker',
    component:LegacyImageNotice,
} satisfies Meta<typeof LegacyImageNotice>;

export const OldImage:StoryObj<typeof LegacyImageNotice> = {
    args:{load:async () => true},
    play:async ({canvas}) => {
        await expect(await canvas.findByRole('note')).toBeVisible();
        await expect(canvas.getByRole('link')).toHaveAttribute('href',expect.stringContaining('github.com/Aschefr/Sesterix#'));
    },
};

export const NewImage:StoryObj<typeof LegacyImageNotice> = {
    args:{load:async () => false},
    play:async ({canvas}) => {
        await new Promise(resolve => setTimeout(resolve,50));
        await expect(canvas.queryByRole('note')).not.toBeInTheDocument();
    },
};
