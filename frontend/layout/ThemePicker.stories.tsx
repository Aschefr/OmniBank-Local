import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { ThemePicker } from './ThemePicker';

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
