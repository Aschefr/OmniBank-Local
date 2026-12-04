import {useEffect, useMemo, useRef, useState} from 'react';
import {convertAmount, findExchangeRate, type ExchangeRate} from './operationCurrency';
import type {TransferDestinationProps} from './TransferDestination';

type Profile = TransferDestinationProps['profiles'][number];
export interface EditorAccount {id: number; name: string; currency?: string; is_closed?: boolean}
export interface EditorServices {
    rates(): Promise<ExchangeRate[]>;
    recipientAccounts: TransferDestinationProps['accounts'];
    t(key: string): string;
    pendingWarning(name: string): string;
    baseCurrency(): string;
}

const defaults: EditorServices = {
    rates: async () => [], recipientAccounts: async () => [],
    t: key => key === 'error_loading' ? 'Erreur de chargement' : key,
    pendingWarning: name => name ? `Ce virement sera en attente de validation sur le profil ${name}.`
        : 'Ce virement sera en attente de validation sur le profil destinataire.',
    baseCurrency: () => 'EUR',
};

interface Fields {
    open: boolean;
    type: string;
    typeLabel: string;
    amount: string;
    symbol: string;
    accounts: EditorAccount[];
    from: string;
    to: string;
    closedSuffix: string;
    profiles: Profile[];
    cross: boolean;
    recipient?: {profile: string; name: string; account: string};
    foreign: boolean;
    originalAmount: string;
    originalCurrency: string;
    rateInput: string;
    effectiveRate?: number;
    rateTarget: string;
    busy: boolean;
    rateError: boolean;
}

const initialFields: Fields = {
    open: false, type: 'neutral', typeLabel: 'neutral',
    amount: '', symbol: '€', accounts: [], from: '', to: '', closedSuffix: ' (Fermé)',
    profiles: [], cross: false, foreign: false, originalAmount: '', originalCurrency: 'USD',
    rateInput: '', rateTarget: 'EUR', busy: false, rateError: false,
};

export type EditorFields = ReturnType<typeof useOperationEditorFields>['adapter'];

export function useOperationEditorFields(services = defaults, onAccountsChanged?: () => void) {
    const [fields, setFields] = useState(initialFields);
    // Le contrôleur lit le brouillon avant la prochaine validation du rendu React.
    const draft = useRef(fields);
    const revision = useRef(0);
    const callbacks = useRef({services, onAccountsChanged});
    useEffect(() => { callbacks.current = {services, onAccountsChanged}; }, [services, onAccountsChanged]);
    useEffect(() => () => { revision.current++; }, []);

    const adapter = useMemo(() => {
        function update(change: Partial<Fields>) {
            draft.current = {...draft.current, ...change};
            setFields(draft.current);
        }

        function targetCurrency() {
            const {accounts, from} = draft.current;
            return accounts.find(account => String(account.id) === from)?.currency || callbacks.current.services.baseCurrency();
        }

        function applyRate(change: Pick<Fields, 'effectiveRate'> & Partial<Fields>) {
            const amount = convertAmount(change.originalAmount ?? draft.current.originalAmount, change.effectiveRate);
            update(amount === undefined ? change : {...change, amount});
        }

        async function refreshRate(pairChanged = false) {
            const {foreign, originalCurrency: from} = draft.current;
            if (!foreign) return;
            const to = targetCurrency();
            const request = ++revision.current;
            update({
                rateTarget: to, busy: true, rateError: false,
                ...(pairChanged ? {effectiveRate: undefined, rateInput: ''} : {}),
            });
            try {
                const rows = from === to ? [] : await callbacks.current.services.rates();
                if (revision.current !== request) return;
                const rate = findExchangeRate(rows, from, to);
                if (rate) applyRate({effectiveRate: rate, rateInput: rate.toFixed(4)});
            } catch (error) {
                if (revision.current === request) {
                    update({rateError: true});
                    console.error('Échec du chargement des taux de change locaux', error);
                }
            } finally {
                if (revision.current === request) update({busy: false});
            }
        }

        function setAccounts(change: Partial<Pick<Fields, 'from' | 'to' | 'accounts' | 'closedSuffix'>>) {
            const previous = targetCurrency();
            const accounts = change.accounts ?? draft.current.accounts;
            const available = (id: string) => accounts.some(account => String(account.id) === id) ? id : '';
            update({...change,
                from: available(change.from ?? draft.current.from),
                to: available(change.to ?? draft.current.to),
            });
            if (draft.current.foreign && targetCurrency() !== previous) void refreshRate(true);
        }

        function resetCurrency(originalAmount?: number | null, originalCurrency?: string | null) {
            revision.current++;
            const amount = parseFloat(draft.current.amount);
            const rate = originalAmount && Number.isFinite(amount) ? Math.abs(amount / originalAmount) : undefined;
            update({
                foreign: originalAmount != null, originalAmount: originalAmount == null ? '' : String(originalAmount),
                originalCurrency: originalCurrency || 'USD', effectiveRate: rate, rateInput: rate?.toFixed(4) ?? '',
                rateTarget: targetCurrency(), busy: false, rateError: false,
            });
        }

        return {
            read: () => draft.current,
            reset() {
                revision.current++;
                const {open, accounts, closedSuffix, symbol} = draft.current;
                update({...initialFields, open, accounts, closedSuffix, symbol});
            },
            setOpen: (open: boolean) => update({open}),
            setType: (type: string, typeLabel: string) => update({type, typeLabel}),
            updateAmount: (amount: string) => update({amount}),
            updateSymbol: (symbol: string) => update({symbol}),
            setAccounts,
            setProfiles: (profiles: Profile[]) => update({profiles}),
            selectAccount(field: 'from' | 'to', value: string) {
                setAccounts({[field]: value});
                callbacks.current.onAccountsChanged?.();
            },
            setCross(cross: boolean) {
                update({cross, recipient: undefined});
                callbacks.current.onAccountsChanged?.();
            },
            setRecipient(name: string, profile: string, account: string) {
                if (!draft.current.cross) return;
                const selected = draft.current.recipient;
                if (selected?.profile === profile && selected.account === account && selected.name === name) return;
                update({recipient: {name, profile, account}});
                callbacks.current.onAccountsChanged?.();
            },
            resetCurrency,
            refreshRate,
            async toggleCurrency() {
                if (draft.current.foreign) {
                    revision.current++;
                    update({foreign: false, busy: false});
                } else {
                    const changed = draft.current.rateTarget !== targetCurrency();
                    update({foreign: true});
                    if (changed || draft.current.effectiveRate === undefined) await refreshRate(changed);
                }
            },
            setCurrency(originalCurrency: string) {
                update({originalCurrency});
                return refreshRate(true);
            },
            setOriginalAmount(originalAmount: string) {
                applyRate({originalAmount, effectiveRate: draft.current.effectiveRate});
            },
            setRateInput(rateInput: string) {
                revision.current++;
                const rate = parseFloat(rateInput);
                applyRate({rateInput, effectiveRate: rate > 0 ? rate : undefined, busy: false, rateError: false});
            },
            originalValues() {
                const {originalAmount, originalCurrency, foreign} = draft.current;
                const value = parseFloat(originalAmount);
                return {
                    original_amount: foreign && Number.isFinite(value) ? value : null,
                    original_currency: foreign ? originalCurrency || null : null,
                };
            },
        };
    }, []);

    return {fields, adapter, services};
}
