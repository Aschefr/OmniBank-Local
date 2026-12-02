import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {OperationDialog} from './OperationDialog';

export default {title: 'Transactions/Operation dialog', component: OperationDialog} satisfies Meta<typeof OperationDialog>;
export const ClearReconciliationDate: StoryObj<typeof OperationDialog> = {
    args: {form: {
        adjustDate: fn(), autoCategorizeCurrent: fn(),
        close: fn(), convertForeignAmount: fn(), createNewCategory: fn(),
        duplicateCurrent: fn(), fetchRateOnline: fn(), handleUndoDeleteBtn: fn(),
        hideNewCatInput: fn(), onClearAfterSaveToggle: fn(), onCustomRateInput: fn(),
        onKeepOpenToggle: fn(), renderCategories: fn(),
        save: fn(), showNewCatInput: fn(),
        toggleAutopilotMode: fn(), toggleCrossProfile: fn(),
        toggleForeignCurrency: fn(), toggleSkipState: fn(),
        updateInferredType: fn(),
    }, mobile: {toggleAdvanced: fn()}, open: true},
    play: async ({canvasElement, userEvent}) => {
        const input = canvasElement.querySelector<HTMLInputElement>('#op_recon_date')!;
        input.value = '2026-02-28';
        const clear = canvasElement.querySelector<HTMLButtonElement>('[title="Effacer la date"]')!;
        await userEvent.click(clear);
        await expect(input).toHaveValue('');
    },
};

export const MobileActions: StoryObj<typeof OperationDialog> = {
    args: ClearReconciliationDate.args,
    play: async ({canvasElement, args}) => {
        const source = canvasElement.querySelector<HTMLButtonElement>('#op_dup_btn')!;
        const more = canvasElement.querySelector<HTMLButtonElement>('#op_m_more')!;
        source.style.display = 'inline-flex';
        await waitFor(() => expect(more.hidden).toBe(false));
        more.click();
        await waitFor(() => expect(more).toHaveAttribute('aria-expanded','true'));
        const item = canvasElement.querySelector<HTMLButtonElement>('#op_m_menu button')!;
        item.click();
        await expect(args.form.duplicateCurrent).toHaveBeenCalledTimes(1);
        source.textContent = 'Nouveau libellé';
        await waitFor(() => expect(item.textContent).toBe('Nouveau libellé'));
        source.disabled = true;
        await waitFor(() => expect(item.disabled).toBe(true));
        canvasElement.querySelector<HTMLElement>('#op_modal_title')!.click();
        await waitFor(() => expect(more).toHaveAttribute('aria-expanded','false'));
    },
};
