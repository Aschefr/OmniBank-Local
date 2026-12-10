import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { DesktopThemeMenu, ThemePicker } from './ThemePicker';

const meta = {
    title: 'Navigation/Thèmes', component: ThemePicker,
    args: {mobile:false, selected:'dark', themes:[{id:'dark',icon:'🌙',nameKey:'Sombre'},{id:'light',icon:'☀️',nameKey:'Clair'}], t:(key: string) => key, choose:fn()},
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByRole('button', {name:/Sombre/})).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(canvas.getByRole('button', {name:/Clair/}));
        await expect(args.choose).toHaveBeenCalledWith('light');
    },
} satisfies Meta<typeof ThemePicker>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Desktop: Story = {};
export const Mobile: Story = { args: {mobile:true} };

export const MenuDismissal: Story = {
    render:args => <><DesktopThemeMenu {...args}/><button>Outside</button></>,
    play:async ({canvas,canvasElement,userEvent,args}) => {
        const toggle = canvasElement.querySelector<HTMLButtonElement>('#themeToggle')!;
        await userEvent.click(toggle);
        await userEvent.click(canvas.getByRole('button',{name:'Outside'}));
        await expect(toggle).toHaveAttribute('aria-expanded','false');
        await userEvent.click(toggle);
        await userEvent.keyboard('{Escape}');
        await expect(toggle).toHaveFocus();
        await userEvent.click(toggle);
        canvas.getByRole('button',{name:/Clair/}).focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.choose).toHaveBeenCalledWith('light');
        await expect(toggle).toHaveAttribute('aria-expanded','false');
    },
};
