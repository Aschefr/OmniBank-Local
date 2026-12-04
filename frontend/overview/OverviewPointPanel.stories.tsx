import {useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {OverviewPointPanel, overviewPoint} from './overviewPoint';
import {pointService, type PointData} from './pointService';

const link = {view:'recurrences', focus:{template_ids:[7]}};
const result: PointData = {
    available:true, summary:'Solde du cycle', markdown:'Solde du cycle',
    details:[{text:'Assurance', value:'20,17 €', link}],
};
const fetch = fn(async ():Promise<PointData> => result);
const follow = fn();
const service = {...pointService, _open: () => false, fetch, follow};

function Example() {
    const [visible, setVisible] = useState(true);
    return <>
        <button onClick={() => void overviewPoint.load()}>Actualiser</button>
        <button onClick={() => setVisible(false)}>Quitter</button>
        {visible && <OverviewPointPanel service={service} pollInterval={30}/>}
    </>;
}

export default {title:'Cockpit/Point de période interactif', component:Example} satisfies Meta<typeof Example>;
type Story = StoryObj<typeof Example>;

export const ExpandAndFollow: Story = {
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByText('Actualiser'));
        await canvas.findByText('Solde du cycle');
        const button = canvas.getByRole('button', {name:/Voir le détail/});
        button.focus();
        await userEvent.keyboard('{Enter}');
        const item = canvas.getByRole('button', {name:/Assurance/});
        await expect(item).toHaveTextContent('20,17 €');
        await userEvent.click(item);
        await expect(follow).toHaveBeenCalledWith(link);
        await userEvent.click(canvas.getByRole('button', {name:/Masquer le détail/}));
        await expect(canvas.queryByRole('button', {name:/Assurance/})).toBeNull();
    },
};

export const IgnoreLateSummary: Story = {
    play: async ({canvas, userEvent}) => {
        let finish!: (data:PointData) => void;
        fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        await userEvent.click(canvas.getByText('Actualiser'));
        await userEvent.click(canvas.getByText('Actualiser'));
        await canvas.findByText('Solde du cycle');
        finish({...result, summary:'Ancien résultat', ai:{writing:true}});
        await userEvent.click(canvas.getByText('Quitter'));
        await waitFor(() => expect(canvas.queryByText('Solde du cycle')).toBeNull());
        await new Promise(resolve => setTimeout(resolve, 75));
        await expect(fetch).toHaveBeenCalledTimes(2);
    },
};
