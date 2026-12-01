import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {ExportColumns} from './ExportColumns';

export default {title:'Settings/CSV export', component:ExportColumns, args:{translate:() => ''}} satisfies Meta<typeof ExportColumns>;

export const ChooseColumns: StoryObj<typeof ExportColumns> = {
    play:async ({canvas, userEvent}) => {
        const columns = canvas.getAllByRole('checkbox');
        await expect(columns).toHaveLength(17);
        const amount = canvas.getByRole('checkbox', {name:'Montant'});
        await expect(amount).toBeChecked();
        await userEvent.click(amount);
        await expect(amount).not.toBeChecked();
        await expect(canvas.getByRole('checkbox', {name:'Date opération'})).toBeChecked();
    },
};
