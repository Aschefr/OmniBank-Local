import {useMobileSidebar} from '../layout/useMobileSidebar';
import {useState} from 'react';
import fr from '../../static/i18n/fr.json';
import en from '../../static/i18n/en.json';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {OfflineDemoBanner, ServerConnectionForm, ServerDialog} from './ServerDialog';
import {ServerConfig} from './serverConfig';
import {api} from '../common/api';

function labels(dictionary: Record<string,string>) {
    return (key: string, params: Record<string,string | number> = {}) =>
        (dictionary[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
}

export default {
    title: 'Settings/Server connection',
    component: ServerConnectionForm,
    args: {
        t: labels(fr),
        initial: {host: '', port: '8434', autoScan: false},
        server: {...ServerConfig,
            testConnection: fn(async (host, port) => ({url: 'http://' + host + ':' + port, name: 'Sesterix Test', version: '1.2.3'})),
            saveConnection: fn(), closeModal: fn(), resetLocalAppData: fn(), enableDemoMode: fn(),
        },
    },
} satisfies Meta<typeof ServerConnectionForm>;

export const TestBeforeSaving: StoryObj<typeof ServerConnectionForm> = {
    play: async ({canvas, userEvent, args}) => {
        const test = canvas.getByRole('button', {name: 'Tester'});
        await userEvent.click(test);
        await expect(canvas.getByRole('status')).toHaveTextContent('Veuillez saisir une adresse');
        await expect(args.server.testConnection).not.toHaveBeenCalled();
        await userEvent.type(canvas.getByPlaceholderText('ex: 192.168.1.50 ou sesterix.home'), 'sesterix.test');
        await userEvent.click(test);
        await expect(args.server.testConnection).toHaveBeenCalledWith('sesterix.test', '8434', expect.any(AbortSignal));
        await expect(canvas.getByRole('status')).toHaveTextContent('Sesterix Test (v1.2.3)');
        await expect(args.server.saveConnection).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button', {name: 'Enregistrer'}));
        await expect(args.server.saveConnection).toHaveBeenCalledWith('http://sesterix.test:8434');
    },
};

export const EnglishDiscovery: StoryObj<typeof ServerConnectionForm> = {
    args: {t: labels(en), server: {...ServerConfig,
        discoverServers: fn(async () => [{name:'Home', ip:'server.test', port:'8123', version:'1.2'}]),
        testConnection: fn(async () => ({name:'Home', url:'http://server.test:8123', version:'1.2'})),
        saveConnection: fn(), closeModal: fn(), resetLocalAppData: fn(), enableDemoMode: fn(),
    }},
    play: async ({canvas, args, userEvent}) => {
        await expect(canvas.getByRole('dialog', {name: en.server_connection_title})).toBeVisible();
        const host = canvas.getByLabelText(en.server_connection_host);
        const port = canvas.getByLabelText(en.server_connection_port);
        await expect(host).toHaveFocus();
        await userEvent.type(host, 'local.test');
        await userEvent.clear(port);
        await userEvent.type(port, '9043');
        await userEvent.click(canvas.getByRole('button', {name: en.server_connection_detect}));
        await expect(args.server.discoverServers).toHaveBeenCalledWith('local.test','9043',expect.any(AbortSignal));
        const found = await canvas.findByRole('button', {name: en.server_discovery_connect+' Home'});
        found.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.server.saveConnection).toHaveBeenCalledWith('http://server.test:8123');
        await expect(host).toHaveValue('server.test');
        await expect(port).toHaveValue(8123);
        await userEvent.click(canvas.getByRole('button', {name: en.server_connection_demo}));
        await expect(args.server.enableDemoMode).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button', {name: en.server_connection_forget}));
        await expect(args.server.resetLocalAppData).toHaveBeenCalledOnce();
        await userEvent.keyboard('{Escape}');
        await expect(args.server.closeModal).toHaveBeenCalledOnce();
    },
};

export const IgnoreResultsAfterClosing: StoryObj<typeof ServerConnectionForm> = {
    render: args => {
        const [open, setOpen] = useState(false);
        return <><button onClick={() => setOpen(true)}>Open</button>
            {open && <ServerConnectionForm {...args} server={{...args.server, closeModal: () => setOpen(false)}}/>}</>;
    },
    play: async ({args,canvas,userEvent}) => {
        let resolve!: (result: {url:string; name:string; version:string}) => void;
        let signal: AbortSignal | undefined;
        const test = fn(args.server.testConnection).mockImplementation((_host,_port,current) => {
            signal = current;
            return new Promise(done => { resolve = done; });
        });
        const original = args.server.testConnection;
        args.server.testConnection = test;
        try {
            const opener = canvas.getByRole('button', {name:'Open'});
            await userEvent.click(opener);
            await userEvent.type(canvas.getByLabelText(fr.server_connection_host), 'local.test');
            await userEvent.click(canvas.getByRole('button', {name: fr.btn_save}));
            await expect(canvas.getByRole('status')).toHaveTextContent(fr.server_connection_testing);
            await userEvent.click(canvas.getByRole('button', {name: fr.btn_close}));
            await expect(opener).toHaveFocus();
            await expect(signal?.aborted).toBe(true);
            resolve({name:'Late result', version:'1', url:'http://local.test:8434'});
            await Promise.resolve();
            await expect(args.server.saveConnection).not.toHaveBeenCalled();
        } finally {
            args.server.testConnection = original;
        }
    },
};

export const DemoBanner: StoryObj<typeof ServerConnectionForm> = {
    args: {server:{...ServerConfig, isDemoMode: () => true, disableDemoMode: fn()}},
    render: args => <OfflineDemoBanner server={args.server} t={labels(en)}/>,
    play: async ({args,canvas,userEvent}) => {
        await expect(canvas.getByText(en.server_offline_demo)).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name: en.server_offline_connect}));
        await expect(args.server.disableDemoMode).toHaveBeenCalledOnce();
    },
};

