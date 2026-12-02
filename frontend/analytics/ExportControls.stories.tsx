import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ReportFontSize, TypeFilters} from './ExportControls';

export default {
    title: 'Synthèse/Export PDF/Filtres',
    component: TypeFilters,
    args: {
        group: {type:'expense', label:'Dépenses', categories:['Transport','Santé'],
            selected:true, checkedCats:['Transport','Santé'], pageBreak:false},
        save:fn(), changeBreak:fn(), t:() => '',
    },
} satisfies Meta<typeof TypeFilters>;

export const EditSelection: StoryObj<typeof TypeFilters> = {
    play:async ({args,canvas,userEvent}) => {
        const group = canvas.getByLabelText('Dépenses');
        const transport = canvas.getByLabelText('Transport');
        const health = canvas.getByLabelText('Santé');
        await userEvent.click(group);
        await expect(transport).not.toBeChecked();
        await expect(health).not.toBeChecked();
        await userEvent.click(transport);
        await expect(transport).toBeChecked();
        await expect(transport).toHaveAttribute('data-type','expense');
        await expect(health).not.toBeChecked();
        await expect(args.save).toHaveBeenCalledTimes(2);
        await userEvent.click(canvas.getByLabelText(/Saut de page/));
        await expect(args.changeBreak).toHaveBeenCalledWith('expense',true);
    },
};

export const TableTypography: StoryObj<typeof TypeFilters> = {
    render:() => <ReportFontSize field="table" size="small" t={() => ''} changeSize={fontChanged}/>,
    play:async ({canvas,userEvent}) => {
        const size = canvas.getByRole('combobox',{name:'Tableaux :'});
        await expect(size).toHaveValue('small');
        await userEvent.selectOptions(size,'large');
        await expect(fontChanged).toHaveBeenCalledWith('table','large');
    },
};

const fontChanged = fn();
