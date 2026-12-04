import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { CategoryFilter } from './CategoryFilter';

const meta = {
    title:'Opérations/Filtre par catégorie', component:CategoryFilter,
    args:{ id:'historyCategoryFilter', items:['Courses', 'Maison <test>', 'Santé'], journal:false, selected:[], change:fn(),
        t:key => (fr as Record<string,string>)[key], matches:(value, query) => value.toLowerCase().includes(query.toLowerCase()) },
    render:args => {
        const [selected, setSelected] = useState<string[]>(args.selected);
        return <CategoryFilter {...args} selected={selected} change={values => { setSelected(values); args.change(values); }}/>;
    },
} satisfies Meta<typeof CategoryFilter>;
export default meta;

export const SearchAndReset: StoryObj<typeof meta> = {
    play: async ({canvas, args, userEvent}) => {
        const toggle = canvas.getByRole('button');
        await userEvent.click(toggle);
        const search = canvas.getByRole('textbox');
        await expect(search).toHaveFocus();
        await userEvent.type(search, 'maison');
        await expect(canvas.queryByRole('checkbox', { name:'Courses' })).toBeNull();
        await userEvent.click(canvas.getByRole('checkbox', { name:'Maison <test>' }));
        await userEvent.clear(search);
        await userEvent.click(canvas.getByRole('checkbox', { name:'Courses' }));
        await expect(args.change).toHaveBeenLastCalledWith(['Maison <test>', 'Courses']);
        await userEvent.keyboard('{Escape}');
        await expect(toggle).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await userEvent.click(canvas.getByRole('checkbox', { name:fr.filter_all_categories }));
        await expect(args.change).toHaveBeenLastCalledWith([]);
        await userEvent.click(toggle.ownerDocument.body);
        await expect(toggle).toHaveAttribute('aria-expanded','false');
    },
};
