import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { PickerResults } from './PickerResults';
const meta = {title:'Catégories/Résultats', component:PickerResults, args:{
    current:'Café & thé', items:[{id:1,name:'Café & thé',type:'expense_var',is_closed:false}],
    t:(key: string) => key, select:fn(),
}} satisfies Meta<typeof PickerResults>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Selected: Story = {play:async ({canvas,args,userEvent}) => {
    const item = canvas.getByRole('option',{selected:true});
    await expect(item).toHaveTextContent('Café & thé');
    await userEvent.click(item);
    await expect(args.select).toHaveBeenCalledWith('Café & thé');
}};
export const Empty: Story = {args:{items:[]},play:async ({canvas}) => {
    await expect(canvas.queryAllByRole('option')).toHaveLength(0);
    await expect(canvas.getByText('cat_picker_no_results')).toBeVisible();
}};
