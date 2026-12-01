import { useLayoutEffect, useRef } from 'react';
import type { StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { VirtualTable } from './VirtualTable';

function ScrollingTable() {
    const table = useRef<VirtualTable<{id:number}> | null>(null);
    useLayoutEffect(() => {
        const view = new VirtualTable<{id:number}>({tbodyId:'storyTransactions', scrollContainerSelector:'.story-scroll',
            rowHeight:32, bufferRows:5, empty:'Aucune opération', render: row => <tr data-id={row.id}><td>Opération {row.id}</td></tr>});
        table.current = view;
        const start = setTimeout(() => view.setData(Array.from({length:500}, (_, id) => ({id}))), 0);
        return () => { clearTimeout(start); view.destroy(); table.current = null; };
    }, []);
    return <><button onClick={() => table.current?.reveal(450, 'highlight-flash')}>Afficher l’opération 450</button>
        <button onClick={() => table.current?.setData([])}>Effacer le filtre de test</button>
        <div className="story-scroll" style={{height:180, overflow:'auto'}}><table><tbody id="storyTransactions"/></table></div></>;
}
export default {title:'Opérations/Défilement', component:ScrollingTable};
export const LongList: StoryObj<typeof ScrollingTable> = {
    play: async ({canvas, userEvent}) => {
        await expect(await canvas.findByText('Opération 0')).toBeVisible();
        if (window.innerWidth > 1024) await expect(canvas.queryByText('Opération 450')).toBeNull();
        await userEvent.click(canvas.getByText('Afficher l’opération 450'));
        await waitFor(() => expect(canvas.getByText('Opération 450').closest('tr')).toHaveClass('highlight-flash'));
        await userEvent.click(canvas.getByText('Effacer le filtre de test'));
        await expect(canvas.getByText('Aucune opération')).toBeVisible();
    },
};
