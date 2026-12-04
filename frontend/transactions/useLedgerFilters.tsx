import {useImperativeHandle, useRef, useState, type Ref} from 'react';

import {emptyLedgerFilters, type LedgerFilterControl, type LedgerFilterValues} from './ledgerFilterValues';

export function useLedgerFilters(control?: Ref<LedgerFilterControl>) {
    const [values, setValues] = useState(emptyLedgerFilters);
    const current = useRef(values);
    function update(patch: Partial<LedgerFilterValues>) {
        current.current = {...current.current, ...patch};
        setValues(current.current);
    }
    useImperativeHandle(control, () => ({read: () => current.current, update}), []);
    return {values, update};
}
