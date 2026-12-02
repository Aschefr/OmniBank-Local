import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {OperationDialog} from './OperationDialog';

export default {title: 'Transactions/Operation dialog', component: OperationDialog} satisfies Meta<typeof OperationDialog>;
export const ClearReconciliationDate: StoryObj<typeof OperationDialog> = {
    args: {form: {
        adjustDate: fn(), autoCategorizeCurrent: fn(), cancelLinkSelection: fn(),
        close: fn(), convertForeignAmount: fn(), createNewCategory: fn(),
        duplicateCurrent: fn(), fetchRateOnline: fn(), handleUndoDeleteBtn: fn(),
        hideNewCatInput: fn(), onClearAfterSaveToggle: fn(), onCustomRateInput: fn(),
        onKeepOpenToggle: fn(), onLinkSearchInput: fn(), renderCategories: fn(),
        save: fn(), searchLinkCandidates: fn(), showNewCatInput: fn(),
        submitLink: fn(), toggleAutopilotMode: fn(), toggleCrossProfile: fn(),
        toggleForeignCurrency: fn(), toggleLinkPanel: fn(), toggleSkipState: fn(),
        updateInferredType: fn(),
    }, mobile: {toggleAdvanced: fn(), toggleMenu: fn()}, open: true},
    play: async ({canvasElement, userEvent}) => {
        const input = canvasElement.querySelector<HTMLInputElement>('#op_recon_date')!;
        input.value = '2026-02-28';
        const clear = canvasElement.querySelector<HTMLButtonElement>('[title="Effacer la date"]')!;
        await userEvent.click(clear);
        await expect(input).toHaveValue('');
    },
};
