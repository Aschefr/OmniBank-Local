import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {CreateProfileForm} from './CreateProfileDialog';

export default {
    title: 'Configuration/Créer un profil',
    component: CreateProfileForm,
    args: {t: key => (fr as Record<string, string>)[key] ?? key, create: fn(async () => {}),
        preview: fn(), dismiss: fn()},
} satisfies Meta<typeof CreateProfileForm>;

export const ProtectedProfile: StoryObj<typeof CreateProfileForm> = {
    play: async ({canvas, args, userEvent}) => {
        const submit = canvas.getByRole('button', {name: fr.profiles_btn_create});
        await userEvent.click(submit);
        await expect(canvas.getByRole('alert')).toHaveTextContent(fr.msg_name_required);
        await userEvent.type(canvas.getByLabelText(fr.profiles_name_label), 'Association');
        await userEvent.click(canvas.getByRole('checkbox'));
        await userEvent.click(submit);
        await expect(canvas.getByRole('alert')).toHaveTextContent(fr.profiles_create_pin_invalid);
        await userEvent.type(canvas.getByPlaceholderText(fr.profiles_create_pin_hint), '6831');
        await userEvent.selectOptions(canvas.getByLabelText(fr.profiles_currency_label), 'CHF');
        await userEvent.click(canvas.getByRole('button', {name: '🏢'}));
        await userEvent.click(submit);
        await expect(args.create).toHaveBeenCalledWith({
            name: 'Association', icon: '🏢', color: '#6366f1', currency: 'CHF',
            date_format: 'DD/MM/YYYY', pay_cycle_day: 28, pin: '6831',
        });
    },
};
