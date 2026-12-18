import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {PhoneAccessCard} from './PhoneAccessCard';
import type {PhoneAccessService, PhoneAccessStatus, PhoneDevice} from '../common/phoneAccess';
import type {WindowsAppService} from '../common/windowsApp';

function labels(dictionary: Record<string, string>) {
    return (key: string) => dictionary[key] ?? key;
}

const QR = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>';
const SOFA_PHONE: PhoneDevice = {id: 'a1', name: 'iPhone · Safari', created_at: 1765000000, last_seen: 1765800000};

const HOME = {ip: '192.168.1.20', category: 'private', interface: 'Wi-Fi'} as const;

function makeService(initial: Partial<PhoneAccessStatus>,
    options: {pairedOnPoll?: PhoneDevice; onRefresh?: Partial<PhoneAccessStatus>; repaired?: boolean} = {}) {
    let status: PhoneAccessStatus = {
        enabled: false, active: false, listening: [], listen_error: null, port: 8434,
        networks: [{...HOME}], private_network: true, firewall: 'ok', devices: [], ...initial,
    };
    let polls = 0;
    const service: PhoneAccessService = {
        status: fn(async () => {
            polls += 1;
            if (options.pairedOnPoll && polls > 2 && !status.devices.some(d => d.id === options.pairedOnPoll!.id)) {
                status = {...status, devices: [...status.devices, options.pairedOnPoll]};
            }
            return {...status};
        }),
        // Comme le moteur : sur un réseau « Privé », l'écoute s'ouvre aussitôt.
        setEnabled: fn(async (enabled: boolean) => {
            const open = enabled && status.private_network;
            status = {...status, enabled, active: open, listening: open ? [HOME.ip] : []};
            return {...status};
        }),
        refresh: fn(async () => { status = {...status, ...options.onRefresh}; return {...status}; }),
        repairFirewall: fn(async () => {
            if (options.repaired) status = {...status, firewall: 'ok'};
            return {...status, repaired: Boolean(options.repaired)};
        }),
        pairingCode: fn(async () => ({code: '482913', ttl_seconds: 600, url: 'http://192.168.1.20:8434/pair?code=482913',
            address: 'http://192.168.1.20:8434', qr_svg: QR})),
        removeDevice: fn(async (id: string) => { status = {...status, devices: status.devices.filter(d => d.id !== id)}; }),
    };
    return service;
}

const ON = {enabled: true, active: true, listening: [HOME.ip]};

function makeWindowsApp(available = true): WindowsAppService {
    return {
        available: () => available,
        autostartEnabled: fn(async () => false),
        setAutostart: fn(async (enabled: boolean) => enabled),
    };
}

export default {
    title: 'Settings/Phone access',
    component: PhoneAccessCard,
    args: {t: labels(fr), formatDate: () => '16/12/2026'},
} satisfies Meta<typeof PhoneAccessCard>;

export const TurnOnOpensAtOnce: StoryObj<typeof PhoneAccessCard> = {
    args: {service: makeService({}), windowsApp: makeWindowsApp()},
    play: async ({canvas, userEvent, args}) => {
        const toggle = await canvas.findByRole('checkbox', {name: fr.phone_access_enable});
        await expect(toggle).not.toBeChecked();
        await expect(canvas.queryByRole('button', {name: fr.phone_access_pair_button})).toBeNull();
        await userEvent.click(toggle);
        await expect(args.service!.setEnabled).toHaveBeenCalledWith(true);
        await expect(await canvas.findByText('http://192.168.1.20:8434')).toBeVisible();
        await expect(canvas.getByRole('button', {name: fr.phone_access_pair_button})).toBeVisible();
    },
};

export const PairAPhone: StoryObj<typeof PhoneAccessCard> = {
    args: {
        service: makeService({...ON, devices: [SOFA_PHONE]},
            {pairedOnPoll: {id: 'b2', name: 'Pixel 7 · Chrome', created_at: 1765900000, last_seen: 1765900000}}),
        windowsApp: makeWindowsApp(),
    },
    play: async ({canvas, userEvent}) => {
        await expect(await canvas.findByText('http://192.168.1.20:8434')).toBeVisible();
        await expect(canvas.queryByText(fr.phone_access_public_title)).toBeNull();
        await expect(canvas.getByText('iPhone · Safari')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name: fr.phone_access_pair_button}));
        await expect(await canvas.findByText('482 913')).toBeVisible();
        await expect(canvas.getByRole('img', {name: fr.phone_access_qr_alt})).toBeVisible();
        await waitFor(() => expect(canvas.getByText(fr.phone_access_paired.replace('{name}', 'Pixel 7 · Chrome'))).toBeVisible(),
            {timeout: 9000});
        await expect(canvas.queryByText('482 913')).toBeNull();
    },
};

