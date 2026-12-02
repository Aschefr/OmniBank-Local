import {useLayoutEffect, useRef} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ServerDialog} from './ServerDialog';
import {ServerConfig} from './serverConfig';

function Example({server}: {server: typeof ServerConfig}) {
    const host = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const dialog = host.current?.querySelector<HTMLElement>('#serverConfigModal');
        if (dialog) dialog.style.display = 'flex';
    }, []);
    return <div ref={host}><ServerDialog server={server}/></div>;
}

export default {title: 'Settings/Server connection', component: Example} satisfies Meta<typeof Example>;
export const TestBeforeSaving: StoryObj<typeof Example> = {
    args: {server: {...ServerConfig, testConnection: fn(), saveConnection: fn()}},
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Tester'}));
        await expect(args.server.testConnection).toHaveBeenCalledOnce();
        await expect(args.server.saveConnection).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button', {name: 'Enregistrer'}));
        await expect(args.server.saveConnection).toHaveBeenCalledOnce();
    },
};
