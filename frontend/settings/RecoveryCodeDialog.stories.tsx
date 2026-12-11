import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {RecoveryCodeDialog} from './RecoveryCodeDialog';

export default {component:RecoveryCodeDialog, title:'Profils/Code de récupération',
    args:{code:'DEMO-<A&B>', t:(_key, fallback) => fallback, copy:fn(), confirm:fn()}} satisfies Meta<typeof RecoveryCodeDialog>;

export const Acknowledge: StoryObj<typeof RecoveryCodeDialog> = {
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText(args.code)).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:'Copier'}));
        await expect(args.copy).toHaveBeenCalledWith(args.code, expect.any(HTMLElement));
        await expect(args.confirm).not.toHaveBeenCalled();
        const confirm = canvas.getByRole('button', {name:"J'ai noté ce code"});
        confirm.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.confirm).toHaveBeenCalledTimes(1);
    },
};

// Copie réussie : le bouton le dit ; copie refusée (navigateur intégré sans accès au presse-papiers) : message et code sélectionné
export const CopyFeedback: StoryObj<typeof RecoveryCodeDialog> = {
    args: {copy: fn(async () => {})},
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Copier'}));
        await expect(await canvas.findByRole('button', {name: 'Copié'})).toBeVisible();
        await expect(canvas.queryByRole('alert')).toBeNull();
    },
};

export const CopyRefused: StoryObj<typeof RecoveryCodeDialog> = {
    args: {copy: fn(async () => { throw new Error('NotAllowedError'); })},
    play: async ({canvas, userEvent, args}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Copier'}));
        await expect(await canvas.findByRole('alert')).toHaveTextContent('Copie automatique impossible');
        await expect(window.getSelection()?.toString()).toBe(args.code);
        await expect(canvas.getByRole('button', {name: 'Copier'})).toBeVisible();
    },
};
