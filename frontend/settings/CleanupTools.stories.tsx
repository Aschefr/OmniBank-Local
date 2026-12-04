import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {CleanupDialog, CleanupTools} from './CleanupTools';

export default {title:'Maintenance/Outils', component:CleanupTools, args:{select:fn()}} satisfies Meta<typeof CleanupTools>;
export const SelectTool: StoryObj<typeof CleanupTools> = {
    play:async ({canvas, userEvent, args}) => {
        await expect(canvas.getAllByRole('button')).toHaveLength(5);
        const orphan = canvas.getByRole('button', {name:/Opérations orphelines/});
        orphan.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.select).toHaveBeenCalledWith('orphan_recurrences');
        await userEvent.click(canvas.getByRole('button',{name:/Catégories mal classées/}));
        await expect(args.select).toHaveBeenCalledWith('misplaced_categories');
    },
};


export const ScanAndClose: StoryObj<typeof CleanupDialog> = {
    render:args=><CleanupDialog {...args}/>,
    args:{visible:true, close:fn(), rescan:fn(), select:fn(), active:'orphan_recurrences',
        error:null, overview:{total_anomalies:3,tools:{orphan_recurrences:{count:3}}}},
    play:async({canvas,args,userEvent})=>{
        await expect(canvas.getByRole('dialog')).toBeVisible();
        await expect(canvas.getByRole('button',{pressed:true})).toHaveTextContent('3');
        await userEvent.click(canvas.getByRole('button',{name:/analy/i}));
        await expect(args.rescan).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:/fermer|close/i}));
        await expect(args.close).toHaveBeenCalledOnce();
    },
};