export const NativeBackCleanup: StoryObj<typeof ServerConnectionForm> = {
    render: () => {
        const [mounted,setMounted] = useState(false);
        const [open,setOpen] = useMobileSidebar();
        return <><button aria-expanded={open} onClick={() => setOpen(true)}>Sidebar</button>
            <button onClick={() => setMounted(!mounted)}>{mounted ? 'Unmount' : 'Mount'}</button>
            {mounted && <ServerDialog server={ServerConfig}/>}</>;
    },
    play: async ({canvas,userEvent}) => {
        const previous = window.Capacitor;
        const minimizeApp = fn(async () => {});
        const remove = fn(async () => {});
        let back: (() => void) | undefined;
        let finish!: (subscription: {remove: typeof remove}) => void;
        const addListener = fn((_event: string, callback: () => void) => {
            back = callback;
            return new Promise(resolve => { finish = resolve; });
        });
        try {
            window.Capacitor = {Plugins:{App:{addListener, minimizeApp}}};
            await userEvent.click(canvas.getByRole('button',{name:'Mount'}));
            await expect(addListener).toHaveBeenCalledWith('backButton',expect.any(Function));
            const sidebar = canvas.getByRole('button',{name:'Sidebar'});
            await userEvent.click(sidebar);
            back?.();
            await waitFor(() => expect(sidebar).toHaveAttribute('aria-expanded','false'));
            await expect(minimizeApp).not.toHaveBeenCalled();
            back?.();
            await expect(minimizeApp).toHaveBeenCalledOnce();
            await userEvent.click(canvas.getByRole('button',{name:'Unmount'}));
            finish({remove});
            await waitFor(() => expect(remove).toHaveBeenCalledOnce());
            back?.();
            await expect(minimizeApp).toHaveBeenCalledOnce();
        } finally {
            window.Capacitor = previous;
        }
    },
};
export const DiscoveryCleanup: StoryObj<typeof ServerConnectionForm> = {
    render: () => <span>Local discovery</span>,
    play: async () => {
        const original = window.RTCPeerConnection;
        const close = fn();
        let listener: RTCPeerConnection['onicecandidate'] = null;
        class Peer {
            set onicecandidate(value: RTCPeerConnection['onicecandidate']) { listener = value; }
            close = close;
            createDataChannel() {}
            async createOffer() { return {}; }
            async setLocalDescription() {}
        }
        try {
            window.RTCPeerConnection = Peer as unknown as typeof RTCPeerConnection;
            const controller = new AbortController();
            const discovered = ServerConfig.getLocalIPSubnets(controller.signal);
            await expect(listener).toEqual(expect.any(Function));
            controller.abort();
            await expect(discovered).resolves.toEqual(['192.168.1','192.168.0']);
            await expect(close).toHaveBeenCalledOnce();
            await expect(listener).toBeNull();
        } finally {
            window.RTCPeerConnection = original;
        }
    },
};

