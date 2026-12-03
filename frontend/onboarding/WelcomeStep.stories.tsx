import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {WelcomeStep} from './WelcomeStep';

export default {title:'Setup/Welcome',component:WelcomeStep} satisfies Meta<typeof WelcomeStep>;

export const Preferences: StoryObj<typeof WelcomeStep> = {
    args:{initialTheme:'dark',initialCurrency:'EUR',initialOrg:false,language:'fr',t:key=>key,
        setLanguage:fn(async () => {}),applyTheme:fn(),start:fn(async () => false)},
    play:async ({canvas,userEvent,args}) => {
        await userEvent.selectOptions(canvas.getByRole('combobox'),'CHF');
        await userEvent.click(canvas.getByRole('checkbox'));
        await userEvent.click(canvas.getByRole('button',{name:'English'}));
        await expect(args.setLanguage).toHaveBeenCalledWith('en');
        await expect(canvas.getByRole('button',{name:'English'})).toHaveAttribute('aria-pressed','true');
        await expect(canvas.getByRole('combobox')).toHaveValue('CHF');
        const theme = canvas.getByRole('button',{name:'wizard_theme_light'});
        theme.focus();
        await userEvent.keyboard('{Enter}');
        await expect(theme).toHaveAttribute('aria-pressed','true');
        await expect(args.applyTheme).toHaveBeenCalledWith('light');
        await userEvent.click(canvas.getByRole('button',{name:/wizard_btn_start/}));
        await expect(args.start).toHaveBeenCalledWith('CHF',true);
        await expect(canvas.getByRole('checkbox')).not.toBeChecked();
    },
};
