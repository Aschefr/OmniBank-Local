import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, within, waitFor} from 'storybook/test';
import {NavigationProvider,navigationDisplay} from './NavigationPresentation';
import {DesktopNavigation} from './DesktopNavigation';


export default {
    title:'Navigation/Menu Plus',
    component:DesktopNavigation,
    args:{navigate:fn()},
    decorators:[Story => <div style={{width:320}}><link rel="stylesheet" href="/static/css/base/layout.css"/><NavigationProvider><Story/></NavigationProvider></div>],
} satisfies Meta<typeof DesktopNavigation>;

export const OverflowRoutes: StoryObj<typeof DesktopNavigation> = {
    play: async ({canvas, userEvent, args}) => {
        const more = await canvas.findByRole('button',{name:/Plus|More/});
        await userEvent.click(more);
        await expect(more).toHaveAttribute('aria-expanded','true');
        await userEvent.keyboard('{Escape}');
        window.dispatchEvent(new Event('resize'));
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        await expect(more).toHaveFocus();
        await expect(more).toHaveAttribute('aria-expanded','false');
        await userEvent.click(more);
        const menu = within(document.querySelector<HTMLElement>('.nav-more-menu')!);
        await userEvent.click(menu.getByRole('button',{name:/Configuration|Settings/}));
        await expect(args.navigate).toHaveBeenCalledWith('config');
        await expect(args.navigate).toHaveBeenCalledTimes(1);
    },
};

export const VisibleRouteSelection:StoryObj<typeof DesktopNavigation> = {
    play:async ({canvasElement,userEvent,args}) => {
        const journal=canvasElement.querySelector<HTMLButtonElement>('button[data-view="dashboard"]')!;
        await expect(journal).toBeVisible();
        journal.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.navigate).toHaveBeenCalledWith('dashboard');
        navigationDisplay.current?.update({active:'overview',chat:false,simulator:false});
        const cockpit=canvasElement.querySelector<HTMLButtonElement>('button[data-view="overview"]')!;
        await waitFor(()=>expect(cockpit).toHaveClass('active'));
        await expect(journal).not.toHaveClass('active');
        for (const view of ['chat','simulator']) {
            await expect(canvasElement.querySelector('button[data-view="'+view+'"]')).toHaveClass('is-hidden');
        }
        await userEvent.click(cockpit);
        await expect(args.navigate).toHaveBeenCalledWith('overview');
    },
};