export const RemoveAPhone: StoryObj<typeof PhoneAccessCard> = {
    args: {service: makeService({...ON, devices: [SOFA_PHONE]}), windowsApp: makeWindowsApp()},
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(await canvas.findByRole('button', {name: fr.phone_access_remove}));
        await expect(args.service!.removeDevice).toHaveBeenCalledWith('a1');
        await expect(await canvas.findByText(fr.phone_access_no_device)).toBeVisible();
    },
};

// Nouveau jeton pour ce téléphone : l'ancien est effacé, puis un code d'association s'affiche aussitôt.
export const PairAPhoneAgain: StoryObj<typeof PhoneAccessCard> = {
    args: {service: makeService({...ON, devices: [SOFA_PHONE]}), windowsApp: makeWindowsApp()},
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(await canvas.findByRole('button', {name: fr.phone_access_pair_again}));
        await expect(args.service!.removeDevice).toHaveBeenCalledWith('a1');
        await expect(await canvas.findByText('482 913')).toBeVisible();
        await expect(args.service!.pairingCode).toHaveBeenCalledTimes(1);
        await expect(canvas.queryByText('iPhone · Safari')).toBeNull();
    },
};

export const PublicWifiKeepsThePhoneOut: StoryObj<typeof PhoneAccessCard> = {
    args: {
        service: makeService({enabled: true, private_network: false, networks: [{...HOME, category: 'public'}]},
            {onRefresh: {...ON, private_network: true, networks: [{...HOME}]}}),
        windowsApp: makeWindowsApp(),
    },
    play: async ({canvas, userEvent, args}) => {
        await expect(await canvas.findByRole('alert')).toHaveTextContent(fr.phone_access_public_title);
        await expect(canvas.queryByRole('button', {name: fr.phone_access_pair_button})).toBeNull();
        await userEvent.click(canvas.getByRole('button', {name: fr.phone_access_check_again}));
        await expect(args.service!.refresh).toHaveBeenCalledOnce();
        await expect(await canvas.findByRole('button', {name: fr.phone_access_pair_button})).toBeVisible();
        await expect(canvas.queryByRole('alert')).toBeNull();
    },
};

export const FirewallBlockRepaired: StoryObj<typeof PhoneAccessCard> = {
    args: {service: makeService({...ON, firewall: 'blocked'}, {repaired: true}), windowsApp: makeWindowsApp()},
    play: async ({canvas, userEvent, args}) => {
        await expect(await canvas.findByRole('alert')).toHaveTextContent(fr.phone_access_firewall_title);
        await userEvent.click(canvas.getByRole('button', {name: fr.phone_access_repair}));
        await expect(args.service!.repairFirewall).toHaveBeenCalledOnce();
        await expect(await canvas.findByText(fr.phone_access_repaired)).toBeVisible();
        await expect(canvas.queryByRole('alert')).toBeNull();
    },
};

export const FirewallRepairRefused: StoryObj<typeof PhoneAccessCard> = {
    args: {service: makeService({...ON, firewall: 'blocked'}, {repaired: false}), windowsApp: makeWindowsApp()},
    play: async ({canvas, userEvent}) => {
        await userEvent.click(await canvas.findByRole('button', {name: fr.phone_access_repair}));
        await expect(await canvas.findByText(fr.phone_access_repair_failed)).toBeVisible();
        await expect(canvas.getByRole('alert')).toHaveTextContent(fr.phone_access_firewall_title);
    },
};

export const PortTakenByAnotherProgram: StoryObj<typeof PhoneAccessCard> = {
    args: {service: makeService({enabled: true, listen_error: 'port_busy'}), windowsApp: makeWindowsApp()},
    play: async ({canvas}) => {
        await expect(await canvas.findByRole('alert')).toHaveTextContent(fr.phone_access_port_busy);
        await expect(canvas.queryByRole('button', {name: fr.phone_access_pair_button})).toBeNull();
    },
};

export const HiddenOutsideWindowsApp: StoryObj<typeof PhoneAccessCard> = {
    args: {service: makeService({}), windowsApp: makeWindowsApp(false)},
    play: async ({canvasElement, args}) => {
        await expect(canvasElement.querySelector('#configPhoneAccessCard')).toBeNull();
        await expect(args.service!.status).not.toHaveBeenCalled();
    },
};
