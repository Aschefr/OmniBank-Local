import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { OperationDescription } from './OperationDescription';
import { OperationOptions, accountOptions, categoryOptions, inferOperationType } from './OperationOptions';

const match = { from_account_id:1, to_account_id:null, category:'Courses' };
const meta = {
    title: 'Opérations/Saisie', component: OperationDescription,
    args: { history:{ 'Marché <bio>':match, 'Au marché':match }, placeholder:'Description', customSuggestions:false, onMatch:fn() },
} satisfies Meta<typeof OperationDescription>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NativeSuggestions: Story = {
    play: async ({canvas, canvasElement, args, userEvent}) => {
        const input = canvas.getByRole('combobox');
        await expect(input).toHaveAttribute('list', 'descList');
        await expect(canvasElement.querySelector('datalist option')).toHaveValue('Marché <bio>');
        await userEvent.type(input, 'Marché <bio>');
        await expect(args.onMatch).toHaveBeenCalledWith(match);
    },
};

export const AndroidSuggestions: Story = {
    args: { customSuggestions:true },
    play: async ({canvas, canvasElement, args, userEvent}) => {
        const input = canvas.getByRole('textbox');
        await userEvent.type(input, 'march');
        await expect(canvasElement.querySelector('#descSuggestBox')?.firstElementChild).toHaveTextContent('Marché <bio>');
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByText('Marché <bio>')).toBeNull();
        await userEvent.type(input, 'é');
        await userEvent.click(canvas.getByText('Marché <bio>'));
        await expect(input).toHaveValue('Marché <bio>');
        await expect(input).toHaveFocus();
        await expect(args.onMatch).toHaveBeenCalledWith(match);
    },
};

export const HistoricalAccountsAndCategories: Story = {
    render: () => <>
        <select aria-label="Compte" defaultValue="2"><OperationOptions options={accountOptions([
            { id:1, name:'Courant' }, { id:2, name:'Archives', is_closed:true }, { id:3, name:'Clôturé', is_closed:true },
        ], '2', true, ' (Fermé)')}/></select>
        <select aria-label="Catégorie" defaultValue="Ancienne"><OperationOptions options={categoryOptions([
            { name:'Ancienne', type:'expense_var', is_closed:true }, { name:'Salaire', type:'income' },
        ], inferOperationType('2', '', '', false, false), 'Ancienne', '-- Sans catégorie --', () => false)}/></select>
    </>,
    play: async ({canvas, userEvent}) => {
        await expect(canvas.getAllByRole('option')).toHaveLength(5);
        await expect(canvas.getByLabelText('Compte')).toHaveDisplayValue('Archives (Fermé)');
        await expect(canvas.getByLabelText('Catégorie')).toHaveValue('Ancienne');
        await userEvent.selectOptions(canvas.getByLabelText('Compte'), '');
        await expect(canvas.getByLabelText('Compte')).toHaveValue('');
    },
};

export const RestoreBankDescription: Story = {
    args: { original:{ description:'Marché <bio>', label:'En banque :', restore:'Restaurer', bankAmount:'0,00 €' } },
    play: async ({canvas, args, userEvent}) => {
        await expect(canvas.getByText('0,00 €')).toHaveClass('privacy-blur');
        await userEvent.click(canvas.getByRole('button', {name:'(Restaurer)'}));
        await expect(canvas.getByRole('combobox')).toHaveValue('Marché <bio>');
        await expect(args.onMatch).toHaveBeenCalledWith(match);
    },
};
