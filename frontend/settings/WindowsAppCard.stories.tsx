import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import en from '../../static/i18n/en.json';
import {WindowsAppCard} from './WindowsAppCard';
import type {WindowsAppService} from '../common/windowsApp';

function labels(dictionary: Record<string, string>) {
    return (key: string) => dictionary[key] ?? key;
}

function makeService(options: {available?: boolean; enabled?: boolean; failing?: boolean} = {}): WindowsAppService {
    let enabled = options.enabled ?? false;
    return {
        available: () => options.available ?? true,
        autostartEnabled: fn(async () => enabled),
        setAutostart: fn(async (next: boolean) => {
            if (options.failing) throw new Error('refused');
            enabled = next;
            return enabled;
        }),
    };
}

export default {
    title: 'Settings/Windows app',
    component: WindowsAppCard,
    args: {t: labels(fr)},
} satisfies Meta<typeof WindowsAppCard>;

export const StartWithWindows: StoryObj<typeof WindowsAppCard> = {
    args: {service: makeService()},
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText(fr.win_app_tray_desc)).toBeVisible();
        const toggle = canvas.getByRole('checkbox', {name: fr.win_app_autostart});
        await expect(toggle).not.toBeChecked();
        await userEvent.click(toggle);
        await expect(args.service!.setAutostart).toHaveBeenCalledWith(true);
        await expect(toggle).toBeChecked();
        await userEvent.click(toggle);
        await expect(args.service!.setAutostart).toHaveBeenLastCalledWith(false);
        await expect(toggle).not.toBeChecked();
    },
};

export const AlreadyOn: StoryObj<typeof WindowsAppCard> = {
    args: {service: makeService({enabled: true}), t: labels(en)},
    play: async ({canvas}) => {
        await expect(await canvas.findByRole('checkbox', {name: en.win_app_autostart, checked: true})).toBeInTheDocument();
    },
};

export const WindowsRefuses: StoryObj<typeof WindowsAppCard> = {
    args: {service: makeService({failing: true})},
    play: async ({canvas, userEvent}) => {
        const toggle = canvas.getByRole('checkbox', {name: fr.win_app_autostart});
        await userEvent.click(toggle);
        await expect(await canvas.findByRole('status')).toHaveTextContent(fr.win_app_autostart_error);
        await expect(toggle).not.toBeChecked();
    },
};

export const HiddenOutsideWindowsApp: StoryObj<typeof WindowsAppCard> = {
    args: {service: makeService({available: false})},
    play: async ({canvasElement}) => {
        await expect(canvasElement.querySelector('#configWindowsAppCard')).toBeNull();
    },
};
