import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {DesktopLanguageMenu} from './DesktopLanguageMenu';

const meta = {
    title: 'Navigation/Menu des langues',
    component: DesktopLanguageMenu,
    args: {
        languages: [{code: 'fr', flag: 'fr', label: 'Français'}, {code: 'en', flag: 'gb', label: 'English'}],
        selected: 'fr', flag: 'fr', onSelect: fn(),
    },
} satisfies Meta<typeof DesktopLanguageMenu>;
export default meta;

export const SelectAndDismiss: StoryObj<typeof meta> = {
    play: async ({canvas, userEvent, args}) => {
        const trigger = canvas.getByTitle('Language / Langue');
        await userEvent.click(trigger);
        await expect(canvas.getByRole('button', {name: 'Français'})).toHaveAttribute('aria-pressed', 'true');
        await userEvent.keyboard('{Escape}');
        await expect(trigger).toHaveFocus();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(trigger);
        await userEvent.click(document.body);
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(trigger);
        await userEvent.click(canvas.getByRole('button', {name: 'English'}));
        await expect(args.onSelect).toHaveBeenCalledWith('en');
        await expect(args.onSelect).toHaveBeenCalledTimes(1);
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    },
};
