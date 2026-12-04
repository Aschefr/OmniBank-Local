export interface ExchangeRate {
    from_currency: string;
    to_currency: string;
    rate: number;
}

export const originalCurrencies: Readonly<Record<string, string>> = {
    USD: 'USD ($)', EUR: 'EUR (€)', GBP: 'GBP (£)', CHF: 'CHF', CAD: 'CAD', JPY: 'JPY',
};

export function findExchangeRate(rows: ExchangeRate[], from: string, to: string) {
    if (from === to) return 1;
    const direct = rows.find(row => row.from_currency === from && row.to_currency === to);
    const reverse = rows.find(row => row.from_currency === to && row.to_currency === from);
    return direct?.rate || (reverse?.rate ? 1 / reverse.rate : undefined);
}

export function convertAmount(amount: string, rate?: number) {
    const original = parseFloat(amount);
    return rate && Number.isFinite(original) ? (original * rate).toFixed(2) : undefined;
}
