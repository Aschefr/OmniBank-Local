import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { TransferDestination } from './TransferDestination';

const meta = { title:'Opérations/Compte destinataire', component:TransferDestination, args:{
    profiles:[{id:'one', name:'Famille'}, {id:'two', name:'Association'}], t:key => (fr as Record<string,string>)[key],
    accounts:async id => [{ id:id === 'one' ? 1 : 2, name:id === 'one' ? 'Commun' : 'Cotisations', type:'Courant' }], changed:fn(),
} } satisfies Meta<typeof TransferDestination>;
export default meta;
export const SwitchProfile: StoryObj<typeof meta> = {
    play: async ({canvas, userEvent}) => {
        await canvas.findByRole('option', {name:'Commun (Courant)'});
        await userEvent.selectOptions(canvas.getByLabelText(fr.cross_profile_target), 'one');
        await expect(canvas.getByLabelText(fr.cross_profile_account)).toHaveValue('1');
        await userEvent.selectOptions(canvas.getByLabelText(fr.cross_profile_target), 'two');
        await canvas.findByRole('option', {name:'Cotisations (Courant)'});
        await expect(canvas.getByLabelText(fr.cross_profile_account)).toHaveValue('2');
        await expect(canvas.queryByRole('option', {name:'Commun (Courant)'})).toBeNull();
    },
};
export const Unavailable: StoryObj<typeof meta> = {
    args:{ accounts:async () => { throw Error(); } },
    play: async ({canvas}) => {
        await canvas.findByRole('option', {name:fr.error_loading});
        await expect(canvas.getByLabelText(fr.cross_profile_account)).toBeDisabled();
    },
};

export const LateAccountsResponse: StoryObj<typeof meta> = {
    render: args => {
        let finishFirst: (() => void) | undefined;
        return <>
            <TransferDestination {...args} accounts={id => id === 'one'
                ? new Promise(resolve => { finishFirst = () => resolve([{id:1, name:'Ancien', type:'Courant'}]); })
                : Promise.resolve([{id:2, name:'Cotisations', type:'Courant'}])}/>
            <button onClick={() => finishFirst?.()}>Terminer la première requête</button>
        </>;
    },
    play: async ({canvas, userEvent}) => {
        const account = canvas.getByLabelText(fr.cross_profile_account);
        await expect(account).toBeDisabled();
        await userEvent.selectOptions(canvas.getByLabelText(fr.cross_profile_target), 'two');
        await canvas.findByRole('option', {name:'Cotisations (Courant)'});
        await userEvent.click(canvas.getByRole('button'));
        await expect(canvas.getByLabelText(fr.cross_profile_account)).toHaveValue('2');
        await expect(canvas.queryByRole('option', {name:'Ancien (Courant)'})).toBeNull();
    },
};
