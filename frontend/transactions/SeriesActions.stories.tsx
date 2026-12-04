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
const occurrence = {edit:fn(), locate:fn(), detach:fn()};
export const ReconciledOccurrence: Story = {
    render:() => <SeriesActions reconciled t={t} {...occurrence}/>,
    play:async ({canvas,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_edit_recurrence}));
        await expect(occurrence.edit).toHaveBeenCalledOnce();
        const locate = canvas.getByRole('button',{name:fr.btn_go_recurrences});
        locate.focus();
        await userEvent.keyboard('{Enter}');
        await expect(occurrence.locate).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.form_detach_recurrence_title));
        await expect(occurrence.detach).toHaveBeenCalledOnce();
    },
};
