import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {RestoreSecretsDialog} from './RestoreSecrets';

export default {title:'Maintenance/Restauration de profils', component:RestoreSecretsDialog, args:{
    profiles:[{id:'a',name:'Famille',encrypted:true,needs_new_pin:true},{id:'b',name:'Association',encrypted:false,needs_new_pin:false}],
    close:fn(),
}} satisfies Meta<typeof RestoreSecretsDialog>;

export const RestoreOneProfile: StoryObj<typeof RestoreSecretsDialog> = {
    play:async ({canvas, args, userEvent}) => {
        await userEvent.type(canvas.getByLabelText('Code — Famille'), ' fixture ');
        await userEvent.type(canvas.getByLabelText('Nouveau code PIN — Famille'), '1234');
        await userEvent.click(canvas.getByRole('button', {name:'Restaurer'}));
        await expect(args.close).toHaveBeenCalledWith({a:{secret:'fixture',new_pin:'1234'}});
    },
};

export const CancelRetry: StoryObj<typeof RestoreSecretsDialog> = {
    args:{errorText:'Code incorrect'},
    play:async ({canvas, args, userEvent}) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent('Code incorrect');
        await userEvent.click(canvas.getByRole('button', {name:'Annuler'}));
        await expect(args.close).toHaveBeenCalledWith(null);
    },
};
