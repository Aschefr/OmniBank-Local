import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fireEvent, fn, waitFor} from 'storybook/test';
import {NotificationMenu} from './NotificationMenu';
import {requestNotificationMenu} from './menuRequest';

export default {
    title:'Notifications/Menu', component:NotificationMenu,
    args:{refresh:fn(), closeLabel:'Fermer', children:<input aria-label="Recherche"/>},
    render:args => <><button>Extérieur</button><NotificationMenu {...args}/></>,
} satisfies Meta<typeof NotificationMenu>;

export const Dismissal:StoryObj<typeof NotificationMenu> = {
    play:async ({canvas, userEvent, args}) => {
        const bell = canvas.getByTitle('Notifications');
        await userEvent.click(bell);
        await expect(args.refresh).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('textbox'));
        await expect(bell).toHaveAttribute('aria-expanded','true');
        await userEvent.click(canvas.getByRole('button',{name:'Extérieur'}));
        await expect(bell).toHaveAttribute('aria-expanded','false');
        requestNotificationMenu(true);
        await canvas.findByRole('textbox');
        await userEvent.keyboard('{Escape}');
        await expect(bell).toHaveFocus();
        await expect(bell).toHaveAttribute('aria-expanded','false');
        await userEvent.keyboard('{Enter}');
        await canvas.findByRole('textbox');
        await userEvent.click(canvas.getByLabelText('Fermer'));
        await expect(bell).toHaveAttribute('aria-expanded','false');
        requestNotificationMenu(true);
        await canvas.findByRole('textbox');
        requestNotificationMenu(false);
        await waitFor(() => expect(bell).toHaveAttribute('aria-expanded','false'));
        await userEvent.click(bell);
        await userEvent.keyboard('{Enter}');
        await expect(bell).toHaveAttribute('aria-expanded','false');
        await userEvent.click(bell);
        const backdrop = canvas.getByRole('textbox').ownerDocument.getElementById('notifBackdrop')!;
        await expect(backdrop).toHaveClass('active');
        await fireEvent.click(backdrop);
        await expect(bell).toHaveAttribute('aria-expanded','false');
    },
};
