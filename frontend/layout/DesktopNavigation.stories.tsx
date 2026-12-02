import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, within} from 'storybook/test';
import {DesktopNavigation} from './DesktopNavigation';


export default {
    title:'Navigation/Menu Plus',
    component:DesktopNavigation,
    args:{navigate:fn()},
    decorators:[Story => <div style={{width:320}}><link rel="stylesheet" href="/static/css/base/layout.css"/><Story/></div>],
} satisfies Meta<typeof DesktopNavigation>;

export const OverflowRoutes: StoryObj<typeof DesktopNavigation> = {
    play: async ({canvas, userEvent, args}) => {
        const more = await canvas.findByRole('button',{name:/Plus|More/});
        await userEvent.click(more);
        await expect(more).toHaveAttribute('aria-expanded','true');
        await userEvent.keyboard('{Escape}');
        await expect(more).toHaveFocus();
        await expect(more).toHaveAttribute('aria-expanded','false');
        await userEvent.click(more);
        const menu = within(document.querySelector<HTMLElement>('.nav-more-menu')!);
        await userEvent.click(menu.getByRole('button',{name:/Configuration|Settings/}));
        await expect(args.navigate).toHaveBeenCalledWith('config');
        await expect(args.navigate).toHaveBeenCalledTimes(1);
    },
};
