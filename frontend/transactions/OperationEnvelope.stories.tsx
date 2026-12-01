import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { OperationEnvelope } from './OperationEnvelope';

const meta = { title:'Opérations/Enveloppe', component:OperationEnvelope, args:{
    t:key => (fr as Record<string,string>)[key],
    budgets:[{id:1, name:'Voyage <été>', is_project:true}, {id:2, name:'Épargne', envelope_type:'savings'},
        {id:3, name:'Clôturée', is_project:true, is_closed:true}, {id:4, name:'Courses'}],
} } satisfies Meta<typeof OperationEnvelope>;
export default meta;
export const ActiveGroups: StoryObj<typeof meta> = {
    play: async ({canvas, userEvent}) => {
        const select = canvas.getByRole('combobox');
        await expect(canvas.getAllByRole('option')).toHaveLength(3);
        await userEvent.selectOptions(select, '1');
        await expect(select).toHaveDisplayValue('Voyage <été>');
        await userEvent.selectOptions(select, '2');
        await expect(select).toHaveDisplayValue('🏦 Épargne');
    },
};
export const Empty: StoryObj<typeof meta> = {
    args:{ budgets:[] },
    play: async ({canvas}) => { await expect(canvas.queryByRole('combobox')).toBeNull(); },
};