export const CloudflareAccessServiceToken: StoryObj<typeof ServerConnectionForm> = {
    play: async ({canvas, userEvent, args}) => {
        await userEvent.type(canvas.getByLabelText(fr.server_connection_host), 'https://sesterix.example.test');
        const port = canvas.getByLabelText(fr.server_connection_port);
        await userEvent.clear(port);
        await userEvent.type(port, '443');
        await userEvent.click(canvas.getByText(fr.server_cf_access_title));
        await userEvent.type(canvas.getByLabelText(fr.server_cf_client_id), 'cf-id.access');
        await userEvent.type(canvas.getByLabelText(fr.server_cf_client_secret), 'cf-secret-token');
        await userEvent.click(canvas.getByRole('button', {name: fr.server_connection_test}));
        await expect(args.server.testConnection).toHaveBeenCalledWith(
            'https://sesterix.example.test',
            '443',
            expect.any(AbortSignal),
            {clientId: 'cf-id.access', clientSecret: 'cf-secret-token'},
        );
        await userEvent.click(canvas.getByRole('button', {name: fr.btn_save}));
        await expect(args.server.saveConnection).toHaveBeenCalledWith(
            'http://https://sesterix.example.test:443',
            {clientId: 'cf-id.access', clientSecret: 'cf-secret-token'},
        );
    },
};

export const SavedCloudflareTokenStaysWithItsServer: StoryObj<typeof ServerConnectionForm> = {
    args: {initial: {host: 'sesterix.example.test', port: '443', autoScan: false, cfClientId: 'cf-id.access', cfClientSecret: 'cf-secret-token'}},
    play: async ({canvas, userEvent, args}) => {
        const test = canvas.getByRole('button', {name: fr.server_connection_test});
        await userEvent.click(test);
        await expect(args.server.testConnection).toHaveBeenLastCalledWith(
            'sesterix.example.test', '443', expect.any(AbortSignal),
            {clientId: 'cf-id.access', clientSecret: 'cf-secret-token'},
        );
        // Un autre serveur tapé ou détecté ne reçoit pas le jeton repris
        const host = canvas.getByLabelText(fr.server_connection_host);
        await userEvent.clear(host);
        await userEvent.type(host, '192.168.1.20');
        const port = canvas.getByLabelText(fr.server_connection_port);
        await userEvent.clear(port);
        await userEvent.type(port, '8434');
        await userEvent.click(test);
        await expect(args.server.testConnection).toHaveBeenLastCalledWith('192.168.1.20', '8434', expect.any(AbortSignal));
    },
};

export const CloudflareTokenBoundToHttpsOrigin: StoryObj<typeof ServerConnectionForm> = {
    play: async () => {
        const keys = [api.CF_ACCESS_ID_KEY, api.CF_ACCESS_SECRET_KEY, api.CF_ACCESS_ORIGIN_KEY];
        const saved = keys.map(key => localStorage.getItem(key));
        try {
            api.setCfAccessCredentials('cf-id.access', 'cf-secret-token', 'https://sesterix.example.test');
            await expect(api.getCfAccessHeaders('https://sesterix.example.test/api/version')).toEqual({
                'CF-Access-Client-Id': 'cf-id.access',
                'CF-Access-Client-Secret': 'cf-secret-token',
            });
            await expect(api.getCfAccessHeaders('http://sesterix.example.test/api/version')).toEqual({});
            await expect(api.getCfAccessHeaders('http://192.168.1.20:8434/api/version')).toEqual({});
            await expect(api.getCfAccessHeaders('https://other.example.test/api/version')).toEqual({});
            // Saisi pour une adresse http : jamais envoyé
            api.setCfAccessCredentials('cf-id.access', 'cf-secret-token', 'http://192.168.1.20:8434');
            await expect(api.getCfAccessHeaders('http://192.168.1.20:8434/api/version')).toEqual({});
        } finally {
            keys.forEach((key, i) => saved[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, saved[i]!));
        }
    },
};
