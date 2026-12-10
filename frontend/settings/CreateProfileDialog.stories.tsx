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
            name: 'Association', icon: '🏢', color: '#e7b24f', currency: 'CHF',
            date_format: 'DD/MM/YYYY', pay_cycle_day: 28, pin: '6831',
        });
    },
};
export const DateCycleAndCancel: StoryObj<typeof CreateProfileForm> = {
    play:async ({canvas,userEvent,args}) => {
        await userEvent.type(canvas.getByLabelText(fr.profiles_name_label),'Compte');
        await userEvent.selectOptions(canvas.getByLabelText(fr.profiles_date_format_label),'YYYY-MM-DD');
        const day = canvas.getByLabelText(fr.profiles_pay_cycle_day_label);
        await userEvent.clear(day);
        await userEvent.type(day,'12');
        await userEvent.click(canvas.getByRole('checkbox'));
        await userEvent.click(canvas.getByRole('checkbox'));
        await userEvent.click(canvas.getByRole('button',{name:fr.profiles_btn_create}));
        await expect(args.create).toHaveBeenCalledWith(expect.objectContaining({date_format:'YYYY-MM-DD',pay_cycle_day:12}));
        await expect(args.create).not.toHaveBeenCalledWith(expect.objectContaining({pin:expect.any(String)}));
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_cancel}));
        await expect(args.dismiss).toHaveBeenCalledOnce();
    },
};
