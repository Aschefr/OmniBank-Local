import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {CleanupTools} from './CleanupTools';

export default {title:'Maintenance/Outils', component:CleanupTools, args:{select:fn()}} satisfies Meta<typeof CleanupTools>;
export const SelectTool: StoryObj<typeof CleanupTools> = {
    play:async ({canvas, userEvent, args}) => {
        await expect(canvas.getAllByRole('button')).toHaveLength(5);
        const orphan = canvas.getByRole('button', {name:/Opérations orphelines/});
        orphan.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.select).toHaveBeenCalledWith('orphan_recurrences');
    },
};
