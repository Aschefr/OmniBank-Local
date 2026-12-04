import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {PayCycle,ProfileSecurity} from './WizardSteps';

export default {title:'Setup/Pay cycle', component:PayCycle} satisfies Meta<typeof PayCycle>;
export const TwiceMonthly: StoryObj<typeof PayCycle> = {
    args:{
        config:{base_pay_type:'bimonthly', enable_bimonthly:'true', base_pay_day:1, base_pay_day_2:15},
        actions:{_nav:fn(), _savePayDay:fn(), _saveProfileSecurity:fn()}, t:key => key,
    },
    play:async ({canvas, args, userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:/wizard_btn_back/}));
        await expect(args.actions._nav).toHaveBeenCalledWith(-1);
        await userEvent.click(canvas.getByRole('button',{name:/wizard_btn_skip_step/}));
        await expect(args.actions._nav).toHaveBeenCalledWith(1);
        const checkbox = canvas.getByRole('checkbox');
        const secondDay = canvas.getByPlaceholderText('ex: 10');
        await expect(checkbox).toBeChecked();
        await expect(secondDay).toHaveValue(15);
        await userEvent.click(checkbox);
        await expect(secondDay).not.toBeVisible();
        await userEvent.click(checkbox);
        await expect(secondDay).toHaveValue(15);
        const firstDay = canvas.getByPlaceholderText('ex: 28');
        await userEvent.clear(firstDay);
        await userEvent.type(firstDay,'7');
        await userEvent.clear(secondDay);
        await userEvent.type(secondDay,'21');
        const amount = canvas.getByPlaceholderText('wizard_pay_amount_ph');
        await userEvent.type(amount,'1032.45');
        await userEvent.click(canvas.getByRole('button',{name:/wizard_btn_next/}));
        await expect(args.actions._savePayDay).toHaveBeenCalledWith({day:'7',day2:'21',isBimonthly:true,amount:'1032.45'});
    },
};

export const Security:StoryObj<typeof ProfileSecurity> = {
    render:args => <ProfileSecurity {...args}/>,
    args:{t:key=>key,profileName:'Local',actions:{_nav:fn(),_savePayDay:fn(),_saveProfileSecurity:fn()}},
    play:async ({canvas,userEvent,args}) => {
        const name = canvas.getByLabelText('wizard_profile_name_label');
        await userEvent.clear(name);
        await userEvent.type(name,'Maison');
        await userEvent.click(canvas.getByRole('checkbox',{name:/wizard_profile_pin_enable/}));
        await userEvent.type(canvas.getByLabelText('wizard_profile_pin_label'),'1234');
        await userEvent.type(canvas.getByLabelText('wizard_profile_pin_confirm_label'),'1234');
        await userEvent.click(canvas.getByRole('checkbox',{name:/wizard_autobackup_enable/}));
        await userEvent.click(canvas.getByRole('button',{name:/wizard_btn_next/}));
        await expect(args.actions._saveProfileSecurity).toHaveBeenCalledWith({name:'Maison',pin:'1234',pinConfirm:'1234',pinEnabled:true,autoBackup:false});
    },
};
