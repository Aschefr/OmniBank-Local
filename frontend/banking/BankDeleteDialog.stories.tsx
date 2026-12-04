import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {BankDeleteDialog,bankConfirmation} from './BankDeleteDialog';

export default {
    title:'Bank Sync/Delete confirmation', component:BankDeleteDialog,
} satisfies Meta<typeof BankDeleteDialog>;
export const Cancel: StoryObj<typeof BankDeleteDialog> = {
    args:{cancel:fn(), confirm:fn(), t:key => key},
    render:args => <><button onClick={()=>bankConfirmation.current?.({title:'Remove local connection',message:'Review before removing.'})}>Open</button><BankDeleteDialog {...args}/></>,
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('button',{name:'Open'}));
        await expect(canvas.getByRole('dialog',{name:'Remove local connection'})).toBeVisible();
        await userEvent.keyboard('{Escape}');
        await expect(args.cancel).toHaveBeenCalledOnce();
        await expect(args.confirm).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button',{name:'bank_sync_delete_confirm_btn'}));
        await expect(args.confirm).toHaveBeenCalledOnce();
    },
};
