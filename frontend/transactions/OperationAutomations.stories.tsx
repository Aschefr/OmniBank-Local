import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { OperationAutomations } from './OperationAutomations';

const meta = {
    title:'Opérations/Automatismes', component:OperationAutomations,
    args:{ t:key => (fr as Record<string,string>)[key], config:{ auto_pilot_enabled:'true', auto_reconcile_transactions:'true' },
        history:async () => [{ label:'Achat <test>', amount:-9.75, decision_type:'reconciliation' }],
        save:fn(async () => true), close:fn() },
} satisfies Meta<typeof OperationAutomations>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SaveChanges: Story = {
    play: async ({canvas, args, userEvent}) => {
        await expect(await canvas.findByText('Achat <test>')).toBeVisible();
        await expect(canvas.getByText('-9.75 €')).toBeVisible();
        const [reconcile, commit] = canvas.getAllByRole('checkbox');
        await expect(reconcile).toBeChecked();
        await userEvent.click(commit);
        await userEvent.click(canvas.getByRole('button', {name:fr.btn_save}));
        await expect(args.save).toHaveBeenCalledWith({ auto_reconcile_transactions:'true', auto_commit_incoming_transactions:'true', auto_close_empty_import_sas:'false' });
        await expect(args.close).toHaveBeenCalledOnce();
    },
};
export const FailedSave: Story = {
    args:{ save:fn(async () => false), history:async () => { throw Error(); } },
    play: async ({canvas, args, userEvent}) => {
        await expect(await canvas.findByText(fr.op_auto_history_empty)).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:fr.btn_save}));
        await expect(args.close).not.toHaveBeenCalled();
        await userEvent.keyboard('{Escape}');
        await expect(args.close).toHaveBeenCalledOnce();
    },
};

export const DismissWithoutSaving:Story = {
    play:async ({canvas,args,userEvent}) => {
        const dialog=canvas.getByRole('dialog');
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_close}));
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_cancel}));
        await userEvent.click(dialog.parentElement!);
        await expect(args.close).toHaveBeenCalledTimes(3);
        await expect(args.save).not.toHaveBeenCalled();
    },
};

export const ToggleEachRule:Story = {
    play:async ({canvasElement,args,userEvent}) => {
        for (const key of ['auto_reconcile_transactions','auto_commit_incoming_transactions','auto_close_empty_import_sas'] as const) {
            const checkbox=canvasElement.querySelector<HTMLInputElement>('#cfg_'+key)!;
            const previous=checkbox.checked;
            checkbox.focus();
            await userEvent.keyboard(' ');
            await expect(checkbox.checked).toBe(!previous);
        }
        await expect(args.save).not.toHaveBeenCalled();
    },
};
