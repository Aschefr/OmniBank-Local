import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {AccountsStep} from './AccountsStep';

export default {
    title:'Assistant/Comptes',
    component:AccountsStep,
    args:{mode:'manual',currency:'EUR',accounts:[],main:null,bankLoaded:true,linked:true,
        banks:[{id:71,name:'Banque <Locale>',count:2}],t:key => (fr as Record<string,string>)[key] ?? key,
        money:(value,currency) => value+' '+currency,changeMode:fn(),connect:fn(),map:fn(),add:fn(async () => true),
        remove:fn(),chooseMain:fn(),back:fn(),next:fn()},
    render:function Step(args) {
        const [mode,setMode] = useState(args.mode);
        return <AccountsStep {...args} mode={mode} changeMode={setMode}/>;
    },
} satisfies Meta<typeof AccountsStep>;

export const ManualAndBank:StoryObj<typeof AccountsStep> = {
    play:async ({canvas,args,userEvent}) => {
        const name = canvas.getByLabelText(fr.wizard_acc_name);
        await userEvent.type(name,'Courant');
        await userEvent.selectOptions(canvas.getByLabelText(fr.wizard_acc_type),'Livret');
        await userEvent.selectOptions(canvas.getByLabelText(fr.acc_th_currency),'USD');
        await userEvent.type(canvas.getByLabelText(fr.wizard_acc_balance),'-12.34');
        const sync = canvas.getByRole('button',{name:new RegExp(fr.wizard_entry_sync)});
        sync.focus();
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByText('Banque <Locale>')).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:fr.wizard_bank_edit_mapping}));
        await userEvent.click(canvas.getByRole('button',{name:fr.wizard_bank_add_another}));
        await expect(args.connect).toHaveBeenCalledOnce();
        await expect(args.map).toHaveBeenCalledWith(71);
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.wizard_entry_manual)}));
        await expect(name).toHaveValue('Courant');
        await userEvent.click(canvas.getByRole('button',{name:'+ '+fr.wizard_btn_add_account}));
        await expect(args.add).toHaveBeenCalledWith({name:'Courant',type:'Livret',currency:'USD',initial_balance:-12.34});
        await expect(name).toHaveValue('');
        for(const label of [fr.wizard_entry_import,fr.wizard_entry_demo]) {
            const tile = canvas.getByRole('button',{name:new RegExp(label)});
            await userEvent.click(tile);
            await expect(tile).toHaveAttribute('aria-pressed','true');
        }
    },
};

export const ManageAccounts:StoryObj<typeof AccountsStep> = {
    args:{accounts:[{id:3,name:'Épargne',type:'Livret',currency:'EUR',initial_balance:105.28}]},
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByTitle(fr.acc_set_main));
        await expect(args.chooseMain).toHaveBeenCalledWith(3);
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_delete+' Épargne'}));
        await expect(args.remove).toHaveBeenCalledWith(3);
    },
};
