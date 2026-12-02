import {useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {showInlinePrompt} from './dialogs';

function PromptExample() {
    const [answer, setAnswer] = useState<string | null>('');
    return <>
        <button onClick={async () => setAnswer(await showInlinePrompt('Libellé', 'Café'))}>Modifier</button>
        <div id="promptMount"/>
        <output>{answer ?? 'Annulé'}</output>
    </>;
}
export default {title:'Navigation/Saisie',component:PromptExample} satisfies Meta<typeof PromptExample>;
export const KeyboardAndCancel: StoryObj<typeof PromptExample> = {
    play:async ({canvas,userEvent}) => {
        const edit = canvas.getByRole('button',{name:'Modifier'});
        await userEvent.click(edit);
        const input = canvas.getByRole('textbox', {name: 'Libellé'});
        await expect(input).toHaveFocus();
        await userEvent.clear(input);
        await userEvent.type(input,'Thé{Enter}');
        await expect(canvas.getByRole('status')).toHaveTextContent('Thé');
        await userEvent.click(edit);
        await userEvent.click(canvas.getByRole('button',{name:'Annuler'}));
        await expect(canvas.getByRole('status')).toHaveTextContent('Annulé');
    },
};
