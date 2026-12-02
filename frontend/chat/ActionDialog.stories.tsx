import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ActionDialog} from './ActionDialog';

export default {
    title: 'Chat/Revue d’action',
    component: ActionDialog,
    args: {
        review: {title:'Modifier le budget', subtitle:'Famille <A>', compare:true,
            rows:[{key:'limit', label:'Montant', before:'25', after:'30', strike:true}], confirm:fn(async () => {})},
        t: key => ({btn_validate_edit:'Valider', btn_cancel:'Annuler'}[key] || key),
        close:fn(),
    },
} satisfies Meta<typeof ActionDialog>;

export const ConfirmChange: StoryObj<typeof ActionDialog> = {
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText('25')).toHaveStyle({textDecoration:'line-through'});
        await expect(canvas.getByText('Famille <A>')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:'Valider'}));
        await expect(args.review.confirm).toHaveBeenCalledOnce();
    },
};

export const CancelChange: StoryObj<typeof ActionDialog> = {
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(canvas.getByRole('button', {name:'Annuler'}));
        await expect(args.close).toHaveBeenCalledOnce();
        await expect(args.review.confirm).not.toHaveBeenCalled();
    },
};
