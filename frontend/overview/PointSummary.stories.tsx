import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {PointSummary} from './PointSummary';

const link = {view:'recurrences', focus:{template_ids:[7]}};
const meta = {
    title:'Cockpit/Point de période', component:PointSummary,
    args:{title:'Le point', period:'Du 1 au 31 décembre', text:'Deux dépenses prévues.', detailsLabel:'Masquer le détail',
        details:[{text:'Prochain prélèvement',value:'20,00 €',link}], open:true, toggle:fn(), deepen:fn(), follow:fn()},
} satisfies Meta<typeof PointSummary>;
export default meta;
type Story = StoryObj<typeof meta>;
export const LinkedDetail: Story = {
    play:async ({canvas, args, userEvent}) => {
        const action = canvas.getByRole('button', {name:/Prochain prélèvement/});
        action.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.follow).toHaveBeenCalledWith(link);
    },
};
export const Collapsed: Story = {
    args:{open:false, detailsLabel:'Voir le détail (1)'},
    play:async ({canvas, args, userEvent}) => {
        await expect(canvas.queryByRole('button', {name:/Prochain prélèvement/})).toBeNull();
        await userEvent.click(canvas.getByRole('button', {name:'Voir le détail (1)'}));
        await expect(args.toggle).toHaveBeenCalled();
    },
};
