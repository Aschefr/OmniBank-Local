import type {EditorFields, EditorServices} from './useOperationEditorFields';
import {useCallback, useMemo, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import fr from '../../static/i18n/fr.json';
import {inferOperationType} from './OperationOptions';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {OperationDialog} from './OperationDialog';

export default {title: 'Transactions/Operation dialog', component: OperationDialog} satisfies Meta<typeof OperationDialog>;
export const ClearReconciliationDate: StoryObj<typeof OperationDialog> = {
    args: {form: {
        adjustDate: fn(), autoCategorizeCurrent: fn(),
        close: fn(), createNewCategory: fn(),
        duplicateCurrent: fn(), handleUndoDeleteBtn: fn(),
        hideNewCatInput: fn(), onClearAfterSaveToggle: fn(),
        onKeepOpenToggle: fn(), renderCategories: fn(),
        save: fn(), showNewCatInput: fn(),
        toggleAutopilotMode: fn(), toggleSkipState: fn(),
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

const t = (key: string) => (fr as Record<string, string>)[key] || key;

const rates = [
    {from_currency: 'USD', to_currency: 'EUR', rate: 0.912345},
    {from_currency: 'GBP', to_currency: 'EUR', rate: 1.125678},
    {from_currency: 'CHF', to_currency: 'GBP', rate: 0.8},
];

function CurrencyEditor({form, mobile, open, deferFirst = false}: React.ComponentProps<typeof OperationDialog> & {deferFirst?: boolean}) {
    const [requests, setRequests] = useState(0);
    const finishFirst = useRef<() => void>(undefined);
    const adapter = useRef<EditorFields | null>(null);
    const bindEditorFields = useCallback((fields: EditorFields | null) => {
        adapter.current = fields;
        fields?.setAccounts({accounts: [{id: 2, name: 'Compte CHF', currency: 'CHF'}]});
    }, []);
    const editorServices = useMemo<EditorServices>(() => ({
        rates: async () => {
            setRequests(count => count + 1);
            if (deferFirst && !finishFirst.current) {
                await new Promise<void>(resolve => { finishFirst.current = resolve; });
            }
            return rates;
        },
        recipientAccounts: async () => [], t,
        pendingWarning: () => fr.cross_profile_pending_warning_generic,
        baseCurrency: () => 'EUR',
    }), [deferFirst]);
    return <>
        <OperationDialog open={open} mobile={mobile} form={{...form, bindEditorFields, editorServices}} />
        <output aria-label="Lectures de taux">{requests}</output>
        <button onClick={() => {
            adapter.current?.updateAmount('72.35');
            adapter.current?.resetCurrency(0, 'NZD');
        }}>Ouvrir une ancienne opération</button>
        <button onClick={() => adapter.current?.reset()}>Réinitialiser l’éditeur</button>
        {deferFirst && <button onClick={() => finishFirst.current?.()}>Terminer la première lecture</button>}
    </>;
}

export const OriginalCurrency: StoryObj<typeof OperationDialog> = {
    args: ClearReconciliationDate.args,
    render: args => <CurrencyEditor {...args} />,
    play: async ({canvas, canvasElement, userEvent}) => {
        const toggle = canvas.getByRole('button', {name: /Devise étrangère/});
        const converted = canvas.getByLabelText('Montant*');
        const original = canvasElement.querySelector<HTMLInputElement>('#op_original_amount')!;
        const currency = canvasElement.querySelector<HTMLSelectElement>('#op_original_currency')!;
        await userEvent.click(toggle);
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await userEvent.type(original, '1234.56');
        await expect(converted).toHaveValue(1126.34);
        await userEvent.selectOptions(currency, 'GBP');
        await expect(converted).toHaveValue(1389.72);
        await userEvent.click(canvas.getByRole('button', {name: /Actualiser le taux/}));
        await expect(canvas.getByLabelText('Lectures de taux')).toHaveTextContent('3');
        await userEvent.selectOptions(canvas.getByLabelText('Depuis'), '2');
        await expect(converted).toHaveValue(1543.2);
        await userEvent.click(toggle);
        await expect(original).not.toBeVisible();
        await userEvent.click(toggle);
        await expect(original).toHaveValue(1234.56);
        await expect(converted).toHaveValue(1543.2);
        await userEvent.click(canvas.getByRole('button', {name: 'Ouvrir une ancienne opération'}));
        await expect(original).toHaveValue(0);
        await expect(currency).toHaveValue('NZD');
        await expect(converted).toHaveValue(72.35);
        await userEvent.click(canvas.getByRole('button', {name: /Réinitialiser/}));
        await expect(original).toHaveValue(null);
        await expect(original).not.toBeVisible();
        await expect(currency.querySelector('option[value="NZD"]')).toBeNull();
    },
};

export const StaleRateResponse: StoryObj<typeof OperationDialog> = {
    args: ClearReconciliationDate.args,
    render: args => <CurrencyEditor {...args} deferFirst />,
    play: async ({canvas, canvasElement, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: /Devise étrangère/}));
        const refresh = canvas.getByRole('button', {name: /Actualiser le taux/});
        await expect(refresh).toHaveAttribute('aria-busy', 'true');
        await userEvent.selectOptions(canvasElement.querySelector<HTMLSelectElement>('#op_original_currency')!, 'GBP');
        await userEvent.type(canvasElement.querySelector<HTMLInputElement>('#op_original_amount')!, '1234.56');
        const converted = canvas.getByLabelText('Montant*');
        await expect(converted).toHaveValue(1389.72);
        await userEvent.click(canvas.getByRole('button', {name: 'Terminer la première lecture'}));
        await expect(converted).toHaveValue(1389.72);
        await expect(refresh).not.toHaveAttribute('aria-busy');
    },
};

const transferServices: EditorServices = {
    rates: async () => [], t, baseCurrency: () => 'EUR',
    recipientAccounts: async profile => profile === 'club'
        ? [{id: 9, name: 'Cotisations', type: 'Courant'}]
        : [{id: 10, name: 'Commun', type: 'Courant'}],
    pendingWarning: () => fr.cross_profile_pending_warning_generic,
};

function TransferEditor({form, mobile, open}: React.ComponentProps<typeof OperationDialog>) {
    const adapter = useRef<EditorFields | null>(null);
    const bindEditorFields = useCallback((fields: EditorFields | null) => {
        adapter.current = fields;
        fields?.setAccounts({accounts: [{id: 1, name: 'Courant'}, {id: 2, name: 'Épargne'}]});
        fields?.setProfiles([{id: 'club', name: 'Club'}, {id: 'family', name: 'Famille'}]);
    }, []);
    return <OperationDialog open={open} mobile={mobile} form={{...form, bindEditorFields, editorServices: transferServices, updateInferredType: () => {
        if (!adapter.current) return;
        const {from, to, cross, recipient} = adapter.current.read();
        const type = inferOperationType(from, cross ? '' : to, cross ? recipient?.account ?? '' : '', false, false);
        flushSync(() => adapter.current?.setType(type, type));
    }}} />;
}

export const AccountAndProfileTransfers: StoryObj<typeof OperationDialog> = {
    args: ClearReconciliationDate.args,
    render: args => <TransferEditor {...args} />,
    play: async ({canvas, canvasElement, userEvent}) => {
        const type = canvasElement.querySelector('#op_inferred_type_display');
        await userEvent.selectOptions(canvas.getByLabelText('Vers'), '2');
        await expect(type).toHaveTextContent('income');
        await userEvent.selectOptions(canvas.getByLabelText('Depuis'), '1');
        await expect(type).toHaveTextContent('transfer');
        const cross = canvas.getByRole('checkbox', {name: /Autre profil/});
        cross.focus();
        await userEvent.keyboard(' ');
        await expect(cross).toBeChecked();
        await expect(canvas.getByLabelText('Vers')).not.toBeVisible();
        await canvas.findByRole('option', {name: 'Cotisations (Courant)'});
        await userEvent.selectOptions(canvas.getByLabelText(fr.cross_profile_target), 'family');
        await canvas.findByRole('option', {name: 'Commun (Courant)'});
        await expect(type).toHaveTextContent('transfer');
        await expect(canvas.getByText(fr.cross_profile_pending_warning_generic)).toBeVisible();
        await userEvent.click(cross);
        await expect(canvas.queryByLabelText(fr.cross_profile_account)).toBeNull();
        await expect(canvas.getByLabelText('Vers')).toHaveValue('2');
    },
};

export const MobileClose: StoryObj<typeof OperationDialog> = {
    args: ClearReconciliationDate.args,
    globals: {viewport: {value: 'mobile1', isRotated: false}},
    parameters: {viewport: {defaultViewport: 'mobile1'}},
    render: args => {
        const adapter = useRef<EditorFields | null>(null);
        const bindEditorFields = useCallback((fields: EditorFields | null) => {
            adapter.current = fields;
            fields?.setOpen(true);
        }, []);
        return <OperationDialog {...args} open={undefined} form={{...args.form, bindEditorFields, close: () => {
            args.form.close();
            adapter.current?.setOpen(false);
        }}} />;
    },
    play: async ({canvas, userEvent, args}) => {
        const close = canvas.getByTitle('Fermer');
        await expect(window.innerWidth).toBeLessThanOrEqual(768);
        await waitFor(() => expect(close).toBeVisible());
        close.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.form.close).toHaveBeenCalledOnce();
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};
