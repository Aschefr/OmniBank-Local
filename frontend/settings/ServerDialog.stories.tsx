import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ServerConnectionForm} from './ServerDialog';
import {ServerConfig} from './serverConfig';

export default {
    title: 'Settings/Server connection',
    component: ServerConnectionForm,
    args: {
        initial: {host: '', port: '8434', autoScan: false},
        server: {...ServerConfig,
            testConnection: fn(async (host, port) => ({url: 'http://' + host + ':' + port, name: 'OmniBank Test', version: '1.2.3'})),
            saveConnection: fn(),
        },
    },
} satisfies Meta<typeof ServerConnectionForm>;

export const TestBeforeSaving: StoryObj<typeof ServerConnectionForm> = {
    play: async ({canvas, userEvent, args}) => {
        const test = canvas.getByRole('button', {name: 'Tester'});
        await userEvent.click(test);
        await expect(canvas.getByRole('status')).toHaveTextContent('Veuillez saisir une adresse');
        await expect(args.server.testConnection).not.toHaveBeenCalled();
        await userEvent.type(canvas.getByPlaceholderText('ex: 192.168.1.50 ou omnibank.home'), 'omnibank.test');
        await userEvent.click(test);
        await expect(args.server.testConnection).toHaveBeenCalledWith('omnibank.test', '8434');
        await expect(canvas.getByRole('status')).toHaveTextContent('OmniBank Test (v1.2.3)');
        await expect(args.server.saveConnection).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button', {name: 'Enregistrer'}));
        await expect(args.server.saveConnection).toHaveBeenCalledWith('http://omnibank.test:8434');
    },
};
