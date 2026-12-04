export interface LedgerFilterValues {
    categories: string[];
    query: string;
    account: string;
    month: string;
    period: string;
    periodIndex: number;
    start: string;
    end: string;
    type: string;
    unreconciled: boolean;
    attachments: boolean;
}
export interface LedgerFilterControl {
    read(): LedgerFilterValues;
    update(patch: Partial<LedgerFilterValues>): void;
}
export const emptyLedgerFilters: LedgerFilterValues = {categories:[], query:'', account:'', month:'', period:'current', periodIndex:0, start:'', end:'', type:'', unreconciled:false, attachments:false};
