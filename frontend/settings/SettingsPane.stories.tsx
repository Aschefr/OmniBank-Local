import {useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, waitFor} from 'storybook/test';
import {SettingsPane} from './SettingsPane';

function SearchFixture() {
    const [active,setActive] = useState('general');
    const [query,setQuery] = useState('');
    const [late,setLate] = useState(false);
    const [mounted,setMounted] = useState(true);
    return <>
        <input aria-label="Search" value={query} onChange={event => setQuery(event.currentTarget.value)}/>
        <button onClick={() => { setActive('ai'); setQuery(''); }}>Assistant</button>
        <button onClick={() => setLate(true)}>Finish loading</button>
        <button onClick={() => setMounted(false)}>Leave settings</button>
        {mounted && <>
            <SettingsPane tab="general" active={active} query={query}>
                <div className="config-card">General preferences</div>
                <div className="config-card" style={{display:'none'}}>Private Ollama</div>
            </SettingsPane>
            <SettingsPane tab="ai" active={active} query={query}>
                <div className="config-card">Adresse Ollama</div>
                <div className="config-card">{late ? 'Cached models' : 'Loading'}</div>
            </SettingsPane>
        </>}
    </>;
}

export default {title:'Configuration/Recherche',component:SearchFixture} satisfies Meta<typeof SearchFixture>;
export const CrossTabSearch: StoryObj<typeof SearchFixture> = {
    play:async ({canvas,userEvent}) => {
        const search = canvas.getByRole('textbox',{name:'Search'});
        await waitFor(() => expect(canvas.getByText('General preferences')).toBeVisible());
        await expect(canvas.getByText('Adresse Ollama')).not.toBeVisible();
        await userEvent.type(search,'Ollama');
        await waitFor(() => expect(canvas.getByText('Adresse Ollama')).toBeVisible());
        await expect(canvas.getByText('General preferences')).not.toBeVisible();
        await expect(canvas.getByText('Private Ollama')).not.toBeVisible();
        await userEvent.clear(search);
        await userEvent.type(search,'models');
        await userEvent.click(canvas.getByRole('button',{name:'Finish loading'}));
        await waitFor(() => expect(canvas.getByText('Cached models')).toBeVisible());
        await userEvent.click(canvas.getByRole('button',{name:'Assistant'}));
        await expect(search).toHaveValue('');
        await waitFor(() => expect(canvas.getByText('Adresse Ollama')).toBeVisible());
        await userEvent.type(search,'Ollama');
        await userEvent.click(canvas.getByRole('button',{name:'Leave settings'}));
        await expect(canvas.queryByText('Adresse Ollama')).toBeNull();
    },
};
