import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {BankDeleteDialog} from './BankDeleteDialog';

export default {
    title:'Bank Sync/Delete confirmation', component:BankDeleteDialog,
    decorators:[Story => <><style>{'#confirmDeleteModal { display:flex !important; }'}</style><Story/></>],
} satisfies Meta<typeof BankDeleteDialog>;
export const Cancel: StoryObj<typeof BankDeleteDialog> = {
    args:{cancel:fn(), confirm:fn(), t:key => key},
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('button',{name:'bank_sync_btn_cancel'}));
        await expect(args.cancel).toHaveBeenCalledOnce();
        await expect(args.confirm).not.toHaveBeenCalled();
    },
};
