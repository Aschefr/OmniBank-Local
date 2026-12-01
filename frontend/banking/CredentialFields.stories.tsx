import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {CredentialFields} from './CredentialFields';

export default {title:'Banque/Identifiants', component:CredentialFields, args:{t:key => key,
    fields:[{id:'region', type:'select', label:'Région', choices:{n:'Nord', s:'Sud'}, default:'s'},
        {id:'remember', type:'checkbox', label:'Mémoriser', default:'true'}],
}} satisfies Meta<typeof CredentialFields>;

export const BackendChoices: StoryObj<typeof CredentialFields> = {
    play:async ({canvas,userEvent}) => {
        const region = canvas.getByRole('combobox', {name:'Région'});
        await expect(region).toHaveValue('s');
        await userEvent.selectOptions(region, 'n');
        await expect(region).toHaveValue('n');
        await expect(canvas.getByRole('checkbox', {name:'Mémoriser'})).toBeChecked();
    },
};
