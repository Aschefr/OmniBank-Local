import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import en from '../../static/i18n/en.json';
import {SystemNotificationsCard} from './SystemNotificationsCard';
import type {SystemNotificationKind, SystemNotificationService, SystemNotificationState} from '../notifications/systemNotifications';

function labels(dictionary: Record<string, string>) {
    return (key: string) => dictionary[key] ?? key;
}

function makeMockService(initial: SystemNotificationState): SystemNotificationService {
    let state = {...initial};
    return {
        getState: fn(async () => ({...state})),
        enable: fn(async (categories: SystemNotificationKind[]) => {
            state = {...state, enabled: true, categories: [...categories], permission: 'granted'};
            return {...state};
        }),
        disable: fn(async () => {
            state = {...state, enabled: false};
            return {...state};
        }),
        updateCategories: fn(async (categories: SystemNotificationKind[]) => {
            state = {...state, categories: [...categories]};
            return {...state};
        }),
        sendTest: fn(async () => {}),
        openBackgroundDataSettings: fn(async () => {}),
    };
}

export default {
    title: 'Settings/System notifications',
    component: SystemNotificationsCard,
    args: {
        t: labels(fr),
    },
} satisfies Meta<typeof SystemNotificationsCard>;

export const MobileToggleAndTest: StoryObj<typeof SystemNotificationsCard> = {
    args: {
        service: makeMockService({
            channel: 'mobile',
            enabled: false,
            categories: ['bank_sync', 'bank_sync_2fa', 'bank_sync_error', 'budget', 'report'],
            permission: 'prompt',
            isIosPlatform: false,
        }),
    },
    play: async ({canvas, userEvent, args}) => {
        const master = await canvas.findByRole('checkbox', {name: fr.notif_sys_enable});
        await expect(master).not.toBeChecked();
        await userEvent.click(master);
        await expect(args.service!.enable).toHaveBeenCalledOnce();
        await expect(canvas.getByRole('status')).toHaveTextContent(fr.notif_sys_enabled_toast);

        const otherToggle = canvas.getByRole('checkbox', {name: fr.notif_sys_kind_other});
        await expect(otherToggle).not.toBeChecked();
        await userEvent.click(otherToggle);
        await expect(args.service!.updateCategories).toHaveBeenCalledWith([
            'bank_sync', 'bank_sync_2fa', 'bank_sync_error', 'budget', 'report', 'other',
        ]);

        await userEvent.click(canvas.getByRole('button', {name: fr.notif_sys_test_btn}));
        await expect(args.service!.sendTest).toHaveBeenCalledOnce();
        await expect(canvas.getByRole('status')).toHaveTextContent(fr.notif_sys_test_sent);
    },
};

export const WebPushHttpsToggle: StoryObj<typeof SystemNotificationsCard> = {
    args: {
        t: labels(en),
        service: makeMockService({
            channel: 'web-push',
            enabled: true,
            categories: ['bank_sync', 'budget'],
            permission: 'granted',
        }),
    },
    play: async ({canvas, userEvent, args}) => {
        const master = await canvas.findByRole('checkbox', {name: en.notif_sys_enable});
        await expect(master).toBeChecked();
        await userEvent.click(canvas.getByRole('button', {name: en.notif_sys_test_btn}));
        await expect(args.service!.sendTest).toHaveBeenCalledOnce();
        await expect(canvas.getByRole('status')).toHaveTextContent(en.notif_sys_test_sent);
        await userEvent.click(master);
        await expect(args.service!.disable).toHaveBeenCalledOnce();
        await expect(canvas.getByRole('status')).toHaveTextContent(en.notif_sys_disabled_toast);
    },
};

export const WebHttpRequiresHttps: StoryObj<typeof SystemNotificationsCard> = {
    args: {
        service: makeMockService({
            channel: 'web-insecure',
            enabled: false,
            categories: ['bank_sync'],
            permission: 'unknown',
            needsIosInstall: true,
        }),
    },
    play: async ({canvas}) => {
        await expect(await canvas.findByText(fr.notif_sys_https_required)).toBeVisible();
        await expect(canvas.getByText(fr.notif_sys_ios_pwa_hint)).toBeVisible();
    },
};

export const OfflineDemoDisabled: StoryObj<typeof SystemNotificationsCard> = {
    args: {
        service: makeMockService({
            channel: 'demo',
            enabled: false,
            categories: ['bank_sync'],
            permission: 'unknown',
        }),
    },
    play: async ({canvas}) => {
        const master = await canvas.findByRole('checkbox', {name: fr.notif_sys_enable});
        await expect(master).toBeDisabled();
        await expect(canvas.getByText(fr.notif_sys_demo_disabled)).toBeVisible();
    },
};

export const CategoryChangeFailureRestoresSwitch: StoryObj<typeof SystemNotificationsCard> = {
    args: {
        service: {
            ...makeMockService({
                channel: 'web-push',
                enabled: true,
                categories: ['bank_sync', 'budget'],
                permission: 'granted',
                isIosPlatform: false,
            }),
            updateCategories: fn(async () => { throw new Error('HTTP 404'); }),
        },
    },
    play: async ({canvas, userEvent, args}) => {
        const otherToggle = await canvas.findByRole('checkbox', {name: fr.notif_sys_kind_other});
        await expect(otherToggle).not.toBeChecked();
        await userEvent.click(otherToggle);
        await expect(args.service!.updateCategories).toHaveBeenCalledOnce();
        await expect(canvas.getByRole('status')).toHaveTextContent(fr.notif_sys_error);
        await expect(otherToggle).not.toBeChecked();
    },
};

export const AndroidBackgroundDataOff: StoryObj<typeof SystemNotificationsCard> = {
    args: {
        service: makeMockService({
            channel: 'mobile',
            enabled: true,
            categories: ['bank_sync', 'bank_sync_2fa', 'bank_sync_error', 'budget', 'report'],
            permission: 'granted',
            isIosPlatform: false,
            backgroundDataRestricted: true,
        }),
    },
    play: async ({canvas, userEvent, args}) => {
        await expect(await canvas.findByText(fr.notif_sys_bg_data_off)).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name: fr.notif_sys_bg_data_open}));
        await expect(args.service!.openBackgroundDataSettings).toHaveBeenCalledOnce();
    },
};

export const AndroidBackgroundDataOk: StoryObj<typeof SystemNotificationsCard> = {
    args: {
        service: makeMockService({
            channel: 'mobile',
            enabled: true,
            categories: ['bank_sync'],
            permission: 'granted',
            isIosPlatform: false,
            backgroundDataRestricted: false,
        }),
    },
    play: async ({canvas}) => {
        await canvas.findByRole('button', {name: fr.notif_sys_test_btn});
        await expect(canvas.queryByText(fr.notif_sys_bg_data_off)).toBeNull();
    },
};
