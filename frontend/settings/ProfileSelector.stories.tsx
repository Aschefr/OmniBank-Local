import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ProfileSelector} from './ProfileSelector';

export default {
    title: 'Navigation/Sélecteur de profil',
    component: ProfileSelector,
    args: {
        profiles: [{id:'first',name:'Famille',has_pin:true}, {id:'second',name:"Association & Cie"}],
        activeId:'first', translate: (_key, fallback) => fallback,
        select:fn(), edit:fn(), create:fn(), lock:fn(),
    },
} satisfies Meta<typeof ProfileSelector>;

export const ProfileActions: StoryObj<typeof ProfileSelector> = {
    play: async ({canvas, userEvent, args}) => {
        const trigger = canvas.getByTitle('Changer de profil');
        await userEvent.click(trigger);
        await userEvent.click(canvas.getByTitle('Éditer le profil'));
        await expect(args.edit).toHaveBeenCalledOnce();
        await expect(args.select).not.toHaveBeenCalled();
        await expect(trigger).toHaveAttribute('aria-expanded','false');
        await userEvent.click(trigger);
        const other=canvas.getByRole('button',{name:/Association & Cie/});
        other.focus();await userEvent.keyboard('{Escape}');
        await expect(trigger).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        other.focus();await userEvent.keyboard('{Enter}');
        await expect(args.select).toHaveBeenCalledWith(args.profiles[1]);
        await userEvent.click(trigger);
        await userEvent.click(canvas.getByText('Créer un profil'));
        await expect(args.create).toHaveBeenCalledOnce();
        await userEvent.click(trigger);
        const lock=canvas.getByRole('button',{name:/Verrouiller la session/});
        lock.focus();await userEvent.keyboard(' ');
        await expect(args.lock).toHaveBeenCalledOnce();
    },
};
