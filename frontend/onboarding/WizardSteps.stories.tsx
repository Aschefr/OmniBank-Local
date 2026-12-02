import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {PayCycle} from './WizardSteps';

export default {title:'Setup/Pay cycle', component:PayCycle} satisfies Meta<typeof PayCycle>;
export const TwiceMonthly: StoryObj<typeof PayCycle> = {
    args:{
        config:{base_pay_type:'bimonthly', enable_bimonthly:'true', base_pay_day:1, base_pay_day_2:15},
        actions:{_nav:fn(), _savePayDay:fn(), _saveProfileSecurity:fn()}, t:key => key,
    },
    play:async ({canvas, userEvent}) => {
        const checkbox = canvas.getByRole('checkbox');
        const secondDay = canvas.getByPlaceholderText('ex: 10');
        await expect(checkbox).toBeChecked();
        await expect(secondDay).toHaveValue(15);
        await userEvent.click(checkbox);
        await expect(secondDay).not.toBeVisible();
        await userEvent.click(checkbox);
        await expect(secondDay).toHaveValue(15);
    },
};
