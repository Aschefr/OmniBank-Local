import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {SuggestInput} from './SuggestInput';

const meta = {
    title: 'Common/Suggestion input', component: SuggestInput,
    args: {list: 'storyList', 'aria-label': 'Libellé', defaultValue: '', onInput: fn()},
    render: args => <div style={{width: 320}}>
        <SuggestInput {...args}/>
        <datalist id="storyList">{['Marché bio', 'Au marché', 'Boulangerie'].map(value => <option key={value} value={value}/>)}</datalist>
    </div>,
} satisfies Meta<typeof SuggestInput>;
export default meta;
type Story = StoryObj<typeof meta>;

export const BrowserList: Story = {
    args: {inApp: false},
    play: async ({canvas}) => {
        await expect(canvas.getByRole('combobox')).toHaveAttribute('list', 'storyList');
    },
};

export const InAppList: Story = {
    args: {inApp: true},
    play: async ({canvas, canvasElement, args, userEvent}) => {
        const input = canvas.getByRole('textbox');
        await expect(input).not.toHaveAttribute('list');
        await userEvent.type(input, 'march');
        const box = canvasElement.querySelector('.suggest-box');
        await expect(box?.firstElementChild).toHaveTextContent('Marché bio');
        await expect(getComputedStyle(box as Element).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
        await userEvent.keyboard('{Escape}');
        await expect(canvasElement.querySelector('.suggest-box')).toBeNull();
        await userEvent.type(input, 'é');
        await userEvent.click(canvas.getByText('Au marché'));
        await expect(input).toHaveValue('Au marché');
        await expect(args.onInput).toHaveBeenLastCalledWith(expect.objectContaining({type: 'input'}));
        await expect(canvasElement.querySelector('.suggest-box')).toBeNull();
    },
};
