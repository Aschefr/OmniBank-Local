import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { PropagationDialog, SeriesActions } from './SeriesActions';

const t = (key: string) => (fr as Record<string,string>)[key];
const meta = {title:'Opérations/Modification de série', component:PropagationDialog, args:{t, canStartSeries:true, choose:fn()}} satisfies Meta<typeof PropagationDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Choices: Story = {
    play:async ({canvas, args, userEvent}) => {
        for (const [label, choice] of [[fr.btn_propagate_all,'future'],[fr.btn_propagate_single,'single'],[fr.btn_propagate_new_series,'new-series'],[fr.btn_cancel,'cancel']]) {
            await userEvent.click(canvas.getByRole('button', {name:label}));
            await expect(args.choose).toHaveBeenLastCalledWith(choice);
        }
    },
};
export const ReconciledOccurrence: Story = {
    render:() => <SeriesActions reconciled t={t} edit={fn()} locate={fn()} detach={fn()}/>,
    play:async ({canvas}) => {
        await expect(canvas.getByTitle(fr.form_detach_recurrence_title)).toHaveTextContent(fr.form_detach_recurrence_btn);
    },
};
