import {useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {AddConnectionDialog} from './AddConnectionDialog';

export default {
    title: 'Banque/Ajouter une connexion',
    component: AddConnectionDialog,
    args: {
        banks: [{name:'demo', description:'Banque de test'}],
        unlocked:false, existing:false, days:0,
        t:key => fr[key as keyof typeof fr] ?? key,
        matches:(values, query) => values.some(value => value?.toLowerCase().includes(query.toLowerCase())),
        close:fn(), importFile:fn(), save:fn(async () => {}),
    },
} satisfies Meta<typeof AddConnectionDialog>;

type Story = StoryObj<typeof AddConnectionDialog>;

export const Credentials: Story = {
    play: async ({canvas, args, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name:new RegExp(fr.bank_link_method_online_title.replace(/\s*\(.*\)/, ''))}));
        await userEvent.click(canvas.getByRole('button',{name:fr.bank_link_back_to_methods}));
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.bank_link_method_online_title.replace(/\s*\(.*\)/, ''))}));
        await userEvent.type(canvas.getByRole('searchbox'), 'introuvable');
        await expect(canvas.getByText(fr.bank_sync_no_banks_found)).toBeVisible();
        await userEvent.clear(canvas.getByRole('searchbox'));
        await userEvent.click(canvas.getByRole('button', {name:/Banque de test/}));
        await userEvent.click(canvas.getByRole('button',{name:fr.bank_sync_change_bank_btn}));
        await userEvent.click(canvas.getByRole('button',{name:/Banque de test/}));
        await userEvent.click(canvas.getByRole('button', {name:fr.bank_sync_save_btn}));
        await expect(canvas.getByRole('alert')).toHaveTextContent(fr.bank_sync_master_pw_required);
        await userEvent.type(canvas.getByLabelText(fr.bank_sync_login_field), '  exemple  ');
        await userEvent.type(canvas.getByLabelText(fr.bank_sync_password_field), ' exemple ');
        await userEvent.type(canvas.getByLabelText(fr.bank_sync_master_pw_title), 'coffre-test');
        await userEvent.click(canvas.getByRole('button', {name:fr.bank_sync_save_btn}));
        await expect(args.save).toHaveBeenCalledWith('demo', 'Banque de test', 'coffre-test', {login:'exemple',password:' exemple '});
    },
};

export const FileImport: Story = {
    render: args => {
        const [open, setOpen] = useState(true);
        return <>{open && <AddConnectionDialog {...args} importFile={() => { setOpen(false); args.importFile(); }}/>}</>;
    },
    play: async ({canvas, args, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name:/Excel/}));
        await expect(args.importFile).toHaveBeenCalledOnce();
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};
