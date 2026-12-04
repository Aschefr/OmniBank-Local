import { useLayoutEffect, useRef, useState } from 'react';
import type { StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { VirtualRows, type VirtualTable } from './VirtualTable';

function ScrollingTable() {
    const table = useRef<VirtualTable<{id:number}> | null>(null);
    useLayoutEffect(() => {
        table.current?.setData(Array.from({length:500}, (_, id) => ({id})));
    }, []);
    return <><button onClick={() => table.current?.reveal(450, 'highlight-flash')}>Afficher l’opération 450</button>
        <button onClick={() => table.current?.setData([])}>Effacer le filtre de test</button>
        <div className="story-scroll" style={{height:180, overflow:'auto'}}><table><VirtualRows id="storyTransactions" control={table} selector=".story-scroll" rowHeight={32} buffer={5}
            empty="Aucune opération" render={(row,_anchor,highlight) => <tr data-id={row.id} className={highlight}><td>Opération {row.id}</td></tr>}/></table></div></>;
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

export const NativeScrollbarAndCleanup: StoryObj<typeof ScrollingTable> = {
    render:function MountedTable() {
        const [visible,setVisible]=useState(true);
        return <><button onClick={()=>setVisible(!visible)}>Changer de vue</button>{visible && <ScrollingTable/>}</>;
    },
    play:async ({canvas,canvasElement,userEvent}) => {
        await expect(await canvas.findByText('Opération 0')).toBeVisible();
        const scroll=canvasElement.querySelector<HTMLElement>('.story-scroll')!;
        const body=scroll.querySelector('tbody')!;
        const removed:EventListenerOrEventListenerObject[]=[];
        const remove=scroll.removeEventListener.bind(scroll);
        scroll.removeEventListener=(type:string,listener:EventListenerOrEventListenerObject,options?:EventListenerOptions|boolean)=>{
            if(type==='scroll') removed.push(listener);
            remove(type,listener,options);
        };
        scroll.scrollTop=scroll.scrollHeight;
        scroll.dispatchEvent(new Event('scroll'));
        await waitFor(()=>expect(canvas.getByText('Opération 499')).toBeInTheDocument());
        await userEvent.click(canvas.getByText('Changer de vue'));
        await expect(body.isConnected).toBe(false);
        await expect(removed).toHaveLength(1);
        await userEvent.click(canvas.getByText('Changer de vue'));
        await expect(await canvas.findByText('Opération 0')).toBeVisible();
    },
};
