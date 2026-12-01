import type { StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { filterTransactions } from './filterTransactions';
import fr from '../../static/i18n/fr.json';

const items = [
    { description:'Marché', amount:14.25, type:'expense_var', category:'Courses', from_account_id:1, date_operation:'2026-11-30' },
    { description:'Virement', amount:200, type:'transfer', from_account_id:2, to_account_id:1, date_operation:'2026-11-28' },
];
function SearchExample() {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const shown = filterTransactions(items, {
        view:'history', query, categories:category ? [category] : [], type:'', withAttachments:false, account:1,
        accounts:{1:'Courant',2:'Livret'}, budgets:{}, uncategorized:fr.uncategorized,
        match:(fields, text) => fields.some(field => field?.includes(text)),
    });
    return <><input aria-label={fr.ph_search} value={query} onChange={e => setQuery(e.target.value)}/>
        <select aria-label={fr.col_category} value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">{fr.filter_all_types}</option><option>{fr.uncategorized}</option></select>
        <ul>{shown.map(item => <li key={item.description}>{item.description}</li>)}</ul></>;
}

export default { title:'Opérations/Recherche', component:SearchExample };
export const References: StoryObj<typeof SearchExample> = {
    play: async ({canvas,userEvent}) => {
        await userEvent.type(canvas.getByRole('textbox'), 'Livret');
        await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
        await expect(canvas.getByText('Virement')).toBeVisible();
        await userEvent.clear(canvas.getByRole('textbox'));
        await userEvent.selectOptions(canvas.getByRole('combobox'), fr.uncategorized);
        await expect(canvas.queryByText('Marché')).toBeNull();
        await expect(canvas.getByText('Virement')).toBeVisible();
    },
};
