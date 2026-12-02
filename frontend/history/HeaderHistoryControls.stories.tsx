import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {HeaderHistoryControls} from './HeaderHistoryControls';
import {HeaderHistoryState} from './headerState';

const state = new HeaderHistoryState();
state.update({can_undo: true, can_redo: false, undo: {}}, key =>
    key === 'history_undo_prefix' ? 'Annuler' : 'Rien à rétablir', () => 'Loyer');

export default {component: HeaderHistoryControls, title: 'Historique/Commandes globales',
    args: {state, apply: fn(async () => {})}} satisfies Meta<typeof HeaderHistoryControls>;

export const AvailableUndo: StoryObj<typeof HeaderHistoryControls> = {
    play: async ({canvas, args, userEvent}) => {
        const undo = canvas.getByRole('button', {name: 'Annuler : Loyer'});
        await expect(canvas.getByTitle('Rien à rétablir')).toBeDisabled();
        undo.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.apply).toHaveBeenCalledWith('undo');
    },
};
