import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, waitFor} from 'storybook/test';
import {RequestProgress} from './progress';
import {RequestProgressBar} from './RequestProgressBar';

const meta = {title: 'Shared/Request progress', component: RequestProgressBar} satisfies Meta<typeof RequestProgressBar>;
export default meta;

const bar = () => document.getElementById('globalProgressBar');
const wait = (milliseconds: number) => new Promise(resolve => window.setTimeout(resolve, milliseconds));

let startupVisible = true;
const bootProgress = new RequestProgress(() => startupVisible);
export const SuppressedStartupAndFastRequests: StoryObj<typeof meta> = {
    args: {progress: bootProgress},
    play: async () => {
        startupVisible = true;
        bootProgress.start();
        try {
            await wait(160);
            await expect(bar()).toBeNull();
            startupVisible = false;
            await wait(160);
            await expect(bar()).toBeNull();
        } finally {
            bootProgress.done();
        }

        bootProgress.start();
        bootProgress.done();
        await wait(160);
        await expect(bar()).toBeNull();
    },
};

const overlapProgress = new RequestProgress(() => false);
export const OverlappingRequests: StoryObj<typeof meta> = {
    args: {progress: overlapProgress},
    play: async () => {
        overlapProgress.start();
        try {
            await waitFor(() => expect(bar()).toHaveClass('is-active'));
            overlapProgress.start();
            overlapProgress.done();
            await waitFor(() => expect(parseFloat(bar()?.style.width ?? '0')).toBeGreaterThan(18));
            await expect(bar()?.parentElement).toBe(document.body);
            await expect(bar()).toHaveClass('is-active');
        } finally {
            overlapProgress.done();
        }

        await waitFor(() => expect(bar()?.style.width).toBe('100%'));
        await waitFor(() => expect(bar()).toHaveClass('is-done'));
        await waitFor(() => expect(bar()?.style.width).toBe('0%'));
        await expect(bar()).not.toHaveClass('is-active', 'is-done');
    },
};

