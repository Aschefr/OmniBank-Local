export const decimals = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function signed(value: number, positiveSign = '+') {
    return (value > 0 ? positiveSign : '') + decimals.format(value || 0);
}
