import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { OperationSchedule } from './OperationSchedule';
import { initialSchedule, recurrenceFields } from './recurrenceFields';

const meta = { title:'Opérations/Récurrence', component:OperationSchedule,
    args:{value:initialSchedule(undefined), bimonthly:true, t:key => (fr as Record<string,string>)[key], change:() => {}},
    render:args => {
        const [value, setValue] = useState(args.value);
        return <OperationSchedule {...args} value={value} change={patch => setValue(previous => ({...previous, ...patch}))}/>;
    },
} satisfies Meta<typeof OperationSchedule>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TwiceMonthly: Story = {
    play:async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByText(fr.label_recurring_op));
        await userEvent.selectOptions(canvas.getByRole('combobox'), 'Bi-Monthly');
        await userEvent.type(canvas.getByLabelText(fr.label_day_1), '31');
        await expect(canvas.getByLabelText(fr.label_day_2)).toHaveValue(16);
        await userEvent.type(canvas.getByPlaceholderText(fr.ph_rec_limit), '4');
        await expect(canvas.getByText(fr.rec_limit_limited)).toBeVisible();
        await userEvent.selectOptions(canvas.getByRole('combobox'), 'Monthly');
        await expect(canvas.queryByLabelText(fr.label_day_1)).toBeNull();
        await expect(recurrenceFields({...initialSchedule(undefined), enabled:true, frequency:'Monthly'}, '2026-12-01')).toMatchObject({day_of_month:1});
        await expect(recurrenceFields({...initialSchedule(undefined), enabled:true, frequency:'Bi-Monthly', firstDay:'31', secondDay:'16', limit:'4'}, '2026-12-01'))
            .toMatchObject({frequency:'Bi-Monthly', day_of_month:31, recurrence_day_2:16, max_occurrences:4, is_bimonthly:true});
    },
};
export const LinkedSeries: Story = {
    args:{value:{...initialSchedule({recurrence_id:9, is_yearly:true}), limit:'3'}, bimonthly:false},
    play:async ({canvas, userEvent}) => {
        await expect(canvas.getByRole('checkbox')).toBeDisabled();
        await expect(canvas.getByRole('combobox')).toHaveValue('Yearly');
        await expect(canvas.queryByRole('option', {name:fr.opt_freq_bimonthly})).toBeNull();
        await userEvent.clear(canvas.getByPlaceholderText(fr.ph_rec_limit));
        await expect(canvas.getByText(fr.rec_limit_unlimited)).toBeVisible();
    },
};
