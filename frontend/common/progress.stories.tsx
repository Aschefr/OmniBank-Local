import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, waitFor} from 'storybook/test';
import {useState} from 'react';
import {withButtonLoading} from './progress';

function LoadingExample() {
    const [status, setStatus] = useState('Prêt');
    return <>
        <button onClick={e => withButtonLoading(e.currentTarget, async () => {
            setStatus('En cours');
            await new Promise(resolve => {
                document.addEventListener('loading-example:finish', resolve, {once:true});
            });
            setStatus('Terminé');
        })}>Enregistrer</button>
        <button onClick={() => document.dispatchEvent(new Event('loading-example:finish'))}>Terminer</button>
        <output>{status}</output>
    </>;
}

export default {title:'Commun/Chargement du bouton',component:LoadingExample} satisfies Meta<typeof LoadingExample>;
export const PendingAndComplete: StoryObj<typeof LoadingExample> = {
    play:async ({canvas,userEvent}) => {
        const save = canvas.getByRole('button',{name:'Enregistrer'});
        await userEvent.click(save);
        await expect(save).toBeDisabled();
        await expect(save).toHaveClass('is-loading');
        await userEvent.click(canvas.getByRole('button',{name:'Terminer'}));
        await waitFor(() => expect(save).toBeEnabled());
        await expect(canvas.getByRole('status')).toHaveTextContent('Terminé');
    },
};
